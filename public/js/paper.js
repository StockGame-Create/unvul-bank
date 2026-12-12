// 실제 시험지(수능 문제지) 모양으로 문항을 그리고, A4 2단 쪽으로 나눠요.
import { esc, fixMath, itemize } from './util.js';
import { layoutOf, lastText, tableHTML } from './tables.js';
export const MM = 96 / 25.4, CIRC = ['①', '②', '③', '④', '⑤'];
// 시험지 수식: 한글(HWP)처럼 분수·lim을 본문 크기 그대로(디스플레이 스타일) 그려요
const kx = x => { try { return katex.renderToString('\\displaystyle ' + x, { throwOnError: false, strict: 'ignore' }); } catch { return esc(x); } };
export const math = t => fixMath(t).split(/(\$[^$]+\$)/).map(s => s.length > 2 && s[0] === '$' && s.endsWith('$') && globalThis.katex ? kx(s.slice(1, -1)) : esc(s).replace(/\n/g, '<br>')).join('');
// 조건 박스: (가)(나) 라벨은 왼쪽, 이어지는 줄은 글자에 맞춰 들여써요
const TITLE = /^[<〈《]\s*보\s*기\s*[>〉》]$/, LABEL = /^(\([^)\s]{1,3}\)|[ㄱ-ㅎ]\.)\s*(.*)$/;
const boxWrap = t => {
  const ls = itemize(t).split(/\r?\n/).map(l => l.trim()).filter(Boolean), title = ls.length && TITLE.test(ls[0]) ? ls.shift() : '', labeled = ls.some(l => LABEL.test(l));
  const rows = ls.map(l => { const m = LABEL.exec(l); return m ? `<div class="pp-i"><span class="pp-lb">${esc(m[1])}</span><span class="pp-ic">${math(m[2])}</span></div>` : `<div class="pp-i${labeled ? ' c' : ''}"><span class="pp-ic">${math(l)}</span></div>`; }).join('');
  return `<div class="pp-box${title ? ' has-t' : ''}">${title ? '<div class="pp-bt">&lt;보 기&gt;</div>' : ''}${rows}</div>`;
};
const plain = s => String(s || '').replace(/\\[a-z]+|[${}^_]/g, '');
const chHTML = p => {
  const c = (p.choices || []).map((v, i) => v ? [i, v] : null).filter(Boolean); if (!c.length) return '';
  const n = Math.max(...c.map(([, v]) => plain(v).length));
  return `<div class="pp-ch ${n <= 7 ? 'r1' : n <= 16 ? 'r2' : 'r3'}">${c.map(([i, v]) => `<span>${CIRC[i]} ${math(v)}</span>`).join('')}</div>`;
};
// 문항 한 개. n이 null이면 번호 없이(카드·보기 창), label은 "5지선다형"/"단답형" 상자
export const qHTML = (p, n = null, o = {}) => {
  const parts = layoutOf(p), li = lastText(parts), first = parts[0]?.k === 't';
  const num = n != null ? `<b class="pp-n">${n}.</b>` : p.number ? `<b class="pp-n">${p.number}.</b>` : '';
  const pts = o.pts !== false && p.points ? ` <span class="pp-p">[${p.points}점]</span>` : '';
  const rest = parts.map((x, k) => k === 0 && first ? '' : x.k === 't' ? `<div class="pp-tx">${math(x.v)}${k === li ? pts : ''}</div>` : x.k === 'box' ? boxWrap(p.box)
    : x.k === 'img' ? `<img class="pp-img" src="${esc(p.image)}" alt="문항 그림">` : tableHTML(p.tables[x.i], math, 'pp-tb')).join('');
  return `<div class="pp-q">${o.label ? `<div class="pp-lab">${o.label}</div>` : ''}
  <div class="pp-row">${num}<div class="pp-t">${first ? math(parts[0].v) + (li === 0 ? pts : '') : li < 0 ? pts : ''}</div></div>
  ${rest}${chHTML(p)}</div>`;
};

const isS = p => p.type === '단답형';
// o: { title, period, area, sub, pts, gap(mm) } → 쪽 HTML 문자열
export async function paginate(list, o) {
  const blocks = list.map((p, i) => qHTML(p, i + 1, { pts: o.pts, label: i && isS(list[i - 1]) === isS(p) ? '' : isS(p) ? '단 답 형' : '5 지 선 다 형' }));
  const m = document.createElement('div'); m.className = 'pp-measure';
  m.innerHTML = blocks.map(b => `<div class="pp-blk" style="padding-bottom:${o.gap}mm">${b}</div>`).join(''); document.body.append(m);
  await document.fonts.ready; await Promise.all([...m.querySelectorAll('img')].map(im => im.decode().catch(() => {})));
  const hs = [...m.children].map(e => e.offsetHeight); m.remove();
  const pages = [[[], []]]; let pi = 0, ci = 0, used = 0;
  hs.forEach((h, i) => {
    const cap = (pi ? 253 : 237) * MM;
    if (used && used + h > cap) { if (ci === 0) ci = 1; else { pi++; ci = 0; pages.push([[], []]); } used = 0; }
    pages[pi][ci].push(`<div class="pp-blk" style="padding-bottom:${o.gap}mm">${blocks[i]}</div>`); used += h;
  });
  const T = pages.length;
  return pages.map((c, k) => `<section class="pp-page"><header class="${k ? 'pp-h2' + (k % 2 ? '' : ' r') : 'pp-h1'}">${k
    ? `<b>${k + 1}</b><h2>${esc(o.area)}</h2>`
    : `<div class="pp-t1"><span>${esc(o.title)}</span><b>1</b></div><div class="pp-t2"><i class="pp-oval">${esc(o.period)}</i><h1>${esc(o.area)}</h1></div>`}</header>
    <div class="pp-cols"><div>${c[0].join('')}</div><div>${c[1].join('')}</div></div>
    <footer><span class="pp-no"><b>${k + 1}</b><em>${T}</em></span><small>${esc(o.sub)}</small></footer></section>`).join('');
}