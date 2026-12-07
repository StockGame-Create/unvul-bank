// 교육과정 편집: 과목(비고)·단원·소단원을 선생님이 직접 추가·수정·삭제·순서 변경해요.
// 이름을 바꾸면 이미 저장한 문항의 과목·단원도 같이 바꿔 줘요. 설정은 store(문항과 같은 저장소)에 담겨 기기 사이에 동기화돼요.
import { esc, toast, cleanCur, setCurriculum, CUR, DEFAULT_CUR } from './util.js';
import { ic, icons } from './icons.js';
import * as store from './store.js';

let dlg, draft = [], done = null;
const CSS = `.cu{width:min(760px,96vw)}.cu-body{max-height:62vh;overflow:auto;padding:2px 4px 8px}
.cu-s{border:1px solid var(--line,#ccd);border-radius:10px;padding:10px 12px;margin:0 0 12px;background:var(--panel,transparent)}
.cu-sh,.cu-u{display:flex;gap:6px;align-items:center;margin:4px 0}.cu-sh input[data-f=name]{flex:2;font-weight:700}.cu-sh input[data-f=grade]{flex:1;min-width:0}
.cu-us{margin-left:14px;border-left:2px solid var(--line,#ccd);padding-left:10px}.cu-u input[data-f=un]{flex:1.2;min-width:0}.cu-u input[data-f=ut]{flex:2.4;min-width:0}
.cu-body input{padding:6px 8px;min-width:0}.cu .lbl{margin:2px 0 8px}.cu-add{margin:4px 0 0}`;
const clone = c => c.map(s => ({ name: s.subject, _o: s.subject, grade: s.grade || '', units: s.units.map(u => ({ n: u[0], _o: u[0], t: u[1].join(', ') })) }));
const toCur = d => d.map(s => ({ subject: s.name, grade: s.grade, units: s.units.map(u => [u.n, u.t.split(/[,，、\n]/)]) }));
const btn = (a, i, label, icon, extra = '') => `<button type="button" class="icon-btn ghost sm ${extra}" data-a="${a}" aria-label="${label}" title="${label}">${ic(icon)}</button>`;

function paint() {
  dlg.querySelector('[data-c=body]').innerHTML = draft.map((s, i) => `<div class="cu-s" data-s="${i}">
    <div class="cu-sh"><input data-f="name" value="${esc(s.name)}" placeholder="과목 이름 (예: 미적분Ⅱ)" aria-label="과목 이름"><input data-f="grade" value="${esc(s.grade)}" placeholder="학년 (예: 고3)" aria-label="학년">
      ${btn('su', i, '과목 위로', 'arrow-up')}${btn('sd', i, '과목 아래로', 'arrow-down')}${btn('sx', i, '과목 삭제', 'trash-2', 'danger')}</div>
    <div class="cu-us">${s.units.map((u, j) => `<div class="cu-u" data-u="${j}"><input data-f="un" value="${esc(u.n)}" placeholder="단원 이름" aria-label="단원 이름"><input data-f="ut" value="${esc(u.t)}" placeholder="소단원 (쉼표로 구분)" aria-label="소단원">
      ${btn('uu', j, '단원 위로', 'arrow-up')}${btn('ud', j, '단원 아래로', 'arrow-down')}${btn('ux', j, '단원 삭제', 'x', 'danger')}</div>`).join('') || '<p class="lbl">단원 없이 과목만 쓸 수 있어요.</p>'}
      <button type="button" class="sm ghost cu-add" data-a="ua">${ic('plus')}단원 추가</button></div></div>`).join('')
    + `<button type="button" class="sm" data-a="sa">${ic('plus')}과목 추가</button>`;
  icons();
}
function build() {
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  dlg = document.createElement('dialog'); dlg.className = 'up cu'; dlg.setAttribute('aria-label', '교육과정 편집');
  dlg.innerHTML = `<h2>${ic('list-tree')}교육과정 편집 <small>과목 · 단원 · 소단원을 내 방식대로</small></h2>
    <p class="lbl">이름을 바꾸면 저장된 문항의 과목·단원도 함께 바뀌어요. 삭제한 과목·단원의 문항은 “보완 필요”로 표시돼요. 소단원 자동 추천은 기본 과목·단원에서만 작동해요.</p>
    <div class="cu-body" data-c="body"></div>
    <div class="foot"><button type="button" class="ghost" data-c="reset">${ic('rotate-ccw')}기본값으로</button><span class="sp"></span><button type="button" class="ghost" data-c="no">취소</button><button type="button" class="primary" data-c="ok">${ic('check')}저장</button></div>`;
  document.body.append(dlg);
  const body = dlg.querySelector('[data-c=body]'), mv = (a, i, d) => { const j = i + d; if (j >= 0 && j < a.length) [a[i], a[j]] = [a[j], a[i]]; };
  body.addEventListener('input', e => { // 글자 입력은 다시 그리지 않고 초안만 고쳐요 (커서가 안 튀도록)
    const f = e.target.dataset.f; if (!f) return;
    const s = draft[+e.target.closest('.cu-s').dataset.s], u = e.target.closest('.cu-u') ? s.units[+e.target.closest('.cu-u').dataset.u] : null;
    if (f === 'name') s.name = e.target.value; else if (f === 'grade') s.grade = e.target.value; else if (f === 'un') u.n = e.target.value; else if (f === 'ut') u.t = e.target.value;
  });
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, si = +(b.closest('.cu-s')?.dataset.s ?? -1), s = draft[si], uj = +(b.closest('.cu-u')?.dataset.u ?? -1);
    if (a === 'sa') draft.push({ name: '', _o: null, grade: '', units: [] });
    else if (a === 'su') mv(draft, si, -1); else if (a === 'sd') mv(draft, si, 1);
    else if (a === 'sx') { if (!confirm(`'${s.name || '새 과목'}' 과목을 삭제할까요?`)) return; draft.splice(si, 1); }
    else if (a === 'ua') s.units.push({ n: '', _o: null, t: '' });
    else if (a === 'uu') mv(s.units, uj, -1); else if (a === 'ud') mv(s.units, uj, 1); else if (a === 'ux') s.units.splice(uj, 1);
    paint();
    if (a === 'sa') body.querySelector('.cu-s:last-of-type [data-f=name]')?.focus();
  });
  dlg.querySelector('[data-c=no]').onclick = () => dlg.close();
  dlg.querySelector('[data-c=reset]').onclick = () => { if (confirm('과목·단원을 기본값으로 되돌릴까요? (저장 버튼을 눌러야 적용돼요)')) { draft = clone(DEFAULT_CUR); paint(); } };
  dlg.querySelector('[data-c=ok]').onclick = save;
}
async function save() {
  const names = draft.map(s => s.name.trim()).filter(Boolean);
  if (new Set(names).size !== names.length) return toast('과목 이름이 겹쳐요', 'err');
  if (draft.some(s => { const u = s.units.map(x => x.n.trim()).filter(Boolean); return new Set(u).size !== u.length; })) return toast('같은 과목 안에 단원 이름이 겹쳐요', 'err');
  const clean = cleanCur(toCur(draft)); if (!clean) return toast('과목을 하나 이상 남겨 주세요', 'err');
  // 이름이 바뀐 과목·단원 → 기존 문항에 반영
  const sRen = new Map(), uRen = new Map();
  for (const s of draft) { const n = s.name.trim(); if (!n) continue; if (s._o && s._o !== n) sRen.set(s._o, n);
    for (const u of s.units) { const x = u.n.trim(); if (x && u._o && u._o !== x && s._o) uRen.set(s._o + '|' + u._o, x); } }
  const ok = p => { const c = clean.find(x => x.subject === p.subject); return !!c && (!c.units.length || c.units.some(u => u[0] === p.unit)); };
  const probs = await store.list(), changed = [];
  for (const p of probs) {
    const subject = sRen.get(p.subject) || p.subject, unit = uRen.get(p.subject + '|' + p.unit) || p.unit;
    if (subject !== p.subject || unit !== p.unit) changed.push({ ...p, subject, unit });
  }
  const after = probs.map(p => changed.find(c => c.id === p.id) || p), lost = after.filter(p => p.subject && !ok(p)).length;
  if (lost && !confirm(`삭제하거나 바꾼 과목·단원 때문에 ${lost}문항이 “보완 필요”로 표시돼요. 계속할까요?`)) return;
  const b = dlg.querySelector('[data-c=ok]'); b.disabled = true;
  try {
    await store.saveCur(clean); setCurriculum(clean);
    if (changed.length) await store.putMany(changed);
    dlg.close(); toast(changed.length ? `교육과정을 저장했고 ${changed.length}문항의 이름도 바꿨어요` : '교육과정을 저장했어요'); done?.();
  } catch (e) { toast(e.message || '저장하지 못했어요', 'err'); }
  b.disabled = false;
}
export function openCurriculum(onDone) {
  done = onDone; if (!dlg) build(); draft = clone(CUR); paint(); dlg.showModal();
}
