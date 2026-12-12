// 문항 편집창: 내 문항 목록에서 문항을 고쳐요. 입력 칸은 pform.js(공용 양식)가 그려요.
// 왼쪽 입력 + 오른쪽 시험지 미리보기 · 그림은 캡처에서 직접 드래그해 자르고, AI는 위치만 추천해 줘요(참고용).
import { toast } from './util.js';
import { ic, icons } from './icons.js';
import { mountForm } from './pform.js';

let dlg, form, cur = null, cb = {}, dirty = false, saving = false;
const q = k => dlg.querySelector(`[data-e="${k}"]`);

function build() {
  dlg = document.getElementById('dlg') || document.body.appendChild(Object.assign(document.createElement('dialog'), { id: 'dlg' }));
  dlg.className = 'pfd'; dlg.setAttribute('aria-label', '문항 편집');
  dlg.innerHTML = `<header class="pfd-h"><h2 data-e="title"></h2><span class="sp"></span><button type="button" class="icon-btn ghost" data-e="x" aria-label="닫기">${ic('x')}</button></header>
    <div class="pfd-b" data-e="body"></div>
    <footer class="pfd-f"><button type="button" class="danger" data-e="del">${ic('trash-2')}삭제</button><span class="sp"></span><span class="lbl" data-e="msg" role="status"></span>
      <button type="button" class="ghost" data-e="no">취소</button><button type="button" class="primary" data-e="save">${ic('check')}저장<kbd>Ctrl+S</kbd></button></footer>`;
  form = mountForm(q('body'), { cropAI: true, onChange: () => { dirty = true; } });
  const close = () => { if (dirty && !confirm('저장하지 않은 변경이 있어요. 닫을까요?')) return; dirty = false; dlg.close(); };
  q('x').onclick = close; q('no').onclick = close;
  dlg.addEventListener('cancel', e => { if (dirty && !confirm('저장하지 않은 변경이 있어요. 닫을까요?')) e.preventDefault(); }); // Esc
  q('save').onclick = save;
  q('del').onclick = async () => { if (cur && confirm('이 문항을 삭제할까요?')) { await cb.onDelete(cur.id); dirty = false; dlg.close(); toast('삭제했어요', 'info'); } };
  dlg.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } });
}
export function initEdit(handlers) { cb = handlers; build(); }

async function save() {
  if (saving) return;
  form.setTried(true); const m = form.validate(true);
  if (m.length) { dlg.querySelector('.pf .bad')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
  saving = true; q('save').disabled = true;
  try { await cb.onSave(form.get(true)); dirty = false; dlg.close(); toast('저장했어요'); }
  finally { saving = false; q('save').disabled = false; }
}
export function openEditor(p) {
  cur = p || null;
  q('title').innerHTML = `${ic(p ? 'pencil' : 'plus')}${p ? '문항 수정' : '새 문항'} <small>* 표시는 필수</small>`;
  form.load(p || null); form.setTried(!!p); // 기존 문항은 빠진 필수 항목을 바로 표시
  q('del').hidden = !p; q('msg').textContent = ''; dirty = false; icons();
  dlg.showModal(); q('body').scrollTop = 0;
}
