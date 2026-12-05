export const UNITS = ['지수함수와 로그함수', '삼각함수', '수열', '함수의 극한과 연속', '미분', '적분', '확률과 통계', '기하', '기타'];
export const DIFFS = ['하', '중', '상', '최상'];
export const $ = s => document.querySelector(s);
export const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const opts = (arr, first) => (first ? `<option value="">${first}</option>` : '') + arr.map(v => `<option>${v}</option>`).join('');
export const math = t => t.split(/(\$[^$]+\$)/).map(s =>
  s.length > 2 && s.startsWith('$') && s.endsWith('$')
    ? katex.renderToString(s.slice(1, -1), { throwOnError: false })
    : esc(s).replace(/\n/g, '<br>')).join('');
