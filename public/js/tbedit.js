// 표 편집기: 문항 편집창·업로드 카드·관리자 도구에서 함께 써요.
//   const tb = mountTables(호스트요소, { onChange, onMark });  tb.load(표배열)  tb.get() → 표배열(고치는 중인 것 그대로)
// 엑셀·한글에서 표를 복사해 칸에 붙여넣으면(Ctrl+V) 칸이 알아서 채워져요.
import { esc } from './util.js';
import { ic, icons } from './icons.js';
import { MAXT, MAXR, MAXC } from './tables.js';

const CSS = `.tbe .tb{border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:10px 0;background:var(--panel)}
.tb-h{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:8px}.tb-h b{margin-right:6px}.tb-h button{padding:3px 9px;font-size:13px}
.tb-g{overflow:auto;max-width:100%}.tb-g table{border-collapse:collapse}.tb-g td{padding:0;border:1px solid var(--line)}
.tb-g input{width:96px;min-width:0;border:0;border-radius:0;padding:6px 8px;background:transparent;font-size:13px}.tb-g input:focus{outline:2px solid var(--accent);outline-offset:-2px}
.tb-add{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.tb-add input{width:64px;padding:4px 8px}.tb-add label{flex-direction:row;align-items:center;gap:4px;font-size:13px}
.xtabs{display:flex;gap:6px;margin:0 0 8px;border-bottom:1px solid var(--line)}
.xt{border:0;border-bottom:2px solid transparent;border-radius:0;background:none;padding:6px 12px;font-weight:600;color:var(--mute);display:inline-flex;align-items:center;gap:6px}
.xt.on{color:var(--accent);border-bottom-color:var(--accent)}.xt b:not(:empty){background:var(--sel);color:var(--accent);border-radius:99px;padding:0 7px;font-size:12px}`;
if (typeof document !== 'undefined' && !document.getElementById('tbe-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'tbe-css', textContent: CSS }));

const blank = (r, c) => ({ rows: Array.from({ length: r }, () => Array(c).fill('')) });
export function mountTables(host, { onChange, onMark } = {}) {
  let arr = [];
  host.classList.add('tbe');
  const change = () => onChange?.(arr);
  const paint = () => {
    host.innerHTML = arr.map((t, ti) => `<div class="tb" data-t="${ti}">
      <div class="tb-h"><b>표 ${ti + 1}</b>
        <button type="button" class="sm" data-a="r+">${ic('plus')}행</button><button type="button" class="sm ghost" data-a="r-">${ic('minus')}행</button>
        <button type="button" class="sm" data-a="c+">${ic('plus')}열</button><button type="button" class="sm ghost" data-a="c-">${ic('minus')}열</button>
        ${onMark ? `<button type="button" class="sm ghost" data-a="mk" title="본문의 커서 자리에 [표${ti + 1}] 표시를 넣어요. 표시가 없으면 본문·박스·그림 다음에 나와요">${ic('map-pin')}본문에 자리 표시</button>` : ''}
        <span class="sp"></span><button type="button" class="sm ghost danger" data-a="del">${ic('trash-2')}표 삭제</button></div>
      <div class="tb-g"><table><tbody>${t.rows.map((r, ri) => `<tr>${r.map((c, ci) => `<td><input data-r="${ri}" data-c="${ci}" value="${esc(c)}" aria-label="표 ${ti + 1} ${ri + 1}행 ${ci + 1}열" spellcheck="false"></td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`).join('')
      + `<div class="tb-add"><button type="button" class="sm" data-a="new" ${arr.length >= MAXT ? 'disabled' : ''}>${ic('table')}표 추가</button>
        <label>행<input type="number" data-n="r" min="1" max="${MAXR}" value="${host._r || 3}"></label><label>열<input type="number" data-n="c" min="1" max="${MAXC}" value="${host._c || 3}"></label>
        <span class="lbl">엑셀·한글에서 복사한 표는 칸에 바로 붙여넣을 수 있어요. 칸 안의 수식은 $…$ 로 써요.</span></div>`;
    icons();
  };
  host.addEventListener('input', e => {
    const i = e.target; if (i.dataset.n) { host['_' + i.dataset.n] = Math.max(1, +i.value || 1); return; }
    if (i.dataset.r == null) return;
    arr[+i.closest('.tb').dataset.t].rows[+i.dataset.r][+i.dataset.c] = i.value; change();
  });
  host.addEventListener('paste', e => { // 표 형태(탭·줄바꿈)로 복사한 글은 칸에 나눠 넣어요
    const i = e.target, txt = e.clipboardData?.getData('text') || ''; if (i.dataset.r == null || !/[\t\n]/.test(txt.replace(/\n$/, ''))) return;
    e.preventDefault();
    const t = arr[+i.closest('.tb').dataset.t], r0 = +i.dataset.r, c0 = +i.dataset.c, data = txt.replace(/\r/g, '').replace(/\n$/, '').split('\n').map(l => l.split('\t'));
    data.forEach((row, dr) => {
      if (r0 + dr >= MAXR) return;
      while (t.rows.length <= r0 + dr) t.rows.push(Array(t.rows[0].length).fill(''));
      row.forEach((v, dc) => {
        if (c0 + dc >= MAXC) return;
        for (const r of t.rows) while (r.length <= c0 + dc) r.push('');
        t.rows[r0 + dr][c0 + dc] = v.trim();
      });
    });
    paint(); change();
  });
  host.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, tbEl = b.closest('.tb'), ti = tbEl ? +tbEl.dataset.t : -1, t = arr[ti];
    if (a === 'new') { arr.push(blank(Math.min(MAXR, +host._r || 3), Math.min(MAXC, +host._c || 3))); }
    else if (a === 'mk') return onMark?.(ti);
    else if (a === 'del') { if (t.rows.flat().some(c => c.trim()) && !confirm(`표 ${ti + 1}을 삭제할까요?`)) return; arr.splice(ti, 1); }
    else if (a === 'r+') { if (t.rows.length < MAXR) t.rows.push(Array(t.rows[0].length).fill('')); }
    else if (a === 'r-') { if (t.rows.length > 1) t.rows.pop(); }
    else if (a === 'c+') { if (t.rows[0].length < MAXC) t.rows.forEach(r => r.push('')); }
    else if (a === 'c-') { if (t.rows[0].length > 1) t.rows.forEach(r => r.pop()); }
    paint(); change();
  });
  paint();
  return { load(a) { arr = (Array.isArray(a) ? a : []).map(t => ({ rows: (t.rows || [[]]).map(r => [...r]) })); paint(); }, get: () => arr };
}
