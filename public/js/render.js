// 문항 하나를 화면·인쇄용 HTML로 그립니다: 본문 + 배점 + 조건 박스 + 그림 + ①~⑤ 선지
import { esc, math, itemize } from './util.js';
import { layoutOf, lastText, tableHTML } from './tables.js';
export const CIRC = ['①', '②', '③', '④', '⑤'];
export const PCSS = `.cbox{border:1.5px solid var(--ink,#000);padding:8px 14px;margin:10px 0;border-radius:2px;line-height:1.9}
.chs{display:flex;flex-wrap:wrap;gap:4px 22px;margin-top:10px}.chs span{white-space:nowrap}
.pimg{display:block;max-width:min(100%,380px);margin:10px auto;border-radius:6px}
.pt{font-weight:600;color:var(--mute,#444)}
.ctb{border-collapse:collapse;margin:10px auto;max-width:100%}.ctb td{border:1px solid var(--ink,#000);padding:3px 10px;text-align:center;line-height:1.7}`;
// 본문 글·박스·그림·표를 layoutOf 순서(본문에 [박스] [그림] [표1] 자리 표시가 있으면 그 자리, 없으면 본문 → 박스 → 그림 → 표)로 그려요
export const probHTML = (p, o = {}) => {
  const parts = layoutOf(p), li = lastText(parts), num = o.num && p.number ? `<b class="qn">${p.number}.</b> ` : '';
  const pts = o.pts !== false && p.points ? ` <span class="pt">[${p.points}점]</span>` : '';
  let h = parts[0]?.k === 't' ? '' : num + (li < 0 ? pts : '');
  parts.forEach((x, k) => {
    if (x.k === 't') { const t = (k === 0 ? num : '') + math(x.v) + (k === li ? pts : ''); h += k === 0 ? t : `<div>${t}</div>`; }
    else if (x.k === 'box') h += `<div class="cbox">${math(itemize(p.box))}</div>`;
    else if (x.k === 'img') h += `<img class="pimg" src="${esc(p.image)}" alt="문항 그림">`;
    else h += tableHTML(p.tables[x.i], math);
  });
  return h + (p.choices?.some(Boolean) ? `<div class="chs">${p.choices.map((c, i) => c ? `<span>${CIRC[i]} ${math(c)}</span>` : '').join('')}</div>` : '');
};
if (typeof document !== 'undefined') document.head.append(Object.assign(document.createElement('style'), { textContent: PCSS }));
