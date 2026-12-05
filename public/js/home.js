const $ = s => document.querySelector(s);
const me = await fetch('/api/me').then(r => r.ok ? r.json() : null);
const FEATURES = ['문항 직접 입력·수정과 수식 입력(LaTeX → 한컴 수식 자동 변환)', '단원·난이도·출제연도 분류와 필터 검색', '선택한 문항을 한글(HWPX) 파일로 내보내기', '여러 기기에서 문항 동기화', '내 문제를 올려 나만의 문제은행 만들기'];
const about = `<section class="card-lg"><h2>선생님 기능</h2><ul>${FEATURES.map(f => `<li>${f}</li>`).join('')}</ul>
<p class="mute">PDF 업로드 자동 인식(AI)은 준비 중이에요.</p></section>`;

function draw() {
  const h = $('#home');
  if (!me) { h.innerHTML = `<section class="card-lg"><h2>시작하기</h2><p>Google 계정으로 로그인하세요.</p><a class="btn primary" href="/auth/login">Google로 로그인</a></section>${about}`; return; }
  $('#who').textContent = me.name; $('#btnOut').hidden = false;
  if (me.role !== 'student') {
    h.innerHTML = `<section class="card-lg"><h2>${me.role === 'admin' ? '관리자' : '선생님'}으로 로그인했어요</h2><div class="links"><a class="btn primary" href="/teacher.html">선생님 화면</a>${me.role === 'admin' ? '<a class="btn" href="/admin.html">신청 관리</a>' : ''}</div></section>`; return;
  }
  const st = me.status === 'pending' ? `<p class="note">신청이 접수됐어요. 24시간 이내에 답장이 올 거예요.</p>`
    : me.status === 'rejected' ? `<p class="note">이번 신청은 승인되지 않았어요. 다시 신청할 수 있어요.</p>` : '';
  h.innerHTML = `<section class="card-lg"><h2>학생 화면</h2><p class="mute">학생용 기능은 아직 준비 중이에요.</p></section>
    ${about}<section class="card-lg"><h2>선생님 되기</h2><p>선생님이 되면 위 기능을 쓰고 <b>문제를 올릴 수 있어요.</b></p>${st}
    ${me.status === 'pending' ? '' : '<button id="apply" class="primary">선생님 신청</button>'}</section>`;
  $('#apply')?.addEventListener('click', () => { $('#agree').checked = false; $('#send').disabled = true; $('#dlg').showModal(); });
}
$('#agree').onchange = e => $('#send').disabled = !e.target.checked;
$('#cancel').onclick = () => $('#dlg').close();
$('#send').onclick = async () => { $('#send').disabled = true; await fetch('/api/apply', { method: 'POST' }); location.reload(); };
$('#btnOut').onclick = async () => { await fetch('/auth/logout', { method: 'POST' }); location.reload(); };
draw();
