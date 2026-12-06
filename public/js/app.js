// 선생님 화면: 내 문항 / 자료실
import * as store from './store.js';
import { initView, setItems, getSelected, clearSel } from './view.js';
import { initEdit, openEditor } from './edit.js';
import { initUpload, openUpload } from './upload.js';
import { mountLibrary } from './library.js';
import { buildHwpx } from './hwpx.js';
import { openExam } from './exam.js';
import { drawStats } from './stats.js';
import { SAMPLES } from './samples.js';
import { guessTopic } from './topic.js';
import { $, toast, dl, today, esc } from './util.js';
import { ic, icons } from './icons.js';

const refresh = async () => setItems(await store.list());
let libMounted = false;

function tab(name) {
  document.querySelectorAll('.tab').forEach(t => { const on = t.dataset.tab === name; t.classList.toggle('on', on); t.setAttribute('aria-selected', on); });
  $('#paneMine').hidden = name !== 'mine'; $('#paneLib').hidden = name !== 'lib'; $('#paneStat').hidden = name !== 'stat';
  if (name === 'stat') store.list().then(drawStats);
  if (name === 'lib' && !libMounted) { libMounted = true; mountLibrary($('#libRoot')); }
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
    const d = today(); dl(await buildHwpx(sel), `unvul-bank_문제지_${d}.hwpx`);
    if ($('#xKey').checked) { await new Promise(r => setTimeout(r, 500)); dl(await buildHwpx(sel.map(p => ({ body: `정답 ${p.answer}${p.solution ? '\n' + p.solution : ''}` }))), `unvul-bank_해설지_${d}.hwpx`); }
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

  initView({ onEdit: openEditor, onSelect: n => { $('#selCount').textContent = n; $('#xbar').hidden = !n; } });
  initEdit({ onSave: async p => { await store.put(p); await refresh(); }, onDelete: async id => { await store.del(id); await refresh(); } });
  initUpload({ onSaved: refresh });
  store.onStatus(chip); store.onSynced(refresh);

  document.querySelectorAll('.tab').forEach(t => t.onclick = () => tab(t.dataset.tab));
  $('#btnNew').onclick = () => openEditor(null); $('#btnUpload').onclick = openUpload;
  $('#xExport').onclick = exportHwpx; $('#xExam').onclick = () => openExam(getSelected());
  $('#btnTopic').onclick = async () => {
    const todo = (await store.list()).filter(p => p.subject && p.unit && !p.topic).map(p => ({ ...p, topic: guessTopic(p.subject, p.unit, p.body + ' ' + (p.box || '')) })).filter(p => p.topic);
    if (!todo.length) return toast('채울 소단원이 없어요 (대수·미적분Ⅰ·확률과 통계만 추천해요)', 'info');
    await store.putMany(todo); await refresh(); toast(`${todo.length}문항의 소단원을 채웠어요`);
  };
  $('#btnSample').onclick = async () => { await store.putMany(SAMPLES); await refresh(); toast(`예시문항 ${SAMPLES.length}개를 넣었어요`); }; $('#xClear').onclick = clearSel;
  $('#xDel').onclick = async () => {
    const s = getSelected(); if (!s.length || !confirm(`선택한 ${s.length}문항을 삭제할까요?`)) return;
    await store.delMany(s.map(p => p.id)); clearSel(); await refresh(); toast(`${s.length}문항을 삭제했어요`, 'info');
  };
  $('#btnBackup').onclick = async () => { dl(new Blob([JSON.stringify(await store.list(), null, 1)], { type: 'application/json' }), `unvul-bank_백업_${today()}.json`); toast('백업 파일을 내려받았어요'); };
  $('#btnRestore').onclick = () => $('#bkFile').click();
  $('#bkFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const n = await store.importAll(JSON.parse(await f.text())); await refresh(); toast(`${n}문항을 복원했어요`); } catch (err) { toast(err.message || '복원하지 못했어요', 'err'); }
  };
  $('#btnOut').onclick = async () => { await fetch('/auth/logout', { method: 'POST' }); location.href = '/'; };

  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || e.target.matches('input,textarea,select')) return;
    if (e.key === 'n') { e.preventDefault(); openEditor(null); } else if (e.key === 'u') { e.preventDefault(); openUpload(); }
    else if (e.key === '/') { e.preventDefault(); tab('mine'); $('#fQ').focus(); }
  });
  await store.init(me?.sub); await refresh(); store.start(); tab(['lib', 'stat'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'mine'); icons();
}
main();