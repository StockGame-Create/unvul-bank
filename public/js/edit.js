// 문항 입력/수정 창 + 수식 미리보기
import { $, opts, math, UNITS, DIFFS } from './util.js';
import { latexToHnc } from './latex2hnc.js';
let cur = null, cb = {};
const TOOLS = [['분수', '\\frac{}{}'], ['√', '\\sqrt{}'], ['n제곱근', '\\sqrt[n]{}'], ['x²', '^{}'], ['x₁', '_{}'], ['∫', '\\int_{}^{}'], ['Σ', '\\sum_{k=1}^{n}'], ['lim', '\\lim_{x\\to }'],
  ['sin', '\\sin '], ['cos', '\\cos '], ['π', '\\pi '], ['θ', '\\theta '], ['≤', '\\le '], ['≥', '\\ge '], ['·', '\\cdot '], ['∞', '\\infty '], ['경우', '\\begin{cases} a & (x>0) \\\\ b & (x\\le 0) \\end{cases}']];

export function initEdit(handlers) {
  cb = handlers;
  $('#eUnit').innerHTML = opts(UNITS); $('#eDiff').innerHTML = opts(DIFFS);
  $('#tools').innerHTML = TOOLS.map(([l], i) => `<button type="button" data-i="${i}">${l}</button>`).join('') + '<button type="button" data-wrap>$ $ 감싸기</button>';
  $('#tools').onclick = e => {
    const b = e.target.closest('button'), ta = $('#eBody'); if (!b) return;
    const s = ta.selectionStart, t = ta.selectionEnd, wrap = b.hasAttribute('data-wrap');
    const ins = wrap ? `$${ta.value.slice(s, t)}$` : TOOLS[+b.dataset.i][1];
    ta.setRangeText(ins, s, t, 'end');
    const k = ins.indexOf('{}'); if (k >= 0 && !wrap) ta.setSelectionRange(s + k + 1, s + k + 1);
    ta.focus(); preview();
  };
  $('#eBody').addEventListener('input', preview);
  $('#btnCancel').onclick = () => $('#dlg').close();
  $('#btnSave').onclick = async () => {
    const body = $('#eBody').value.trim(); if (!body) return $('#eBody').focus();
    await cb.onSave({ ...(cur || {}), unit: $('#eUnit').value, difficulty: $('#eDiff').value, year: +$('#eYear').value || null,
      source: $('#eSrc').value.trim(), body, answer: $('#eAns').value.trim() });
    $('#dlg').close();
  };
  $('#btnDel').onclick = async () => { if (confirm('이 문항을 삭제할까요?')) { await cb.onDelete(cur.id); $('#dlg').close(); } };
}
function preview() {
  const v = $('#eBody').value;
  $('#preview').innerHTML = math(v);
  $('#hncOut').textContent = (v.match(/\$[^$]+\$/g) || []).map(m => latexToHnc(m.slice(1, -1))).join('\n') || '(수식 없음)';
}
export function openEditor(p) {
  cur = p || null;
  $('#dlgTitle').textContent = p ? '문항 수정' : '새 문항';
  $('#eUnit').value = p?.unit || UNITS[0]; $('#eDiff').value = p?.difficulty || DIFFS[1];
  $('#eYear').value = p?.year || ''; $('#eSrc').value = p?.source || '';
  $('#eBody').value = p?.body || ''; $('#eAns').value = p?.answer || '';
  $('#btnDel').style.display = p ? '' : 'none';
  preview(); $('#dlg').showModal();
}
