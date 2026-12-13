// 문제 풀기 탭: 기출·단원 연습·시험지를 시험처럼 풀어요 (문제 + OMR 답안지 · 타이머 · 채점 · 오답노트)
// 정답은 제출(또는 연습 모드의 "정답 확인")을 누른 뒤에만 서버에서 받아와요.
import { esc, math, api, toast } from './util.js';
import { qHTML } from './paper.js';
import { ic, icons } from './icons.js';
import { ELEC } from './examcode.js';

const CIRC = ['①', '②', '③', '④', '⑤'], HK = 'ub_solve_hist', CK = 'ub_solve_cur';
const rd = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const pad = n => String(n).padStart(2, '0');
export const fmt = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? `${h}:${pad(m)}` : pad(m)) + ':' + pad(s % 60); };
const plain = p => String(p.body || '').replace(/\$/g, '').replace(/\s+/g, ' ').trim();
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ── 채점: ③ / 3 / $3$ 를 같은 답으로, 숫자는 값으로 비교
export const normA = s => { s = String(s ?? '').replace(/\$/g, '').replace(/\s+/g, ''); const i = CIRC.indexOf(s); return i >= 0 ? String(i + 1) : s; };
export const same = (my, ans) => {
  const a = normA(ans), b = normA(my); if (!a || !b) return false; if (a === b) return true;
  const x = Number(a), y = Number(b); return Number.isFinite(x) && Number.isFinite(y) && x === y;
};
const isObj = p => p.type !== '단답형';

// ── 데이터
let OPT = {}, root, ov, dlg, mdlg, L = [], X = [], sets = [], view = 'exam', S = null, timer = 0;
const D = { l: new Map(), x: new Map() };
const get = r => (r.k === 'x' ? D.x : D.l).get(r.id);
const key = r => r.k + ':' + r.id;
// 배점: 시험지에서 정한 값(pt)이 있으면 그것을, 없으면 문항에 적힌 배점을 써요
const ptOf = r => { const v = r.pt ?? get(r)?.points; return Number.isInteger(v) && v > 0 ? v : 0; };
const pv = r => { const p = get(r); return p ? { ...p, points: ptOf(r) || null } : p; };
const sumPts = refs => refs.reduce((s, r) => s + ptOf(r), 0);
const P = i => pv(S.refs[i]);

// 배점이 points 칸이 아니라 본문 끝의 "[3점]"으로 들어 있는 문항(예전에 올린 것)도 읽어요: 배점으로 옮기고 본문에서는 빼서 두 번 보이지 않게 해요
const PT = /[ \t]*\[\s*(\d{1,3})\s*점\s*\]/;
export const normPts = p => {
  const m = PT.exec(p.body || ''); if (!m) return p;
  const v = Math.round(+m[1]), has = Number.isInteger(p.points) && p.points > 0;
  return { ...p, body: p.body.replace(PT, '').trim(), points: has ? p.points : v >= 1 ? v : null };
};
async function load() {
  const [l, x, s] = await Promise.all([api('/api/library').catch(() => ({})), api('/api/exam/list').catch(() => ({})), api('/api/sets').catch(() => ({}))]);
  L = (l.items || []).map(normPts); X = (x.items || []).map(normPts); sets = s.sets || [];
  D.l = new Map(L.map(p => [p.id, p])); D.x = new Map(X.map(p => [p.id, p]));
}
async function fetchAns(refs) { // → Map('l:id' | 'x:id' → { answer, solution })
  const m = new Map();
  for (let i = 0; i < refs.length; i += 150) {
    const b = { lib: [], exam: [] }; refs.slice(i, i + 150).forEach(r => (r.k === 'x' ? b.exam : b.lib).push(r.id));
    const d = await api('/api/solve/answers', { method: 'POST', body: b });
    Object.entries(d.lib || {}).forEach(([id, a]) => m.set('l:' + id, a)); Object.entries(d.exam || {}).forEach(([id, a]) => m.set('x:' + id, a));
  }
  return m;
}
const totalPts = ps => ps.reduce((s, p) => s + (p.points || 0), 0);
const defMin = n => (n >= 28 ? 100 : Math.max(5, Math.ceil(n * 3.5 / 5) * 5)); // 수능 30문항 = 100분

// ── 목록(홈)
// 시험 이름에서 가형·나형·이과·문과 표시를 빼서, 문·이과 시험이 따로 올라와 있어도 하나의 시험으로 묶어요
const baseTitle = src => { const t = String(src || '출처 없음'); return t.replace(/[\s_\-·]*(가\s*형|나\s*형|이과|문과)/g, '').replace(/\s{2,}/g, ' ').trim() || t; };
const seqOf = p => p.seq ?? p.number ?? 0, TNAME = { ...Object.fromEntries(ELEC), 문: '문과', 이: '이과' };
// 선택과목(확·미·기)이 둘 이상 있으면 그중 하나를 꼭 골라야 해요. 선택과목은 없는데 문·이과 구분이 있으면 문·이과를 골라야 해요.
// 둘 다 없으면(2028 수능 개정처럼) null → 고를 게 없고 모든 문항을 풀어요. 고른 뒤 문항 = 공통 문항 + 고른 쪽 문항.
function trackSel(a) {
  const has = new Set(a.map(p => p.track).filter(Boolean)), pick = ord => ord.filter(t => has.has(t)), e = pick(['확', '미', '기']), m = pick(['문', '이']);
  const opts = e.length >= 2 ? e : m.length >= 2 ? m : null; if (!opts) return null;
  const common = a.filter(p => !opts.includes(p.track));
  return { kind: e.length >= 2 ? 'elec' : 'mun', opts: opts.map(v => { const items = [...common, ...a.filter(p => p.track === v)].sort((u, w) => seqOf(u) - seqOf(w)); return { v, label: TNAME[v], a: items, n: items.length, pts: totalPts(items) }; }) };
}
const examGroups = () => {
  const g = new Map(); X.forEach(p => { const k = baseTitle(p.source); if (!g.has(k)) g.set(k, []); g.get(k).push(p); });
  return [...g].map(([k, a]) => { a.sort((u, v) => seqOf(u) - seqOf(v)); return { k, a, year: Math.max(...a.map(p => p.year)), sel: trackSel(a) }; }).sort((u, v) => v.year - u.year || u.k.localeCompare(v.k));
};
const unitGroups = () => {
  const g = new Map(); L.forEach(p => { const k = p.subject + '|' + (p.unit || ''); if (!g.has(k)) g.set(k, []); g.get(k).push(p); });
  return [...g].map(([k, a]) => ({ k, a, s: a[0].subject, u: a[0].unit })).sort((u, v) => v.a.length - u.a.length);
};
const distBar = a => { const d = ['하', '중', '상', '최상'].map(x => [x, a.filter(p => p.difficulty === x).length]); return `<span class="ub-dist" aria-hidden="true">${d.map(([x, n]) => n ? `<i class="d-${x}" style="flex:${n}"></i>` : '').join('')}</span>`; };

let cur = []; // 지금 목록에 그려진 카드의 시작 정보
function paintHome() {
  const b = root.querySelector('[data-h=body]'), tabs = [['exam', '기출 시험', 'landmark'], ['sets', '시험지', 'files'], ['unit', '단원 연습', 'shapes'], ['hist', '내 기록', 'history']];
  root.querySelector('[data-h=tabs]').innerHTML = tabs.map(([k, t, i]) => `<button type="button" class="chip-b ${view === k ? 'on' : ''}" data-v="${k}">${ic(i)}${t}</button>`).join('');
  if (view === 'exam') {
    cur = examGroups().map(g => { const o = g.sel?.opts[0], a = o ? o.a : g.a; // 선택과목이 있으면 카드에는 공통 + 선택 하나 기준의 문항 수·배점을 보여요
      return { title: g.k, refs: g.a.map(p => ({ k: 'x', id: p.id })), sel: g.sel, minutes: defMin(a.length), mode: 'exam', pts: totalPts(a), n: a.length, a, tag: g.year + '년' + (g.sel ? ' · 선택 ' + g.sel.opts.map(x => x.label).join(' / ') : '') }; });
    b.innerHTML = cur.length ? `<div class="ub-sets">${cur.map((c, i) => `<button type="button" class="ub-set" data-i="${i}"><span class="ub-set-s">${c.tag}</span><b class="ub-set-u">${esc(c.title)}</b>
      <span class="ub-set-n">${c.n}<small>문항${c.pts ? ` · ${c.pts}점` : ''}</small></span>${distBar(c.a)}<span class="ub-set-t">${ic('timer')} ${c.minutes}분 권장</span></button>`).join('')}</div>`
      : `<div class="empty">${ic('landmark')}<b>아직 기출 시험이 없어요</b><span>관리자가 평가원·교육청 문항을 올리면 여기에 나타나요.</span></div>`;
  } else if (view === 'sets') {
    cur = sets.map(s => { const refs = s.refs.filter(get), a = refs.map(get); return { title: s.title, refs, minutes: s.minutes, mode: 'exam', pts: sumPts(refs), n: refs.length, a, s }; });
    b.innerHTML = `<div class="reveal-row"><button type="button" class="primary" data-h="make">${ic('file-plus-2')}시험지 만들기</button><span class="lbl">자료실·기출 문항을 모아 시험지를 만들고, 공유하면 다른 사람도 풀 수 있어요.</span></div>` +
      (cur.length ? `<div class="ub-sets">${cur.map((c, i) => `<article class="ub-set" tabindex="0" role="button" data-i="${i}"><span class="ub-set-s">${c.s.mine ? '내 시험지' : esc(c.s.by)}${c.s.shared ? ' · 공유' : ' · 비공개'}</span>
        <b class="ub-set-u">${esc(c.title)}</b><span class="ub-set-n">${c.n}<small>문항${c.pts ? ` · ${c.pts}점` : ''}</small></span>${distBar(c.a)}
        <span class="ub-set-t">${c.minutes ? ic('timer') + ' ' + c.minutes + '분' : '시간 제한 없음'}${c.s.mine || OPT.admin ? `<button type="button" class="icon-btn ghost sm danger" data-h="delset" data-id="${esc(c.s.id)}" aria-label="시험지 삭제">${ic('trash-2')}</button>` : ''}</span></article>`).join('')}</div>`
        : `<div class="empty">${ic('files')}<b>아직 시험지가 없어요</b><span>“시험지 만들기”로 첫 시험지를 만들어 보세요.</span></div>`);
  } else if (view === 'unit') {
    cur = unitGroups().map(g => ({ title: g.u ? `${g.s} · ${g.u}` : g.s, refs: g.a.map(p => ({ k: 'l', id: p.id })), minutes: 0, mode: 'practice', pick: 10, pts: 0, n: g.a.length, a: g.a, tag: g.s }));
    b.innerHTML = cur.length ? `<div class="ub-sets">${cur.map((c, i) => `<button type="button" class="ub-set" data-i="${i}"><span class="ub-set-s">${esc(c.tag)}</span><b class="ub-set-u">${esc(c.title.split(' · ')[1] || c.title)}</b>
      <span class="ub-set-n">${c.n}<small>문항</small></span>${distBar(c.a)}<span class="ub-set-t">무작위 10문항 · 연습 모드</span></button>`).join('')}</div>`
      : `<div class="empty">${ic('shapes')}<b>아직 공개된 문항이 없어요</b></div>`;
  } else hist(b);
  icons();
}
function hist(b) {
  const h = rd(HK, []), latest = new Map();
  [...h].reverse().forEach(e => e.refs.forEach((r, i) => { if (e.ok[i] !== null) latest.set(key(r), { r, ok: e.ok[i] }); })); // 가장 최근 결과가 오답인 문제 = 오답노트
  const wrong = [...latest.values()].filter(x => !x.ok && get(x.r)).map(x => x.r);
  b.innerHTML = `<div class="reveal-row"><button type="button" class="primary" data-h="wrongs" ${wrong.length ? '' : 'disabled'}>${ic('notebook-pen')}오답 노트 풀기 <b>${wrong.length || ''}</b></button><span class="lbl">가장 최근에 틀린 문제만 모아서 풀어요.</span></div>` +
    (h.length ? `<div class="sh-hist">${h.map((e, i) => `<article class="sh-h"><div><b>${esc(e.title)}</b><div class="lbl">${new Date(e.at).toLocaleString('ko-KR')} · ${e.mode === 'exam' ? '시험' : '연습'} · ${fmt(e.used)}</div></div>
      <div class="sh-sc"><b>${e.got}</b><small>/ ${e.total}${e.unit}</small></div>
      <div class="sh-ac"><button type="button" class="sm" data-h="view" data-i="${i}">${ic('list-checks')}결과</button><button type="button" class="sm ghost" data-h="redo" data-i="${i}" ${e.ok.some(x => x === false) ? '' : 'disabled'}>${ic('rotate-ccw')}오답만</button></div></article>`).join('')}</div>`
      : `<div class="empty">${ic('history')}<b>아직 푼 기록이 없어요</b><span>시험을 제출하면 점수와 오답이 여기에 쌓여요.</span></div>`);
  b._wrong = wrong;
}
function home() {
  const r = rd(CK, null), ok = r && Array.isArray(r.refs) && r.refs.some(get);
  root.innerHTML = `<div class="sh"><div class="ub-top"><h1 class="lib-h">문제 풀기</h1><span class="lbl">시험처럼 풀고, 제출하면 바로 채점해 줘요.</span></div>
    ${ok ? `<div class="sh-resume">${ic('play')}<div><b>풀던 시험이 있어요</b><div class="lbl">${esc(r.title)} · ${r.my.filter(v => v != null).length}/${r.refs.length}문항 풀이</div></div><span class="sp"></span><button type="button" class="primary sm" data-h="resume">이어 풀기</button><button type="button" class="ghost sm" data-h="drop">버리기</button></div>` : ''}
    <div class="chips" data-h="tabs"></div><div data-h="body"></div></div>`;
  paintHome();
}

// ── 시작 설정
function setup(c) {
  if (!c.n) return toast('풀 수 있는 문항이 없어요', 'info');
  const un = c.mode === 'practice', sel = c.sel, sumOf = o => `${o.n}문항${o.pts ? ` · 총 ${o.pts}점` : ''}`;
  const pickHTML = sel ? `<fieldset class="sv-pick"><legend>${sel.kind === 'elec' ? '선택과목' : '문·이과'} <b>필수</b></legend>${sel.opts.map(o => `<label class="sv-radio"><input type="radio" name="t" value="${esc(o.v)}"><span><b>${esc(o.label)}</b><small>공통 + ${esc(o.label)} · ${sumOf(o)}</small></span></label>`).join('')}</fieldset>` : '';
  dlg.innerHTML = `<h2>${esc(c.title)}</h2><p class="lbl" data-s="sum">${sel ? (sel.kind === 'elec' ? '선택과목' : '문·이과') + '을 고르면 문항 수와 배점이 나와요' : `${c.n}문항${c.pts ? ` · 총 ${c.pts}점` : ''}`}</p>${pickHTML}
    <div class="sv-opt"><label class="sv-radio"><input type="radio" name="m" value="exam" ${un ? '' : 'checked'}><span><b>시험 모드</b><small>제출하기 전에는 정답을 볼 수 없어요. 시간이 끝나면 자동으로 제출돼요.</small></span></label>
      <label class="sv-radio"><input type="radio" name="m" value="practice" ${un ? 'checked' : ''}><span><b>연습 모드</b><small>문항마다 “정답 확인”으로 정답과 풀이를 바로 볼 수 있어요.</small></span></label></div>
    ${c.pick ? `<label>문항 수 <small>무작위로 뽑아요</small><input type="number" data-s="count" min="1" max="${c.n}" value="${Math.min(c.pick, c.n)}"></label>` : ''}
    <div class="sv-time"><label>제한 시간(분)<input type="number" data-s="min" min="1" max="300" value="${c.minutes || 60}"></label><label class="agree"><input type="checkbox" data-s="nolimit" ${c.minutes ? '' : 'checked'}> 시간 제한 없음</label></div>
    <div class="foot"><button type="button" class="ghost" data-s="close">닫기</button><span class="sp"></span><button type="button" class="primary" data-s="go" ${sel ? 'disabled' : ''}>${ic('play')}시작하기</button></div>`;
  const q = k => dlg.querySelector(`[data-s=${k}]`);
  q('close').onclick = () => dlg.close();
  const chosen = () => sel?.opts.find(o => o.v === dlg.querySelector('[name=t]:checked')?.value) || null;
  dlg.querySelectorAll('[name=t]').forEach(r => r.onchange = () => { // 고르면 그 선택의 문항 수·배점·권장 시간으로 바뀌고 시작할 수 있어요
    const o = chosen(); if (!o) return; q('sum').textContent = sumOf(o); q('go').disabled = false; if (!q('nolimit').checked) q('min').value = defMin(o.n);
  });
  q('go').onclick = () => {
    const o = chosen(); if (sel && !o) return toast(`${sel.kind === 'elec' ? '선택과목' : '문·이과'}을 먼저 골라 주세요`, 'info');
    const base = o ? o.a.map(p => ({ k: 'x', id: p.id })) : c.refs, n = c.pick ? Math.max(1, Math.min(c.n, +q('count').value || c.pick)) : base.length, refs = c.pick ? shuffle(base).slice(0, n) : base;
    dlg.close(); begin({ title: o ? `${c.title} · ${o.label}` : c.title, refs }, { mode: dlg.querySelector('[name=m]:checked').value, minutes: q('nolimit').checked ? 0 : Math.max(1, +q('min').value || 60) });
  };
  icons(); dlg.showModal();
}

// ── 풀이 세션
function begin(src, o) {
  const refs = src.refs.filter(get), n = refs.length; if (!n) return toast('불러올 수 있는 문항이 없어요', 'info');
  S = { title: src.title, refs, mode: o.mode, limit: o.minutes ? o.minutes * 60 : 0, my: Array(n).fill(null), flag: Array(n).fill(false), sec: Array(n).fill(0), used: 0, idx: 0 };
  openSolve();
}
function resume() {
  const r = rd(CK, null); if (!r) return;
  const keep = r.refs.map((x, i) => get(x) ? i : -1).filter(i => i >= 0), at = a => keep.map(i => a[i] ?? null);
  if (!keep.length) return;
  S = { title: r.title, refs: at(r.refs), mode: r.mode, limit: r.limit, my: at(r.my), flag: at(r.flag).map(Boolean), sec: at(r.sec).map(v => v || 0), used: r.used || 0, idx: Math.min(r.idx || 0, keep.length - 1) };
  openSolve();
}
const save = () => S && wr(CK, { title: S.title, refs: S.refs, mode: S.mode, limit: S.limit, my: S.my, flag: S.flag, sec: S.sec, used: S.used, idx: S.idx });
function openSolve() {
  Object.assign(S, { paused: false, checked: {}, A: new Map(), last: Date.now(), ticks: 0 });
  ov.hidden = false; ov.className = 'sv'; document.documentElement.classList.add('sv-lock');
  ov.innerHTML = `<div class="sv-top"><button type="button" class="ghost sm" data-sv="exit">${ic('arrow-left')}나가기</button><b class="sv-title">${esc(S.title)}</b><span class="sp"></span>
      <span class="lbl sv-prog" data-t="prog"></span><span class="sv-timer" data-t="timer"></span>
      <button type="button" class="sm" data-sv="pause" title="일시정지">${ic('pause')}</button><button type="button" class="sm sv-omr-btn" data-sv="omr">${ic('list-checks')}답안지</button>
      <button type="button" class="primary" data-sv="submit">${ic('send')}제출</button></div>
    <div class="sv-main"><section class="sv-q" data-q></section><aside class="sv-omr" data-o></aside></div>`;
  paintQ(); paintOmr(); paintTimer(); icons();
  clearInterval(timer); timer = setInterval(tick, 1000); save();
}
function closeSolve() { clearInterval(timer); timer = 0; ov.hidden = true; document.documentElement.classList.remove('sv-lock'); S = null; }
function tick() {
  if (!S || S.paused) return;
  const now = Date.now(), d = (now - S.last) / 1000; S.last = now; S.used += d; S.sec[S.idx] += d;
  paintTimer(); if (S.limit && S.used >= S.limit) { toast('시간이 끝나 자동으로 제출해요', 'info'); return submit(true); }
  if (++S.ticks % 5 === 0) save();
}
function paintTimer() {
  const t = ov.querySelector('[data-t=timer]'), g = ov.querySelector('[data-t=prog]'); if (!t) return;
  const rem = S.limit ? S.limit - S.used : null;
  t.textContent = fmt(S.limit ? rem : S.used); t.title = S.limit ? '남은 시간' : '걸린 시간'; t.classList.toggle('warn', rem !== null && rem < 300 && rem >= 60); t.classList.toggle('bad', rem !== null && rem < 60);
  g.textContent = `${S.my.filter(v => v != null).length} / ${S.refs.length} 풀이`;
}
const answered = (i) => S.my[i] != null && S.my[i] !== '';
function paintQ() {
  const q = ov.querySelector('[data-q]'), i = S.idx, n = S.refs.length, p = P(i), obj = isObj(p), my = S.my[i], ck = !!S.checked[i];
  if (S.paused) { q.innerHTML = `<div class="sv-pause">${ic('pause')}<b>일시정지 중</b><span class="lbl">시간이 멈췄어요. 문제는 가려져 있어요.</span><button type="button" class="primary" data-sv="resume">${ic('play')}계속 풀기</button></div>`; return icons(); }
  const a = S.A.get(key(S.refs[i]));
  q.innerHTML = `<div class="sv-qh"><b>${i + 1}<small> / ${n}</small></b><span class="sp"></span><button type="button" class="sm ${S.flag[i] ? 'on' : ''}" data-sv="flag" aria-pressed="${S.flag[i]}">${ic('flag')}나중에 보기</button></div>
    <div class="pp-sheet sv-paper">${qHTML(p, i + 1, { pts: true })}</div>
    <div class="sv-ans">${obj ? `<div class="sv-bub" role="group" aria-label="답 고르기">${CIRC.map((c, k) => `<button type="button" class="bub ${my === k + 1 ? 'on' : ''}" data-a="${k + 1}" aria-pressed="${my === k + 1}" ${ck ? 'disabled' : ''}>${c}</button>`).join('')}</div>`
      : `<label class="sv-sa">답 입력<input data-sa inputmode="numeric" autocomplete="off" placeholder="답을 입력하세요" value="${esc(my ?? '')}" ${ck ? 'disabled' : ''}></label>`}
      ${S.mode === 'practice' && !ck ? `<button type="button" class="sm primary" data-sv="check" ${answered(i) ? '' : 'disabled'}>${ic('circle-check')}정답 확인</button>` : ''}</div>
    ${ck && a ? fb(p, my, a) : ''}
    <div class="sv-nav"><button type="button" class="ghost" data-sv="prev" ${i <= 0 ? 'disabled' : ''}>${ic('chevron-left')}이전</button><button type="button" ${i >= n - 1 ? 'disabled' : ''} data-sv="next">다음${ic('chevron-right')}</button></div>`;
  icons();
}
const showMy = (p, v) => v == null || v === '' ? '—' : isObj(p) ? CIRC[v - 1] : esc(v);
function fb(p, my, a) {
  const has = String(a.answer || '').trim(), ok = has ? same(my, a.answer) : null;
  return `<div class="sv-fb ${ok === null ? 'na' : ok ? 'ok' : 'bad'}"><div class="sv-fbh">${ok === null ? ic('minus') + '정답이 등록되지 않은 문항이에요' : ok ? ic('circle-check') + '정답이에요' : ic('circle-x') + '오답이에요'}</div>
    ${has ? `<div><b>정답</b> ${math(a.answer)}</div>` : ''}${a.solution ? `<div class="sol"><b>풀이</b><div>${math(a.solution)}</div></div>` : ''}</div>`;
}
function paintOmr() {
  const o = ov.querySelector('[data-o]'); if (!o) return;
  o.innerHTML = `<div class="om-h">${ic('list-checks')}답안지</div><div class="om-g">${S.refs.map((r, i) => {
    const p = P(i), my = S.my[i], ck = S.checked[i], a = S.A.get(key(r)), st = ck && a && String(a.answer || '').trim() ? (same(my, a.answer) ? ' ok' : ' bad') : '';
    return `<div class="om-r${i === S.idx ? ' cur' : ''}${S.flag[i] ? ' flag' : ''}${answered(i) ? ' done' : ''}${st}" data-i="${i}"><button type="button" class="om-n" data-go="${i}" title="이 문항으로 이동">${i + 1}${S.flag[i] ? ic('flag') : ''}</button>
      ${isObj(p) ? `<span class="om-bs">${CIRC.map((c, k) => `<button type="button" class="om-b ${my === k + 1 ? 'on' : ''}" data-oa="${i}:${k + 1}" ${ck ? 'disabled' : ''} aria-label="${i + 1}번 ${k + 1}">${k + 1}</button>`).join('')}</span>`
        : `<input class="om-t" data-os="${i}" inputmode="numeric" autocomplete="off" aria-label="${i + 1}번 답" value="${esc(my ?? '')}" ${ck ? 'disabled' : ''}>`}</div>`;
  }).join('')}</div><p class="lbl om-f">번호를 누르면 그 문항으로 이동해요. 깃발은 “나중에 보기”예요.</p>`;
  icons();
}
function go(i) { if (i < 0 || i >= S.refs.length) return; S.idx = i; paintQ(); ov.querySelectorAll('.om-r').forEach(r => r.classList.toggle('cur', +r.dataset.i === i)); ov.querySelector('.om-r.cur')?.scrollIntoView({ block: 'nearest' }); ov.querySelector('[data-q]').scrollTop = 0; ov.classList.remove('omr-open'); save(); }
function setAns(i, v) {
  if (S.checked[i]) return;
  S.my[i] = v === '' || v == null ? null : v; save();
  if (isObj(P(i))) { if (i === S.idx) paintQ(); paintOmr(); } // 같은 번호를 다시 누르면 선택이 풀려요 (아래 click 처리)
  else { ov.querySelector(`.om-r[data-i="${i}"]`)?.classList.toggle('done', answered(i)); const c = ov.querySelector('[data-sv=check]'); if (c) c.disabled = !answered(i); }
  paintTimer();
}
async function check() {
  const i = S.idx; if (!answered(i)) return; const r = S.refs[i], btn = ov.querySelector('[data-sv=check]'); if (btn) btn.disabled = true;
  try { const m = await fetchAns([r]); S.A.set(key(r), m.get(key(r)) || { answer: '', solution: '' }); S.checked[i] = true; paintQ(); paintOmr(); } catch (e) { toast(e.message, 'err'); if (btn) btn.disabled = false; }
}
async function submit(auto) {
  if (!S) return;
  const un = S.my.filter(v => v == null || v === '').length;
  if (!auto && !confirm(un ? `풀지 않은 문항이 ${un}개 있어요. 제출할까요?` : '제출할까요? 제출하면 바로 채점해요.')) return;
  const res = { id: crypto.randomUUID(), title: S.title, refs: S.refs, my: S.my.map(v => v === '' ? null : v), sec: S.sec.map(Math.round), used: Math.round(S.used), mode: S.mode, at: Date.now() };
  closeSolve(); try { localStorage.removeItem(CK); } catch {}
  await showResult(res, true);
}

// ── 결과
async function showResult(res, fresh) {
  ov.hidden = false; ov.className = 'sv'; document.documentElement.classList.add('sv-lock');
  ov.innerHTML = `<div class="sv-top"><b class="sv-title">${ic('loader-circle', 'spin')} 채점하는 중이에요…</b></div>`; icons();
  let A; try { A = await fetchAns(res.refs); } catch (e) {
    ov.innerHTML = `<div class="sv-top"><b class="sv-title">${esc(res.title)}</b></div><div class="empty">${ic('cloud-off')}<b>채점하지 못했어요</b><span>${esc(e.message)}</span><div class="reveal-row"><button type="button" class="primary" data-sv="regrade">다시 시도</button><button type="button" class="ghost" data-sv="home">닫기</button></div></div>`; icons();
    ov._res = res; ov._fresh = fresh; return;
  }
  const rows = res.refs.map((r, i) => {
    const p = pv(r), a = A.get(key(r)), my = res.my[i], has = !!(a && String(a.answer || '').trim());
    return { i, p, a, my, skip: my == null, ok: has ? my != null && same(my, a.answer) : null, sec: res.sec[i] || 0, pts: p?.points || 0 };
  });
  const gr = rows.filter(x => x.ok !== null), pm = gr.length > 0 && gr.every(x => x.pts > 0), unit = pm ? '점' : '문항';
  const got = pm ? gr.filter(x => x.ok).reduce((s, x) => s + x.pts, 0) : gr.filter(x => x.ok).length, total = pm ? gr.reduce((s, x) => s + x.pts, 0) : gr.length;
  if (fresh) { const h = rd(HK, []); h.unshift({ id: res.id, title: res.title, at: res.at, mode: res.mode, used: res.used, refs: res.refs, my: res.my, sec: res.sec, ok: rows.map(x => x.ok), got, total, unit }); wr(HK, h.slice(0, 50)); }
  const wrong = rows.filter(x => x.ok === false), skip = rows.filter(x => x.skip).length, avg = rows.length ? res.used / rows.length : 0;
  ov._rows = rows; ov._res = res;
  ov.innerHTML = `<div class="sv-top"><button type="button" class="ghost sm" data-sv="home">${ic('arrow-left')}닫기</button><b class="sv-title">${esc(res.title)} · 결과</b></div>
    <div class="rs"><div class="rs-hero"><div class="rs-score"><b>${got}</b><small>/ ${total}${unit}</small></div>
      <div class="rs-stats"><span>${ic('circle-check')}정답 <b>${gr.filter(x => x.ok).length}</b></span><span>${ic('circle-x')}오답 <b>${wrong.filter(x => !x.skip).length}</b></span><span>${ic('minus')}안 푼 문항 <b>${skip}</b></span><span>${ic('timer')}소요 <b>${fmt(res.used)}</b></span><span>${ic('gauge')}문항당 <b>${fmt(avg)}</b></span>${gr.length < rows.length ? `<span class="lbl">정답 미등록 ${rows.length - gr.length}문항은 점수에서 뺐어요</span>` : ''}${!pm && gr.some(x => x.pts > 0) ? `<span class="lbl">배점이 없는 문항이 있어 문항 수로 계산했어요</span>` : ''}</div></div>
      <div class="chips" data-r="f">${[['all', '전체'], ['bad', '오답·안 푼 문항']].map(([k, t], j) => `<button type="button" class="chip-b ${j ? '' : 'on'}" data-f="${k}">${t}</button>`).join('')}</div>
      <div class="rs-list">${rows.map(x => `<details class="rs-r ${x.ok === null ? 'na' : x.ok ? 'ok' : 'bad'}" data-ok="${x.ok === null ? 'na' : x.ok ? 'ok' : 'bad'}"><summary><b>${x.i + 1}</b>
        <span class="rs-c"><small>내 답</small>${x.p ? showMy(x.p, x.my) : '—'}</span><span class="rs-c"><small>정답</small>${x.a?.answer ? math(x.a.answer) : '—'}</span>
        <span class="rs-m">${x.ok === null ? ic('minus') : x.ok ? ic('circle-check') : ic('circle-x')}</span><span class="rs-t">${ic('timer')}${fmt(x.sec)}</span></summary>
        <div class="pp-sheet sv-paper">${x.p ? qHTML(x.p, x.i + 1, { pts: true }) : ''}</div>${x.a?.solution ? `<div class="ans-box"><b>풀이</b><div>${math(x.a.solution)}</div></div>` : '<p class="lbl">등록된 풀이가 없어요.</p>'}</details>`).join('')}</div>
      <div class="rs-act"><button type="button" class="primary" data-sv="again-wrong" ${wrong.length ? '' : 'disabled'}>${ic('rotate-ccw')}오답만 다시 풀기 (${wrong.length})</button><button type="button" data-sv="again">${ic('refresh-cw')}처음부터 다시 풀기</button><button type="button" class="ghost" data-sv="home">닫기</button></div></div>`;
  icons();
}

// ── 시험지 만들기
let mk = null;
function openMake() {
  mk = { refs: [] };
  mdlg.innerHTML = `<h2>${ic('file-plus-2')}시험지 만들기</h2>
    <label>제목<input data-m="title" maxlength="60" placeholder="예: 3월 모의고사 오답 모음"></label>
    <div class="sv-time"><label>제한 시간(분) <small>0이면 제한 없음</small><input type="number" data-m="min" min="0" max="300" value="60"></label><label class="agree"><input type="checkbox" data-m="shared" checked> 다른 사람도 풀 수 있게 공유</label></div>
    <p class="lbl">공유하면 만든 사람 이름(학생은 일부만)이 함께 보여요.</p>
    <div class="reveal-row"><label class="inl">전체 배점<input type="number" data-m="allpt" min="1" max="100" placeholder="예: 3"></label><button type="button" class="sm" data-m="applypt">${ic('equal')}일괄 적용</button><span class="lbl">문항마다 따로도 정할 수 있어요. 비우면 문항에 적힌 배점을 써요.</span></div>
    <div class="reveal-row"><button type="button" class="sm" data-m="marks">${ic('bookmark')}자료실에서 저장한 문제 불러오기</button></div>
    <label class="search">${ic('search')}<input data-m="q" placeholder="문항 검색해서 추가 (본문·출처·단원)" autocomplete="off"></label><div class="mk-res" data-m="res"></div>
    <div class="lbl" data-m="sum" role="status"></div><ol class="mk-list" data-m="list"></ol>
    <div class="foot"><button type="button" class="ghost" data-m="close">닫기</button><span class="sp"></span><button type="button" class="primary" data-m="save" disabled>${ic('check')}저장</button></div>`;
  paintMake(); mdlg.showModal();
}
const sumTxt = () => { const s = sumPts(mk.refs); return `${mk.refs.length}문항 담음` + (s ? ` · 총 ${s}점` + (mk.refs.some(r => !ptOf(r)) ? ' (배점 없는 문항 있음)' : '') : ''); };
const lab = p => `${p.source || (p.unit ? p.subject + ' · ' + p.unit : p.subject)}${p.number ? ' ' + p.number + '번' : ''} — ${plain(p).slice(0, 36)}`;
function paintMake() {
  const q = k => mdlg.querySelector(`[data-m=${k}]`), has = new Set(mk.refs.map(key));
  q('list').innerHTML = mk.refs.map((r, i) => `<li data-i="${i}"><b>${i + 1}</b><span class="t">${esc(lab(get(r)))}</span><input type="number" class="mk-pt" data-pt min="1" max="100" placeholder="배점" aria-label="${i + 1}번 배점" value="${r.pt ?? ''}"><button type="button" class="icon-btn ghost sm" data-a="u" aria-label="위로">${ic('arrow-up')}</button><button type="button" class="icon-btn ghost sm" data-a="d" aria-label="아래로">${ic('arrow-down')}</button><button type="button" class="icon-btn ghost sm danger" data-a="x" aria-label="빼기">${ic('x')}</button></li>`).join('') || '<li class="lbl">아직 담은 문항이 없어요</li>';
  q('sum').textContent = sumTxt();
  q('save').disabled = !mk.refs.length;
  const t = q('q').value.trim().toLowerCase();
  q('res').innerHTML = t ? [...X.map(p => ({ k: 'x', p })), ...L.map(p => ({ k: 'l', p }))].filter(({ k, p }) => !has.has(k + ':' + p.id) && [plain(p), p.source, p.unit, p.subject].join(' ').toLowerCase().includes(t)).slice(0, 8)
    .map(({ k, p }) => `<button type="button" class="mk-add" data-add="${k}:${esc(p.id)}">${ic('plus')}<span>${esc(lab(p))}</span></button>`).join('') || '<span class="lbl">검색 결과가 없어요</span>' : '';
  icons();
}
function mkEvents() {
  const q = k => mdlg.querySelector(`[data-m=${k}]`), add = (k, id) => { const r = { k, id }, v = get(r)?.points; if (v) r.pt = v; if (get(r) && !mk.refs.some(x => key(x) === key(r)) && mk.refs.length < 100) mk.refs.push(r); };
  mdlg.addEventListener('input', e => {
    if (e.target.dataset.m === 'q') paintMake();
    else if (e.target.dataset.pt !== undefined) { const r = mk.refs[+e.target.closest('li').dataset.i], v = Math.round(+e.target.value); if (v >= 1 && v <= 100) r.pt = v; else delete r.pt; q('sum').textContent = sumTxt(); }
  });
  mdlg.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.add) { const j = b.dataset.add.indexOf(':'); add(b.dataset.add.slice(0, j), b.dataset.add.slice(j + 1)); paintMake(); }
    else if (b.dataset.a) { const i = +b.closest('li').dataset.i, a = b.dataset.a; if (a === 'x') mk.refs.splice(i, 1); else { const j = a === 'u' ? i - 1 : i + 1; if (j >= 0 && j < mk.refs.length) [mk.refs[i], mk.refs[j]] = [mk.refs[j], mk.refs[i]]; } paintMake(); }
    else if (b.dataset.m === 'marks') { const n = mk.refs.length; rd('ub_marks', []).forEach(id => add('l', id)); rd('ub_marks_exam', []).forEach(id => add('x', id)); paintMake(); toast(mk.refs.length > n ? `${mk.refs.length - n}문항을 담았어요` : '저장한 문제가 없어요. 자료실에서 북마크해 보세요', mk.refs.length > n ? 'ok' : 'info'); }
    else if (b.dataset.m === 'applypt') { const v = Math.round(+q('allpt').value); if (!(v >= 1 && v <= 100)) return toast('배점은 1~100 사이로 입력해 주세요', 'err'); mk.refs.forEach(r => { r.pt = v; }); paintMake(); }
    else if (b.dataset.m === 'close') mdlg.close();
    else if (b.dataset.m === 'save') {
      const title = q('title').value.trim(); if (!title) { q('title').focus(); return toast('제목을 입력해 주세요', 'err'); }
      b.disabled = true;
      try { await api('/api/sets/save', { method: 'POST', body: { title, minutes: +q('min').value || 0, shared: q('shared').checked, refs: mk.refs } }); mdlg.close(); await load(); view = 'sets'; paintHome(); toast('시험지를 만들었어요'); }
      catch (er) { toast(er.message, 'err'); b.disabled = false; }
    }
  });
}

// ── 연결
export function mountSolve(el, opt = {}) { // opt.admin: 관리자는 남의 시험지도 지울 수 있어요
  OPT = opt; root = el;
  ov = Object.assign(document.createElement('div'), { className: 'sv' }); ov.hidden = true;
  dlg = Object.assign(document.createElement('dialog'), { className: 'sv-dlg' }); mdlg = Object.assign(document.createElement('dialog'), { className: 'sv-dlg mk' });
  document.body.append(ov, dlg, mdlg); mkEvents();
  [dlg, mdlg].forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

  root.addEventListener('click', async e => {
    const v = e.target.closest('[data-v]'); if (v) { view = v.dataset.v; return paintHome(); }
    const h = e.target.closest('[data-h]')?.dataset.h, b = root.querySelector('[data-h=body]');
    if (h === 'make') return openMake();
    if (h === 'resume') return resume();
    if (h === 'drop') { try { localStorage.removeItem(CK); } catch {} return home(); }
    if (h === 'delset') { e.stopPropagation(); if (!confirm('이 시험지를 삭제할까요?')) return; try { await api('/api/sets/delete', { method: 'POST', body: { id: e.target.closest('[data-id]').dataset.id } }); await load(); paintHome(); toast('삭제했어요', 'info'); } catch (er) { toast(er.message, 'err'); } return; }
    if (h === 'wrongs') return begin({ title: '오답 노트', refs: b._wrong }, { mode: 'practice', minutes: 0 });
    if (h === 'view') return showResult(rd(HK, [])[+e.target.closest('[data-i]').dataset.i], false);
    if (h === 'redo') { const x = rd(HK, [])[+e.target.closest('[data-i]').dataset.i]; return begin({ title: x.title + ' · 오답', refs: x.refs.filter((r, i) => x.ok[i] === false) }, { mode: 'practice', minutes: 0 }); }
    const c = e.target.closest('[data-i]'); if (c && c.matches('.ub-set')) setup(cur[+c.dataset.i]);
  });
  root.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('article.ub-set')) { e.preventDefault(); setup(cur[+e.target.dataset.i]); } });

  ov.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    const sv = t.dataset.sv;
    if (S) {
      if (t.dataset.a) { const k = +t.dataset.a; return setAns(S.idx, S.my[S.idx] === k ? null : k); }
      if (t.dataset.oa) { const [i, k] = t.dataset.oa.split(':').map(Number); return setAns(i, S.my[i] === k ? null : k); }
      if (t.dataset.go) return go(+t.dataset.go);
      if (sv === 'prev') return go(S.idx - 1); if (sv === 'next') return go(S.idx + 1);
      if (sv === 'flag') { S.flag[S.idx] = !S.flag[S.idx]; paintQ(); paintOmr(); return save(); }
      if (sv === 'check') return check();
      if (sv === 'pause') { S.paused = true; paintQ(); return; }
      if (sv === 'resume') { S.paused = false; S.last = Date.now(); return paintQ(); }
      if (sv === 'omr') return ov.classList.toggle('omr-open');
      if (sv === 'submit') return submit(false);
      if (sv === 'exit') { if (!confirm('풀이를 잠시 멈추고 나갈까요? 지금까지의 답은 저장돼요. (홈에서 이어 풀 수 있어요)')) return; save(); closeSolve(); return home(); }
    }
    if (sv === 'home') { ov.hidden = true; document.documentElement.classList.remove('sv-lock'); return home(); }
    if (sv === 'regrade') return showResult(ov._res, ov._fresh);
    if (sv === 'again' || sv === 'again-wrong') {
      const r = ov._res, rows = ov._rows; ov.hidden = true; document.documentElement.classList.remove('sv-lock');
      return sv === 'again' ? setup({ title: r.title, refs: r.refs, n: r.refs.length, pts: sumPts(r.refs), minutes: r.mode === 'exam' ? defMin(r.refs.length) : 0, mode: r.mode })
        : begin({ title: r.title + ' · 오답', refs: rows.filter(x => x.ok === false).map(x => r.refs[x.i]) }, { mode: 'practice', minutes: 0 });
    }
    if (t.dataset.f) { ov.querySelectorAll('[data-f]').forEach(x => x.classList.toggle('on', x === t)); ov.querySelectorAll('.rs-r').forEach(d => { d.hidden = t.dataset.f === 'bad' && d.dataset.ok === 'ok'; }); }
  });
  ov.addEventListener('input', e => {
    if (!S) return; const t = e.target;
    if (t.matches('[data-sa]')) { const o = ov.querySelector(`[data-os="${S.idx}"]`); if (o) o.value = t.value; setAns(S.idx, t.value.trim()); }
    else if (t.matches('[data-os]')) { const i = +t.dataset.os, q = ov.querySelector('[data-sa]'); if (i === S.idx && q) q.value = t.value; setAns(i, t.value.trim()); }
  });
  ov.addEventListener('keydown', e => { if (S && e.key === 'Enter' && e.target.matches('[data-sa]')) { e.preventDefault(); go(S.idx + 1); } });
  document.addEventListener('keydown', e => { // 숫자 1~5 = 답, ←/→ = 이동, F = 나중에 보기
    if (!S || ov.hidden || S.paused || e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input,textarea,select')) return;
    if (/^[1-5]$/.test(e.key) && isObj(P(S.idx))) setAns(S.idx, S.my[S.idx] === +e.key ? null : +e.key);
    else if (e.key === 'ArrowRight') go(S.idx + 1); else if (e.key === 'ArrowLeft') go(S.idx - 1);
    else if (e.key.toLowerCase() === 'f') { S.flag[S.idx] = !S.flag[S.idx]; paintQ(); paintOmr(); save(); }
  });
  root.innerHTML = `<div class="skel"></div>`;
  load().then(home);
}