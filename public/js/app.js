import * as store from './store.js';
import { initView, setItems, getSelected } from './view.js';
import { initEdit, openEditor } from './edit.js';
import { buildHwpx } from './hwpx.js';
import { $ } from './util.js';

const me = await fetch('/api/me').then(r => r.ok ? r.json() : null);
if (!me || !['teacher', 'admin'].includes(me.role)) location.replace('/');
$('#who').textContent = me?.name || '';
$('#btnOut').onclick = async () => { await fetch('/auth/logout', { method: 'POST' }); location.href = '/'; };
const refresh = async () => setItems(await store.list());
initView({ onEdit: openEditor, onSelect: n => { $('#selCount').textContent = n; $('#btnExport').disabled = !n; } });
initEdit({ onSave: async p => { await store.put(p); refresh(); }, onDelete: async id => { await store.del(id); refresh(); } });

$('#btnNew').onclick = () => openEditor(null);
$('#btnExport').onclick = async () => {
  const blob = await buildHwpx(getSelected());
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `문제지_${new Date().toISOString().slice(0, 10)}.hwpx` });
  a.click(); URL.revokeObjectURL(a.href);
};
$('#btnSync').onclick = async () => {
  const msg = $('#syncMsg'); msg.textContent = '동기화 중…'; $('#btnSync').disabled = true;
  try { const n = await store.sync(); await refresh(); msg.textContent = `동기화 완료 (${n}문항)`; }
  catch (e) { msg.textContent = e.message; }
  $('#btnSync').disabled = false;
};
refresh();
