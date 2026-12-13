// 선생님 화면: 내 문항 / 자료실
import * as store from './store.js';
import { initView, setItems, getSelected, clearSel, refreshFilters, getSel, setSel } from './view.js';
import { openCurriculum } from './curriculum.js';
import { initDrag } from './drag.js';
import { initEdit, openEditor } from './edit.js';
import { initUpload, openUpload } from './upload.js';
import { openNew } from './newq.js';
import { openExamImport } from './examimport.js';
import { mountLibrary } from './library.js';
import { buildHwpx } from './hwpx.js';
import { openExam } from './exam.js';
import { drawStats } from './stats.js';
import { mountSolve } from './solve.js';
import { SAMPLES } from './samples.js';
import { guessTopic } from './topic.js';
import { $, toast, dl, today, esc, setCurriculum } from './util.js';
import { ic, icons } from './icons.js';

const refresh = async () => setItems(await store.list());
// 선생님이 고친 교육과정(과목·단원)을 저장소에서 읽어 적용해요
const applyCur = async () => { try { setCurriculum(await store.loadCur()); } catch {} };
// 한글 내보내기 옵션 (단 수 · 출처 표시)은 이 기기에 기억해요
const HW = (() => { try { return { cols: 1, src: false, pts: true, per: 0, ...JSON.parse(localStorage.getItem('ub_hw') || '{}') }; } catch { return { cols: 1, src: false, pts: true, per: 0 }; } })();
const saveHW = () => { try { localStorage.setItem('ub_hw', JSON.stringify(HW)); } catch {} };
function mountHwOpts() {
  const b = $('#xExport'); if (!b || $('#hwCols')) return;
  const w = Object.assign(document.createElement('span'), { className: 'hw-opts' });
  w.style.cssText = 'display:inline-flex;gap:10px;align-items:center;margin-right:8px;font-size:13px';
  w.innerHTML = `<label>한글 <select id="hwCols"><option value="1">1단</option><option value="2">2단</option></select></label><label><select id="hwPer"><option value="0">쪽당 자동</option><option value="2">쪽당 2문항</option><option value="4">쪽당 4문항</option></select></label><label><input type="checkbox" id="hwPts"> 배점 표시</label><label><input type="checkbox" id="hwSrc"> 출처 표시</label>`;
  b.before(w); $('#hwCols').value = String(HW.cols); $('#hwSrc').checked = !!HW.src; $('#hwPts').checked = HW.pts !== false; $('#hwPer').value = String(HW.per || 0);
  $('#hwCols').onchange = () => { HW.cols = +$('#hwCols').value === 2 ? 2 : 1; saveHW(); };
  $('#hwSrc').onchange = () => { HW.src = $('#hwSrc').checked; saveHW(); };
  $('#hwPts').onchange = () => { HW.pts = $('#hwPts').checked; saveHW(); };
  $('#hwPer').onchange = () => { HW.per = +$('#hwPer').value || 0; saveHW(); };
}
const normB = s => String(s || '').replace(/[\s$]/g, '');
// 평가원·교육청 문항 → 내 문항 (같은 출처·본문이 이미 있으면 건너뛰어요). 학생 자료실에 중복으로 뜨지 않게 fromExam 표시를 달아요.
async function importExam(items) {
  const seen = new Set((await store.list()).map(p => (p.source || '') + '|' + normB(p.body))), fresh = [];
  for (const q of items) {
    const k = (q.source || '') + '|' + normB(q.body); if (seen.has(k)) continue; seen.add(k);
    fresh.push({ subject: q.subject, unit: q.unit || '', topic: q.topic || '', difficulty: q.difficulty, year: q.year, source: q.source || '', number: q.number || null, type: q.type === '단답형' ? '단답형' : '객관식',
      points: q.points || null, body: q.body, box: q.box || '', choices: q.choices || [], image: q.image || '', answer: q.answer || '', solution: q.solution || '', fromExam: q.id });
  }
  if (fresh.length) { await store.putMany(fresh); await refresh(); }
  return { added: fresh.length, skipped: items.length - fresh.length };
}
let libMounted = false, examLib = null, isAdmin = false, solveMounted = false;

function tab(name) {
  document.querySelectorAll('.tab').forEach(t => { const on = t.dataset.tab === name; t.classList.toggle('on', on); t.setAttribute('aria-selected', on); });
  $('#paneMine').hidden = name !== 'mine'; $('#paneLib').hidden = name !== 'lib'; $('#paneStat').hidden = name !== 'stat'; $('#paneExam').hidden = name !== 'exam'; $('#paneSolve').hidden = name !== 'solve';
  if (name === 'solve' && !solveMounted) { solveMounted = true; mountSolve($('#solveRoot'), { admin: isAdmin }); }
  if (name === 'stat') store.list().then(drawStats);
  if (name === 'lib' && !libMounted) { libMounted = true; mountLibrary($('#libRoot')); }
  if (name === 'exam' && !examLib) examLib = mountLibrary($('#examRoot'), { exam: true, api: '/api/exam', title: '평가원·교육청', admin: isAdmin, onImport: importExam, onUpload: () => openUpload({ exam: true }) });
  history.replaceState(null, '', name !== 'mine' ? '#' + name : location.pathname);
}
const CHIP = { idle: ['', ''], pending: ['loader-circle', '저장 중', 'busy spin'], saving: ['loader-circle', '저장 중', 'busy spin'], saved: ['cloud-check', '저장됨', 'ok'],
  offline: ['cloud-off', '오프라인 · 이 기기에 저장됨', 'warn'], error: ['triangle-alert', '서버 저장 실패 · 곧 다시 시도', 'warn'] };
function chip(s) {
  const [i, t, c] = CHIP[s.s] || CHIP.idle, el = $('#syncChip'); el.hidden = !i; el.className = 'chip ' + (c || '');
  el.innerHTML = i ? `${ic(i)}<span>${esc(t)}</span>` : ''; el.title = s.msg || ''; icons();
}
async function exportHwpx() {
  const sel = getSelected(); if (!sel.length) return;
  const b = $('#xExport'); b.disabled = true;
  try {
    const d = today(); dl(await buildHwpx(sel, '', { cols: HW.cols, src: HW.src, pts: HW.pts, per: HW.per, start: sel.length === 1 && sel[0].fromExam ? sel[0].number : 1 }), `unvul-bank_문제지_${d}.hwpx`); // 기출에서 가져온 문항 하나만 내보내면 원래 번호를 지켜요
    if ($('#xKey').checked) { await new Promise(r => setTimeout(r, 500)); dl(await buildHwpx(sel.map(p => ({ body: `정답 ${p.answer}${p.solution ? '\n' + p.solution : ''}` })), '', { cols: HW.cols }), `unvul-bank_해설지_${d}.hwpx`); }
    toast('한글 파일을 내려받았어요');
  } catch (e) { alert('한글 파일을 만들지 못했어요: ' + e.message); }
  b.disabled = false;
}

async function main() {
  const r = await fetch('/api/me').catch(() => null); // 오프라인이면 이 기기의 데이터로 계속 작업
  if (r?.status === 401) return location.replace('/');
  const me = r?.ok ? await r.json() : null;
  if (me && me.role === 'student') return location.replace('/');
  if (me) { $('#who').textContent = me.name; $('#goAdmin').hidden = me.role !== 'admin'; }
  isAdmin = me?.role === 'admin';

  const reload = async () => { await applyCur(); refreshFilters(); await refresh(); };
  initView({ onCurriculum: () => openCurriculum(reload), onEdit: openEditor, onSelect: n => { $('#selCount').textContent = n; $('#xbar').hidden = !n; } });
  initEdit({ onSave: async p => { await store.put(p); await refresh(); }, onDelete: async id => { await store.del(id); await refresh(); } });
  initUpload({ onSaved: refresh, onExamSaved: () => examLib?.reload() });
  store.onStatus(chip); store.onSynced(reload);

  document.querySelectorAll('.tab').forEach(t => t.onclick = () => tab(t.dataset.tab));
  // "새 문항"은 바로 입력창을 열지 않고 먼저 고르게 해요: 기출 문항 가져오기 / 직접 문항 가져오기
  const goNew = () => openNew({ onExam: () => openExamImport({ onImport: importExam }), onDirect: () => openUpload() });
  $('#btnNew').onclick = goNew; $('#btnUpload').onclick = () => openUpload();
  $('#xExport').onclick = exportHwpx; $('#xExam').onclick = () => openExam(getSelected());
  $('#btnTopic').onclick = async () => {
    const todo = (await store.list()).filter(p => p.subject && p.unit && !p.topic).map(p => ({ ...p, topic: guessTopic(p.subject, p.unit, p.body + ' ' + (p.box || '')) })).filter(p => p.topic);
    if (!todo.length) return toast('채울 소단원이 없어요 (대수·미적분Ⅰ·확률과 통계만 추천해요)', 'info');
    await store.putMany(todo); await refresh(); toast(`${todo.length}문항의 소단원을 채웠어요`);
  };
  $('#btnSample').onclick = async () => { await store.putMany(SAMPLES); await refresh(); toast(`예시문항 ${SAMPLES.length}개를 넣었어요`); }; $('#xClear').onclick = clearSel;
  const delSel = async () => {
    const s = getSelected(); if (!s.length || !confirm(`선택한 ${s.length}문항을 삭제할까요?`)) return;
    await store.delMany(s.map(p => p.id)); clearSel(); await refresh(); toast(`${s.length}문항을 삭제했어요`, 'info');
  };
  $('#xDel').onclick = delSel; mountHwOpts();
  initDrag({ getSel, setSel, onExam: () => openExam(getSelected()), onHwpx: exportHwpx, onDelete: delSel });
  $('#btnBackup').onclick = async () => { dl(new Blob([JSON.stringify(await store.list(), null, 1)], { type: 'application/json' }), `unvul-bank_백업_${today()}.json`); toast('백업 파일을 내려받았어요'); };
  $('#btnRestore').onclick = () => $('#bkFile').click();
  $('#bkFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const n = await store.importAll(JSON.parse(await f.text())); await refresh(); toast(`${n}문항을 복원했어요`); } catch (err) { toast(err.message || '복원하지 못했어요', 'err'); }
  };
  $('#btnOut').onclick = async () => { await fetch('/auth/logout', { method: 'POST' }); location.href = '/'; };

  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open], .sv:not([hidden])') || e.target.matches('input,textarea,select')) return;
    if (e.key === 'n') { e.preventDefault(); goNew(); } else if (e.key === 'u') { e.preventDefault(); openUpload(); }
    else if (e.key === '/') { e.preventDefault(); tab('mine'); $('#fQ').focus(); }
  });
  await store.init(me?.sub); await applyCur(); refreshFilters(); await refresh(); store.start(); tab(['lib', 'exam', 'stat', 'solve'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'mine'); icons();
}
main();