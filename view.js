// 문항 목록 + 필터 + 선택
import { $, esc, opts, math, UNITS, DIFFS } from './util.js';
let items = [], cb = {}; const sel = new Set();
const F = ['#fQ', '#fUnit', '#fDiff', '#fYear'];

export function initView(handlers) {
  cb = handlers;
  $('#fUnit').innerHTML = opts(UNITS, '전체'); $('#fDiff').innerHTML = opts(DIFFS, '전체');
  F.forEach(s => $(s).addEventListener('input', draw));
  $('#btnReset').onclick = () => { F.forEach(s => $(s).value = ''); draw(); };
  $('#btnSelAll').onclick = () => { filtered().forEach(p => sel.add(p.id)); draw(); };
  $('#btnSelNone').onclick = () => { sel.clear(); draw(); };
  $('#list').addEventListener('click', e => {
    const card = e.target.closest('.card'); if (!card) return; const id = card.dataset.id;
    if (e.target.matches('[data-edit]')) return cb.onEdit(items.find(p => p.id === id));
    if (e.target.matches('input')) { sel.has(id) ? sel.delete(id) : sel.add(id); draw(); }
  });
}
export function setItems(a) { items = a; const ids = new Set(a.map(p => p.id)); [...sel].forEach(i => ids.has(i) || sel.delete(i)); draw(); }
export const getSelected = () => items.filter(p => sel.has(p.id));

function filtered() {
  const q = $('#fQ').value.trim().toLowerCase(), u = $('#fUnit').value, d = $('#fDiff').value, y = $('#fYear').value;
  return items.filter(p => (!u || p.unit === u) && (!d || p.difficulty === d) && (!y || String(p.year) === y) &&
    (!q || (p.body + (p.source || '')).toLowerCase().includes(q)));
}
function draw() {
  const years = [...new Set(items.map(p => p.year).filter(Boolean))].sort((a, b) => b - a), cur = $('#fYear').value;
  $('#fYear').innerHTML = opts(years, '전체'); $('#fYear').value = cur;
  const list = filtered();
  $('#count').textContent = `전체 ${items.length}문항 중 ${list.length}문항`;
  $('#list').innerHTML = list.length ? list.map(p => `
    <article class="card ${sel.has(p.id) ? 'on' : ''}" data-id="${p.id}">
      <input type="checkbox" ${sel.has(p.id) ? 'checked' : ''} aria-label="문항 선택">
      <div><div class="meta"><span class="tag">${p.unit}</span><span class="tag">${p.difficulty}</span>${p.year ? `<span class="tag">${p.year}</span>` : ''}${p.source ? `<span>${esc(p.source)}</span>` : ''}</div>
      <div class="body">${math(p.body)}</div>${p.answer ? `<div class="ans">정답 ${esc(p.answer)}</div>` : ''}</div>
      <button class="ghost" data-edit>수정</button></article>`).join('')
    : `<div class="empty">${items.length ? '조건에 맞는 문항이 없어요. 필터를 바꿔 보세요.' : '아직 문항이 없어요. “새 문항”으로 첫 문항을 등록하세요.'}</div>`;
  cb.onSelect?.(sel.size);
}
