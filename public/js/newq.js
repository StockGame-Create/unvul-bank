// "새 문항" 선택창: 바로 입력창을 띄우지 않고 어떻게 가져올지 먼저 골라요.
//   openNew({ onExam, onDirect })
//    · 기출 문항 가져오기  → 평가원·교육청 자료실에서 골라 내 문항으로 가져와요
//    · 직접 문항 가져오기  → 사진·PDF·한글 파일을 올리거나 빈 문항에서 시작하는 작업창(upload.js)
import { ic, icons } from './icons.js';

let dlg = null, h = {};
function build() {
  dlg = document.createElement('dialog'); dlg.className = 'nq'; dlg.setAttribute('aria-label', '새 문항');
  dlg.innerHTML = `<h2>${ic('plus')}새 문항 <small>어떻게 가져올까요?</small></h2>
    <div class="nq-grid">
      <button type="button" class="nq-card" data-n="exam"><span class="nq-ic">${ic('landmark')}</span><b>기출 문항 가져오기</b>
        <span>평가원·교육청 기출 자료실에서 문항을 골라 내 문항으로 가져와요.</span><em>정답·풀이까지 한 번에 · 코드로 검색</em></button>
      <button type="button" class="nq-card" data-n="direct"><span class="nq-ic">${ic('image-up')}</span><b>직접 문항 가져오기</b>
        <span>사진·PDF·한글(HWPX·HML)을 올리거나 빈 문항에서 시작해, 한 문항씩 크게 보며 고쳐요.</span><em>그림은 직접 드래그해서 자르기</em></button>
    </div>
    <div class="nq-f"><span class="lbl">단축키 U: 바로 파일 올리기</span><span class="sp"></span><button type="button" class="ghost" data-n="x">닫기</button></div>`;
  document.body.append(dlg);
  dlg.addEventListener('click', e => {
    const b = e.target.closest('[data-n]'); if (!b) return; const n = b.dataset.n; dlg.close();
    if (n === 'exam') h.onExam?.(); else if (n === 'direct') h.onDirect?.();
  });
}
export function openNew(handlers = {}) { h = handlers; if (!dlg) build(); icons(); dlg.showModal(); dlg.querySelector('.nq-card')?.focus(); }
