// 학생 화면: 자료실 · 평가원·교육청
import { mountLibrary } from './library.js';
import { $ } from './util.js';
import { icons } from './icons.js';
import { mountSolve } from './solve.js';
let examMounted = false, solveMounted = false;
function tab(name) {
  document.querySelectorAll('.tab').forEach(t => { const on = t.dataset.tab === name; t.classList.toggle('on', on); t.setAttribute('aria-selected', on); });
  $('#solveRoot').hidden = name !== 'solve'; $('#libRoot').hidden = name !== 'lib'; $('#examRoot').hidden = name !== 'exam'; $('#libHint').hidden = name !== 'lib';
  if (name === 'solve' && !solveMounted) { solveMounted = true; mountSolve($('#solveRoot')); }
  if (name === 'exam' && !examMounted) { examMounted = true; mountLibrary($('#examRoot'), { exam: true, api: '/api/exam', title: '평가원·교육청' }); }
  history.replaceState(null, '', name === 'solve' ? location.pathname : '#' + name); icons();
}
(async () => {
  const r = await fetch('/api/me').catch(() => null);
  if (r?.status === 401) return location.replace('/');
  const me = r?.ok ? await r.json() : null;
  if (me) { $('#who').textContent = me.name; if (me.role !== 'student') $('#goTeacher').hidden = false; }
  $('#btnOut').onclick = async () => { await fetch('/auth/logout', { method: 'POST' }); location.href = '/'; };
  document.querySelectorAll('.tab').forEach(t => t.onclick = () => tab(t.dataset.tab));
  mountLibrary($('#libRoot')); tab(['lib', 'exam'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'solve'); icons();
})();
