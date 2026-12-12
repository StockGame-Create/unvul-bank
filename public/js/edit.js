// 문항 입력/수정 창. 비고(과목)·단원·난이도·출제연도·본문은 필수, 정답·풀이는 선택.
import { $, esc, math, fillSel, SUBJECTS, DIFFS, unitsOf, topicsOf, gradeOf, UNIT_LABELS, parseLabel, missing, fixMath, api, toast } from './util.js';
import { ic, icons } from './icons.js';
import { latexToHnc } from './latex2hnc.js';
import { probHTML } from './render.js';
import { guessTopic } from './topic.js';
import { mountTables } from './tbedit.js';
import { cleanTables, copyTables } from './tables.js';
let tb = null, cur = null, cb = {}, tried = false, busy = false, curImg = '';
const TOOLS = [['분수', '\\frac{}{}'], ['√', '\\sqrt{}'], ['n제곱근', '\\sqrt[n]{}'], ['x²', '^{}'], ['x₁', '_{}'], ['∫', '\\int_{}^{}'], ['Σ', '\\sum_{k=1}^{n}'], ['lim', '\\lim_{x\\to }'],
  ['sin', '\\sin '], ['cos', '\\cos '], ['π', '\\pi '], ['θ', '\\theta '], ['≤', '\\le '], ['≥', '\\ge '], ['±', '\\pm '], ['·', '\\cdot '], ['∞', '\\infty '], ['경우', '\\begin{cases} a & (x>0) \\\\ b & (x\\le 0) \\end{cases}']];
const val = id => $('#' + id).value.trim();
const unitSel = (s, v) => { const u = unitsOf(s); fillSel($('#eUnit'), u, !s ? '과목을 먼저 고르세요' : u.length ? '단원 선택' : '단원 없음 · 건너뛰기', v); $('#eUnit').disabled = !!s && !u.length; };
// 단원이 없는 과목(기타)은 소단원도 고를 수 없게 잠가요
const topicSel = (s, u, v) => { const none = !!s && !unitsOf(s).length; fillSel($('#eTopic'), topicsOf(s, u), none ? '소단원 없음' : '선택 안 함', v); $('#eTopic').disabled = none; };
let target = 'eBody'; // 도구 모음이 입력할 칸(본문 또는 풀이)

// 과목 목록은 선생님이 교육과정을 고칠 수 있어서, 창을 열 때마다 다시 채워요
function subjOpts(v = '') {
  fillSel($('#eSubject'), SUBJECTS.map(s => s), '비고 선택', v);
  [...$('#eSubject').options].forEach(o => { if (o.value) o.textContent = gradeOf(o.value) ? `${o.value} (${gradeOf(o.value)})` : o.value; });
}
export function initEdit(handlers) {
  cb = handlers;
  subjOpts();
  fillSel($('#eDiff'), DIFFS, '난이도 선택'); fillSel($('#eUnit'), [], '과목을 먼저 고르세요'); fillSel($('#eTopic'), [], '선택 안 함');
  $('#tools').innerHTML = TOOLS.map(([l], i) => `<button type="button" data-i="${i}">${l}</button>`).join('') + `<button type="button" data-wrap>${ic('braces')}$ $ 감싸기</button>`;
  tb = mountTables($('#tbHost'), { onChange: () => { preview(); touch(); }, onMark: i => { // 본문의 커서 자리에 [표N] 한 줄을 넣어요
    const ta = $('#eBody'), s = ta.selectionStart, pre = ta.value.slice(0, s), mk = `${pre && !pre.endsWith('\n') ? '\n' : ''}[표${i + 1}]\n`;
    ta.setRangeText(mk, s, ta.selectionEnd, 'end'); ta.focus(); preview(); touch(); toast(`본문에 [표${i + 1}] 자리를 넣었어요`, 'info');
  } });
  document.querySelectorAll('#dlg [data-xt]').forEach(b => b.onclick = () => { // 추가 기능 탭 (지금은 표 하나, 나중에 기능을 더 붙일 수 있어요)
    document.querySelectorAll('#dlg [data-xt]').forEach(x => x.classList.toggle('on', x === b)); document.querySelectorAll('#dlg [data-xp]').forEach(x => { x.hidden = x.dataset.xp !== b.dataset.xt; });
  });
  $('#eBody').addEventListener('focus', () => target = 'eBody'); $('#eSol').addEventListener('focus', () => target = 'eSol');
  $('#tools').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const ta = $('#' + target), s = ta.selectionStart, t = ta.selectionEnd, wrap = b.hasAttribute('data-wrap');
    const ins = wrap ? `$${ta.value.slice(s, t)}$` : TOOLS[+b.dataset.i][1];
    ta.setRangeText(ins, s, t, 'end');
    const k = ins.indexOf('{}'); if (k >= 0 && !wrap) ta.setSelectionRange(s + k + 1, s + k + 1);
    ta.focus(); preview(); touch();
  };
  $('#eSubject').addEventListener('change', () => { unitSel($('#eSubject').value); topicSel($('#eSubject').value, ''); touch(); });
  $('#eUnit').addEventListener('change', () => { topicSel($('#eSubject').value, $('#eUnit').value, guessTopic($('#eSubject').value, $('#eUnit').value, val('eBody') + ' ' + val('eBox'))); touch(); });
  ['eBody', 'eSol'].forEach(id => $('#' + id).addEventListener('input', preview));
  $('#dlg').addEventListener('input', touch); $('#dlg').addEventListener('change', touch);
  $('#btnCancel').onclick = () => $('#dlg').close();
  $('#btnSave').onclick = save;
  $('#btnDel').onclick = async () => { if (confirm('이 문항을 삭제할까요?')) { await cb.onDelete(cur.id); $('#dlg').close(); toast('삭제했어요', 'info'); } };
  $('#btnAI').onclick = fillByAI;
  $('#btnImg').onclick = () => $('#eImgFile').click();
  $('#eImgFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) { try { setImg(await imgData(f)); preview(); } catch { toast('그림을 읽지 못했어요', 'err'); } } };
  $('#btnImgDel').onclick = () => { setImg(''); preview(); };
  $('#eType').onchange = () => { $('#chWrap').hidden = val('eType') === '단답형'; preview(); };
  $('#dlg').addEventListener('input', e => { if (/^e(Box|Ch|Pts|Num)/.test(e.target.id)) preview(); });
  $('#dlg').addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } });
}
const collect = () => ({ ...(cur || {}), subject: val('eSubject'), unit: val('eUnit'), topic: val('eTopic'), difficulty: val('eDiff'),
  year: +val('eYear') || null, number: +($('#eNum')?.value || 0) || null, source: val('eSrc'), type: val('eType') || '객관식', points: +val('ePts') || null, box: fixMath(val('eBox')),
  choices: val('eType') === '단답형' ? [] : [0, 1, 2, 3, 4].map(i => fixMath(val('eCh' + i))), image: curImg,
  tables: cleanTables(tb?.get()).map(t => ({ rows: t.rows.map(r => r.map(fixMath)) })),
  body: fixMath(val('eBody')), answer: fixMath(val('eAns')), solution: fixMath(val('eSol')) });
function setImg(s) { curImg = s; const i = $('#eImgPv'); i.hidden = !s; if (s) i.src = s; $('#btnImgDel').hidden = !s; }
async function imgData(f) { // 그림은 긴 변 800px로 줄여 저장해요 (저장 용량 절약)
  const b = await createImageBitmap(f), k = Math.min(1, 800 / Math.max(b.width, b.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(b.width * k), height: Math.round(b.height * k) }), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .82);
}

function touch() { if (tried) check(); }
function check() {
  const m = missing(collect()), keys = new Set(m.map(x => x.key));
  document.querySelectorAll('#dlg [data-req]').forEach(l => l.classList.toggle('bad', keys.has(l.dataset.req)));
  const box = $('#eErr'); box.hidden = !m.length;
  box.innerHTML = m.length ? `${ic('triangle-alert')}<span>필수 항목을 채워 주세요: <b>${m.map(x => x.label).join(', ')}</b></span>` : '';
  icons(); return m;
}
async function save() {
  tried = true; if (check().length) { $('#dlg .bad')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
  $('#btnSave').disabled = true;
  try { await cb.onSave(collect()); $('#dlg').close(); toast('저장했어요'); } finally { $('#btnSave').disabled = false; }
}
function preview() {
  const v = $('#eBody').value;
  $('#preview').innerHTML = v ? probHTML(collect(), { num: true }) : '<span class="lbl">본문을 입력하면 여기에 보여요</span>';
  const nt = cleanTables(tb.get()).length; $('#tbCount').textContent = nt || '';
  $('#pvSol').innerHTML = math($('#eSol').value) || '<span class="lbl">풀이를 입력하면 여기에 보여요</span>';
  $('#hncOut').textContent = (fixMath(v + ' ' + val('eBox')).match(/\$[^$]+\$/g) || []).map(m => latexToHnc(m.slice(1, -1))).join('\n') || '(수식 없음)';
}
async function fillByAI() {
  const body = val('eBody'), msg = $('#aiMsg'); if (busy) return;
  if (!body) { msg.textContent = '본문을 먼저 입력하세요'; return $('#eBody').focus(); }
  if ((val('eAns') || val('eSol')) && !confirm('이미 입력한 정답·풀이를 AI 결과로 바꿀까요?\n(취소하면 비어 있는 칸만 채워요)')) var keep = true;
  busy = true; $('#btnAI').disabled = true; msg.textContent = 'AI가 분석 중이에요…';
  try {
    const x = (await api('/api/ai/analyze', { method: 'POST', body: { body, tables: collect().tables, units: UNIT_LABELS, diffs: DIFFS } })).problems?.[0];
    if (!x) throw new Error('AI가 결과를 주지 못했어요');
    const l = parseLabel(x.unit);
    if (l && !val('eSubject')) { $('#eSubject').value = l.subject; fillSel($('#eUnit'), unitsOf(l.subject), '단원 선택', l.unit); fillSel($('#eTopic'), topicsOf(l.subject, l.unit), '선택 안 함'); }
    if (!val('eDiff')) $('#eDiff').value = x.difficulty;
    if (!val('eTopic')) $('#eTopic').value = guessTopic(val('eSubject'), val('eUnit'), val('eBody') + ' ' + val('eBox'));
    if (x.answer && (keep ? !val('eAns') : true)) $('#eAns').value = x.answer;
    if (x.solution && (keep ? !val('eSol') : true)) $('#eSol').value = x.solution;
    preview(); touch(); msg.textContent = '채웠어요. 정답과 풀이는 틀릴 수 있으니 꼭 확인하세요.';
  } catch (e) { msg.textContent = e.message; }
  busy = false; $('#btnAI').disabled = false;
}
export function openEditor(p) {
  cur = p || null; tried = false; target = 'eBody';
  $('#dlgTitle').innerHTML = `${ic(p ? 'pencil' : 'plus')}${p ? '문항 수정' : '새 문항'} <small>* 표시는 필수</small>`;
  const sub = p?.subject || '';
  subjOpts(SUBJECTS.includes(sub) ? sub : '');
  unitSel(sub, p?.unit);
  topicSel(sub, p?.unit, p?.topic || guessTopic(sub, p?.unit, (p?.body || '') + ' ' + (p?.box || '')));
  $('#eDiff').value = DIFFS.includes(p?.difficulty) ? p.difficulty : '';
  $('#eYear').value = p?.year || ''; if ($('#eNum')) $('#eNum').value = p?.number || ''; $('#eSrc').value = p?.source || '';
  $('#eBody').value = p?.body || '';
  $('#eType').value = p?.type === '단답형' ? '단답형' : '객관식'; $('#chWrap').hidden = $('#eType').value === '단답형';
  $('#ePts').value = p?.points ? String(p.points) : ''; $('#eBox').value = p?.box || '';
  [0, 1, 2, 3, 4].forEach(i => { $('#eCh' + i).value = p?.choices?.[i] || ''; }); setImg(p?.image || ''); tb.load(copyTables(p?.tables)); $('#eAns').value = p?.answer || ''; $('#eSol').value = p?.solution || '';
  $('#aiMsg').textContent = ''; $('#btnDel').hidden = !p;
  $('#eErr').hidden = true; document.querySelectorAll('#dlg [data-req]').forEach(l => l.classList.remove('bad'));
  preview(); icons(); $('#dlg').showModal();
  if (p) check(), tried = true; // 기존 문항은 빠진 필수 항목을 바로 표시
}