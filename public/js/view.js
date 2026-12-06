// 내 문항 목록: 필터 · 정렬 · 선택 · 정답/풀이 펼치기
import { $, esc, math, fillSel, SUBJECTS, DIFFS, ALL_UNITS, UNIT_LABELS, unitsOf, gradeOf, missing } from './util.js';
import { ic, icons } from './icons.js';
import { probHTML } from './render.js';
import { ALL_TOPICS } from './topic.js';
const PAGE = 30, F = ['#fQ', '#fSubject', '#fUnit', '#fTopic', '#fDiff', '#fYear', '#fStatus', '#fSort'];
let items = [], cb = {}, page = 1; const sel = new Set(), open = new Set();
const key = p => UNIT_LABELS.indexOf(`${p.subject} · ${p.unit}`);
const SORT = {
  recent: (a, b) => b.updatedAt - a.updatedAt,
  year: (a, b) => (b.year || 0) - (a.year || 0) || b.updatedAt - a.updatedAt,
  diff: (a, b) => DIFFS.indexOf(a.difficulty) - DIFFS.indexOf(b.difficulty),
  unit: (a, b) => key(a) - key(b) || b.updatedAt - a.updatedAt,
};

export function initView(handlers) {
  cb = handlers;
  fillSel($('#fSubject'), SUBJECTS, '전체'); fillSel($('#fUnit'), ALL_UNITS, '전체'); fillSel($('#fDiff'), DIFFS, '전체');
  $('#fStatus').innerHTML = '<option value="">전체</option><option value="todo">보완 필요</option><option value="ok">완성</option>';
  $('#fSort').innerHTML = '<option value="recent">최근 수정순</option><option value="year">출제연도순</option><option value="unit">교육과정순</option><option value="diff">난이도 낮은순</option>';
  F.forEach(s => $(s).addEventListener('input', () => { if (s === '#fSubject') { const u = $('#fUnit').value; fillSel($('#fUnit'), $('#fSubject').value ? unitsOf($('#fSubject').value) : ALL_UNITS, '전체', u); } page = 1; draw(); }));
  $('#btnReset').onclick = () => { F.forEach(s => { $(s).value = s === '#fSort' ? 'recent' : ''; }); fillSel($('#fUnit'), ALL_UNITS, '전체'); page = 1; draw(); };
  $('#btnSelAll').onclick = () => { filtered().forEach(p => sel.add(p.id)); draw(); };
  $('#btnSelNone').onclick = clearSel;
  $('#more').onclick = () => { page++; draw(); };
  $('#subjChips').onclick = e => {
    const b = e.target.closest('[data-s]'); if (!b) return;
    $('#fSubject').value = b.dataset.s; fillSel($('#fUnit'), b.dataset.s ? unitsOf(b.dataset.s) : ALL_UNITS, '전체'); page = 1; draw();
  };
  $('#list').addEventListener('click', e => {
    const card = e.target.closest('.card'); if (!card) return; const id = card.dataset.id;
    if (e.target.closest('[data-edit]')) return cb.onEdit(items.find(p => p.id === id));
    if (e.target.closest('[data-ans]')) { open.has(id) ? open.delete(id) : open.add(id); return draw(); }
    if (e.target.matches('input[type=checkbox]')) { sel.has(id) ? sel.delete(id) : sel.add(id); draw(); }
  });
}
export function setItems(a) {
  items = a; const ids = new Set(a.map(p => p.id));
  [...sel].forEach(i => ids.has(i) || sel.delete(i)); [...open].forEach(i => ids.has(i) || open.delete(i));
  draw();
}
export const getSelected = () => items.filter(p => sel.has(p.id));
export function clearSel() { sel.clear(); draw(); }

function filtered() {
  const q = $('#fQ').value.trim().toLowerCase(), s = $('#fSubject').value, u = $('#fUnit').value, d = $('#fDiff').value, y = $('#fYear').value, st = $('#fStatus').value, tp = $('#fTopic').value;
  return items.filter(p => (!s || p.subject === s) && (!u || p.unit === u) && (!d || p.difficulty === d) && (!y || String(p.year) === y) && (!tp || p.topic === tp) &&
    (!st || (st === 'todo') === (missing(p).length > 0)) &&
    (!q || [p.body, p.source, p.unit, p.topic, p.subject].join(' ').toLowerCase().includes(q))).sort(SORT[$('#fSort').value] || SORT.recent);
}
const card = p => {
  const m = missing(p), on = sel.has(p.id), ex = open.has(p.id);
  return `<article class="card ${on ? 'on' : ''}" data-id="${esc(p.id)}">
    <input type="checkbox" ${on ? 'checked' : ''} aria-label="문항 선택">
    <div>
      <div class="meta">
        ${p.subject ? `<span class="tag subj">${esc(p.subject)}<small>${gradeOf(p.subject)}</small></span>` : ''}
        ${p.unit ? `<span class="tag unit">${esc(p.unit)}</span>` : ''}${p.topic ? `<span class="tag">${esc(p.topic)}</span>` : ''}
        ${p.difficulty ? `<span class="tag d-${esc(p.difficulty)}">${ic('flame')}${esc(p.difficulty)}</span>` : ''}
        ${p.year ? `<span class="tag">${ic('calendar')}${p.year}</span>` : ''}${p.type === '단답형' ? '<span class="tag">단답형</span>' : ''}${p.box ? `<span class="tag">${ic('square-dashed')}박스</span>` : ''}${p.image ? `<span class="tag">${ic('image')}그림</span>` : ''}${p.source ? `<span class="src">${esc(p.source)}</span>` : ''}
        ${m.length ? `<span class="tag warn">${ic('triangle-alert')}보완 필요: ${m.map(x => x.label).join(', ')}</span>` : ''}
      </div>
      <div class="body">${probHTML(p, { num: true })}</div>
      <div class="reveal-row"><button type="button" class="sm ghost" data-ans aria-expanded="${ex}">${ic(ex ? 'eye-off' : 'eye')}${ex ? '정답·풀이 닫기' : '정답·풀이 보기'}</button></div>
      ${ex ? `<div class="ans-box"><div><b>정답</b> ${p.answer ? math(p.answer) : '<span class="lbl">없음</span>'}</div>
        <div class="sol"><b>풀이</b><div>${p.solution ? math(p.solution) : '<span class="lbl">없음</span>'}</div></div></div>` : ''}
    </div>
    <button type="button" class="icon-btn ghost" data-edit aria-label="수정" title="수정">${ic('pencil')}</button>
  </article>`;
};
function draw() {
  const years = [...new Set(items.map(p => p.year).filter(Boolean))].sort((a, b) => b - a), cur = $('#fYear').value;
  fillSel($('#fYear'), years, '전체', cur);
  const ts = $('#fSubject').value, tu = $('#fUnit').value;
  fillSel($('#fTopic'), ALL_TOPICS.filter(t => items.some(p => p.topic === t && (!ts || p.subject === ts) && (!tu || p.unit === tu))), '전체', $('#fTopic').value);
  const list = filtered(), shown = list.slice(0, page * PAGE), todo = items.filter(p => missing(p).length).length;
  $('#stAll').textContent = items.length; $('#stOk').textContent = items.length - todo; $('#stTodo').textContent = todo;
  const cs = $('#fSubject').value, by = s => items.filter(p => p.subject === s).length;
  $('#subjChips').innerHTML = `<button type="button" class="chip-b ${cs ? '' : 'on'}" data-s="">전체 <b>${items.length}</b></button>` +
    SUBJECTS.map(s => `<button type="button" class="chip-b ${cs === s ? 'on' : ''}" data-s="${s}">${s}<b>${by(s)}</b></button>`).join('');
  $('#count').textContent = `전체 ${items.length}문항 중 ${list.length}문항`;
  $('#list').innerHTML = shown.length ? shown.map(card).join('')
    : `<div class="empty">${ic(items.length ? 'search' : 'file-text')}<b>${items.length ? '조건에 맞는 문항이 없어요' : '아직 문항이 없어요'}</b>
       <span>${items.length ? '필터를 바꾸거나 초기화해 보세요.' : '“새 문항” 또는 “문제 업로드”로 첫 문항을 등록하세요.'}</span></div>`;
  $('#more').hidden = list.length <= shown.length;
  icons(); cb.onSelect?.(sel.size);
}
