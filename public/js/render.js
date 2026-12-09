// 문항 하나를 화면·인쇄용 HTML로 그립니다: 본문 + 배점 + 조건 박스 + 그림 + ①~⑤ 선지
import { esc, math, itemize } from './util.js';
export const CIRC = ['①', '②', '③', '④', '⑤'];
export const PCSS = `.cbox{border:1.5px solid var(--ink,#000);padding:8px 14px;margin:10px 0;border-radius:2px;line-height:1.9}
.chs{display:flex;flex-wrap:wrap;gap:4px 22px;margin-top:10px}.chs span{white-space:nowrap}
.pimg{display:block;max-width:min(100%,380px);margin:10px auto;border-radius:6px}
.pt{font-weight:600;color:var(--mute,#444)}`;
export const probHTML = (p, o = {}) => `${o.num && p.number ? `<b class="qn">${p.number}.</b> ` : ''}${math(p.body)}${o.pts !== false && p.points ? ` <span class="pt">[${p.points}점]</span>` : ''}`
  + (p.box ? `<div class="cbox">${math(itemize(p.box))}</div>` : '')
  + (p.image ? `<img class="pimg" src="${esc(p.image)}" alt="문항 그림">` : '')
  + (p.choices?.some(Boolean) ? `<div class="chs">${p.choices.map((c, i) => c ? `<span>${CIRC[i]} ${math(c)}</span>` : '').join('')}</div>` : '');
if (typeof document !== 'undefined') document.head.append(Object.assign(document.createElement('style'), { textContent: PCSS }));
