// 학생 화면: 자료실만 보여줍니다.
import { mountLibrary } from './library.js';
import { $ } from './util.js';
import { icons } from './icons.js';
(async () => {
  const r = await fetch('/api/me').catch(() => null);
  if (r?.status === 401) return location.replace('/');
  const me = r?.ok ? await r.json() : null;
  if (me) { $('#who').textContent = me.name; if (me.role !== 'student') $('#goTeacher').hidden = false; }
  $('#btnOut').onclick = async () => { await fetch('/auth/logout', { method: 'POST' }); location.href = '/'; };
  mountLibrary($('#libRoot')); icons();
})();
