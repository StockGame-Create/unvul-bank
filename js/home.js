// 첫 화면: 로그인 상태에 따라 버튼이 달라집니다.
import { ic, icons } from './icons.js';
const $ = s => document.querySelector(s);
const ROLE = { admin: '관리자', teacher: '선생님', student: '학생' };
async function getMe() { try { const r = await fetch('/api/me'); return r.ok ? await r.json() : null; } catch { return null; } }
const lib = `<a class="btn sub" href="/student.html">${ic('library')}자료실</a>`;
const apply = label => `<button class="btn sub" id="apply" type="button">${ic('user-check')}${label}</button>`;

function cta(me) {
  if (!me) return `<a class="btn go" href="/auth/login">${ic('log-in')}Google로 로그인</a>
    <p class="note">로그인하면 자료실에서 문제를 검색하고 풀어 볼 수 있어요. 선생님은 신청 후 <b>운영자 승인</b>이 필요해요.</p>`;
  const teacher = `<a class="btn go" href="/teacher.html">${ic('layout-dashboard')}선생님 화면</a>`;
  if (me.role === 'admin') return `${teacher}${lib}<a class="btn sub" href="/admin.html">${ic('shield-check')}신청 관리</a>`;
  if (me.role === 'teacher') return `${teacher}${lib}`;
  if (me.status === 'pending') return `<a class="btn go" href="/student.html">${ic('library')}자료실 열기</a><p class="note">${ic('clock')} 선생님 신청을 운영자가 확인하고 있어요. 승인되면 이 화면에 선생님 버튼이 나타나요.</p>`;
  const rej = me.status === 'rejected' ? `<p class="note">이전 신청은 승인되지 않았어요. 규칙을 확인하고 다시 신청할 수 있어요.</p>` : '';
  return `<a class="btn go" href="/student.html">${ic('library')}자료실 열기</a>${apply(me.status === 'rejected' ? '다시 신청' : '선생님 신청')}${rej}`;
}
async function draw() {
  const me = await getMe();
  $('#cta').innerHTML = cta(me);
  $('#who').textContent = me ? `${me.name} · ${ROLE[me.role]}` : '';
  $('#btnOut').hidden = !me; icons();
  $('#apply')?.addEventListener('click', () => { $('#agree').checked = false; $('#send').disabled = true; $('#dlg').showModal(); });
}
$('#agree').onchange = () => $('#send').disabled = !$('#agree').checked;
$('#cancel').onclick = () => $('#dlg').close();
$('#send').onclick = async () => {
  $('#send').disabled = true;
  try { const r = await fetch('/api/apply', { method: 'POST' }); if (!r.ok && r.status !== 409) throw new Error(); $('#dlg').close(); await draw(); }
  catch { alert('신청하지 못했어요. 잠시 뒤 다시 시도해 주세요.'); $('#send').disabled = false; }
};
$('#btnOut').onclick = async () => { await fetch('/auth/logout', { method: 'POST' }); location.reload(); };
draw();
