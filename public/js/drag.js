// 내 문항 목록의 드래그 기능 (파일 탐색기처럼)
//  1) 빈 곳에서 끌어서 네모 영역으로 여러 문항 선택 (Ctrl/Shift를 누르고 끌면 기존 선택에 더해요, 가장자리에서는 자동 스크롤)
//  2) 문항 카드를 끌어서 아래에 나타나는 칸에 놓기: 시험지 만들기 · 한글(HWPX)로 내보내기 · 삭제
import { $ } from './util.js';
import { ic, icons } from './icons.js';

const CSS = `.dg-rect{position:fixed;z-index:50;border:1.5px solid #3b82f6;background:rgba(59,130,246,.14);border-radius:3px;pointer-events:none;display:none}
body.dg-sel{user-select:none;-webkit-user-select:none;cursor:crosshair}
.card[draggable=true]{cursor:default}
.card.on[draggable=true]{cursor:grab}
.dg-zones{position:fixed;left:50%;bottom:22px;transform:translate(-50%,24px);z-index:60;display:flex;gap:12px;opacity:0;pointer-events:none;transition:opacity .15s,transform .15s}
.dg-zones.on{opacity:1;transform:translate(-50%,0);pointer-events:auto}
.dg-z{min-width:150px;padding:14px 18px;border:2px dashed #94a3b8;border-radius:14px;background:rgba(255,255,255,.97);color:#334155;text-align:center;font-weight:700;box-shadow:0 8px 28px rgba(0,0,0,.2);transition:transform .1s}
.dg-z svg,.dg-z i{display:block;margin:0 auto 4px}
.dg-z.hot{border-color:#3b82f6;background:#eff6ff;transform:scale(1.06)}
.dg-z.del.hot{border-color:#e5484d;background:#fff1f2;color:#c1121f}
.dg-badge{position:fixed;top:-100px;left:-100px;padding:6px 12px;background:#2563eb;color:#fff;border-radius:999px;font:700 13px sans-serif}`;

// h: { getSel() → Set, setSel(Set), onExam(), onHwpx(), onDelete() }
export function initDrag(h) {
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  const pane = $('#paneMine'), list = $('#list');
  const rectEl = Object.assign(document.createElement('div'), { className: 'dg-rect' });
  const zones = Object.assign(document.createElement('div'), { className: 'dg-zones' });
  zones.innerHTML = `<div class="dg-z" data-z="exam">${ic('file-pen')}시험지 만들기</div><div class="dg-z" data-z="hwpx">${ic('file-down')}한글(HWPX)로 내보내기</div><div class="dg-z del" data-z="del">${ic('trash-2')}삭제</div>`;
  document.body.append(rectEl, zones); icons();

  // ── 1) 네모 영역 선택
  let m = null; // { ax, ay(문서 좌표), px, py(현재 포인터, 화면 좌표), mod, base, on, raf, last }
  const INTERACTIVE = 'button,input,select,textarea,a,label,summary,dialog,.ans-box,.pagination';
  const stop = () => { if (!m) return; cancelAnimationFrame(m.raf); m = null; rectEl.style.display = 'none'; document.body.classList.remove('dg-sel'); };
  const update = () => {
    const x0 = Math.min(m.ax - scrollX, m.px), x1 = Math.max(m.ax - scrollX, m.px), y0 = Math.min(m.ay - scrollY, m.py), y1 = Math.max(m.ay - scrollY, m.py);
    Object.assign(rectEl.style, { display: 'block', left: x0 + 'px', top: y0 + 'px', width: x1 - x0 + 'px', height: y1 - y0 + 'px' });
    const hit = [...list.querySelectorAll('.card')].filter(c => { const r = c.getBoundingClientRect(); return r.right >= x0 && r.left <= x1 && r.bottom >= y0 && r.top <= y1; }).map(c => c.dataset.id);
    const next = new Set([...(m.mod ? m.base : []), ...hit]), k = [...next].join('|');
    if (k !== m.last) { m.last = k; h.setSel(next); }
  };
  const tick = () => {
    if (!m || !m.on) return;
    const edge = 70; // 화면 위·아래 가장자리에 가면 목록이 따라 움직여요
    if (m.py < edge) scrollBy(0, -Math.ceil((edge - m.py) / 4)); else if (m.py > innerHeight - edge) scrollBy(0, Math.ceil((m.py - (innerHeight - edge)) / 4));
    update(); m.raf = requestAnimationFrame(tick);
  };
  pane.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.pointerType === 'touch' || m || e.target.closest(INTERACTIVE)) return;
    const mod = e.ctrlKey || e.metaKey || e.shiftKey;
    const card = e.target.closest('.card'); // 이미 선택된 카드를 끌면 카드 끌기(2번), 선택 안 된 카드 위에서 끌면 영역 선택 (파일 탐색기처럼)
    if (card && !mod && h.getSel().has(card.dataset.id)) return;
    m = { ax: e.clientX + scrollX, ay: e.clientY + scrollY, px: e.clientX, py: e.clientY, sx: e.clientX, sy: e.clientY, mod, base: h.getSel(), on: false, raf: 0, last: null, inList: !!e.target.closest('#list') && !card };
  });
  document.addEventListener('pointermove', e => {
    if (!m) return; m.px = e.clientX; m.py = e.clientY;
    if (!m.on && Math.hypot(m.px - m.sx, m.py - m.sy) > 5) { m.on = true; document.body.classList.add('dg-sel'); getSelection()?.removeAllRanges(); m.raf = requestAnimationFrame(tick); }
  });
  document.addEventListener('pointerup', () => { if (!m) return; if (!m.on && !m.mod && m.inList) h.setSel(new Set()); stop(); }); // 빈 곳을 그냥 누르면 선택 해제
  document.addEventListener('pointercancel', stop);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && m?.on) { h.setSel(m.base); stop(); } });
  document.addEventListener('dragstart', e => { if (m) e.preventDefault(); }, true); // 영역 선택 중에는 카드 끌기가 시작되지 않게

  // ── 2) 카드 끌어서 놓기
  const hide = () => { zones.classList.remove('on'); zones.querySelectorAll('.hot').forEach(z => z.classList.remove('hot')); };
  list.addEventListener('dragstart', e => {
    const c = e.target.closest?.('.card'); if (!c || m) return;
    let s = h.getSel(); if (!s.has(c.dataset.id)) { s = new Set([c.dataset.id]); h.setSel(s); } // 선택 안 된 카드를 끌면 그 카드만 선택
    e.dataTransfer.setData('text/plain', [...s].join(',')); e.dataTransfer.effectAllowed = 'move';
    const b = Object.assign(document.createElement('div'), { className: 'dg-badge', textContent: `${s.size}문항` });
    document.body.append(b); e.dataTransfer.setDragImage(b, 16, 16); setTimeout(() => b.remove());
    requestAnimationFrame(() => zones.classList.add('on')); // 끌기가 시작된 다음에 보여야 끌기가 끊기지 않아요
  });
  document.addEventListener('dragend', hide);
  zones.addEventListener('dragover', e => { const z = e.target.closest('[data-z]'); if (!z) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; zones.querySelectorAll('.hot').forEach(x => x !== z && x.classList.remove('hot')); z.classList.add('hot'); });
  zones.addEventListener('dragleave', e => { const z = e.target.closest('[data-z]'); if (z && !z.contains(e.relatedTarget)) z.classList.remove('hot'); });
  zones.addEventListener('drop', e => {
    const z = e.target.closest('[data-z]'); if (!z) return; e.preventDefault(); hide();
    if (z.dataset.z === 'exam') h.onExam(); else if (z.dataset.z === 'hwpx') h.onHwpx(); else h.onDelete();
  });
}
