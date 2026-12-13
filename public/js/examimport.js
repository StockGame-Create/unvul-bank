// 기출 문항 가져오기 모달: 코드로 검색해서 골라 내 문항으로 가져와요.
//  · 검색어는 2자 이상. 단, 선택과목·문이과 약자(미·확·기·문·이)는 1자도 돼요.
//  · 예) 271124-미 · 271124 미 · 1101 · 27-11 · 확
//   openExamImport({ onImport: async items => ({ added, skipped }) })
import { esc, toast, api } from './util.js';
import { ic, icons } from './icons.js';
import { qHTML } from './paper.js';
import { fillCodes, normCode, codeMatches } from './examcode.js';

const SHORT = new Set(['미', '확', '기', '문', '이']);
const MAX = 60; // 한 번에 보여 줄 최대 개수
const CSS = `dialog.xi{width:min(900px,96vw)}
.xi-list{display:grid;gap:10px;margin:10px 0;max-height:56vh;overflow:auto;padding:2px}
.xi-c{display:grid;grid-template-columns:auto 1fr;gap:10px;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--panel);cursor:pointer;flex-direction:row;color:var(--ink);font-size:inherit}
.xi-c.on{border-color:var(--accent);background:var(--sel)}.xi-c input{width:18px;height:18px;margin-top:4px}
.xi-c .pp-sheet{max-height:9em;overflow:hidden;margin-top:6px;padding:8px 12px;background:#fff;border:1px solid #dfe2f4;border-radius:10px;-webkit-mask-image:linear-gradient(#000 70%,transparent);mask-image:linear-gradient(#000 70%,transparent)}
.xi-st{min-height:22px;margin:6px 0;color:var(--mute);font-size:13px}`;

let dlg, all = null, shown = [], sel = new Map(), h = {}, timer = 0;
const q = k => dlg.querySelector(`[data-x=${k}]`);
const validQuery = s => { const n = normCode(s); return n.length >= 2 || SHORT.has(n); };

async function load() {
  if (all) return all;
  const d = await api('/api/exam/list'); // 열람용 목록 (정답·풀이는 가져올 때 /export로 받아요)
  all = Array.isArray(d.items) ? d.items : [];
  fillCodes(all.filter(p => !p.code)); // 서버에 코드가 없는 문항만 제목·번호로 채워요
  return all;
}
function foot() { q('n').textContent = sel.size; q('ok').disabled = !sel.size; }
function paint() {
  const raw = q('q').value.trim(), st = q('st'), box = q('list');
  const none = msg => { box.innerHTML = ''; shown = []; st.textContent = msg; foot(); };
  if (!all) return none('불러오는 중…');
  if (!raw) return none('문항 코드를 입력하세요. 예) 271124-미 · 1101 · 확');
  if (!validQuery(raw)) return none('2글자 이상 입력하세요. (미·확·기·문·이는 1글자도 돼요)');
  const hit = all.filter(p => codeMatches(p.code, raw));
  shown = hit.slice(0, MAX);
  st.textContent = hit.length ? `${hit.length}개 찾았어요${hit.length > MAX ? ` (앞 ${MAX}개만 표시 · 검색어를 더 적어 주세요)` : ''}` : '일치하는 문항이 없어요';
  box.innerHTML = shown.map((p, i) => `<label class="xi-c${sel.has(p.id) ? ' on' : ''}" data-i="${i}"><input type="checkbox" ${sel.has(p.id) ? 'checked' : ''}>
    <div><div class="meta"><span class="tag code">${esc(p.code || '')}</span><span class="tag">${esc(p.source || '')}</span>${p.subject ? `<span class="tag">${esc(p.subject)}</span>` : ''}${p.points ? `<span class="tag">${p.points}점</span>` : ''}</div>
    <div class="pp-sheet">${qHTML(p, null, { pts: false })}</div></div></label>`).join('');
  foot();
}
function build() {
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  dlg = document.createElement('dialog'); dlg.className = 'up xi'; dlg.setAttribute('aria-label', '기출 문항 가져오기');
  dlg.innerHTML = `<h2>${ic('landmark')}기출 문항 가져오기 <small>코드로 검색하세요</small></h2>
    <label class="search"><input data-x="q" placeholder="예) 271124-미 · 1101 · 27-11 · 확" aria-label="문항 코드 검색" autocomplete="off"></label>
    <div class="xi-st" data-x="st" role="status"></div><div class="xi-list" data-x="list"></div>
    <div class="foot"><span class="lbl"><b data-x="n">0</b>개 선택</span><span class="sp"></span><button type="button" class="ghost" data-x="no">닫기</button>
      <button type="button" class="primary" data-x="ok" disabled>${ic('download')}내 문항으로 가져오기</button></div>`;
  document.body.append(dlg);
  q('q').oninput = () => { clearTimeout(timer); timer = setTimeout(paint, 150); };
  q('list').onchange = e => { // 체크박스는 다시 그리지 않고 선택만 바꿔요 (스크롤 유지)
    const l = e.target.closest('.xi-c'); if (!l) return; const p = shown[+l.dataset.i];
    if (e.target.checked) sel.set(p.id, p); else sel.delete(p.id);
    l.classList.toggle('on', e.target.checked); foot();
  };
  q('no').onclick = () => dlg.close();
  q('ok').onclick = async () => {
    const b = q('ok'); b.disabled = true;
    try {
      const ids = [...sel.keys()], got = [];
      for (let i = 0; i < ids.length; i += 100) got.push(...(await api('/api/exam/export', { method: 'POST', body: { ids: ids.slice(i, i + 100) } })).items); // 정답·풀이 포함
      const r = await h.onImport?.(got);
      toast(r ? `${r.added}문항을 가져왔어요${r.skipped ? ` (이미 있는 ${r.skipped}문항은 건너뜀)` : ''}` : '가져왔어요');
      sel.clear(); dlg.close();
    } catch (e) { toast(e.message || '가져오지 못했어요', 'err'); foot(); }
  };
}
export async function openExamImport(handlers = {}) {
  h = handlers; if (!dlg) build();
  sel.clear(); q('q').value = ''; paint(); icons(); dlg.showModal(); q('q').focus();
  try { await load(); } catch (e) { return q('st').textContent = e.message; }
  paint();
}