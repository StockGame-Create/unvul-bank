// LaTeX → 한컴 수식 스크립트 변환
const GREEK = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi chi psi omega'.split(' ');
const MAP = { cdot:'cdot', times:'times', div:'div', le:'leq', leq:'leq', ge:'geq', geq:'geq', ne:'neq', neq:'neq', lt:'<', gt:'>', infty:'infty',
  pm:'+-', mp:'-+', to:'->', rightarrow:'->', leftarrow:'leftarrow', leftrightarrow:'<->', Rightarrow:'Rightarrow', Leftarrow:'Leftarrow', Leftrightarrow:'LRARROW',
  ldots:'ldots', dots:'cdots', cdots:'cdots', sum:'sum', prod:'prod', int:'int', oint:'oint', lim:'lim',
  sin:'sin', cos:'cos', tan:'tan', sec:'sec', csc:'csc', cot:'cot', sinh:'sinh', cosh:'cosh', tanh:'tanh', arcsin:'arcsin', arccos:'arccos', arctan:'arctan',
  log:'log', ln:'ln', exp:'exp', max:'max', min:'min', mod:'mod', bmod:'mod', left:'LEFT', right:'RIGHT',
  in:'in', notin:'notin', approx:'approx', sim:'sim', angle:'angle', triangle:'TRIANGLE', parallel:'parallel', perp:'BOT', therefore:'therefore', because:'because',
  partial:'partial', prime:"'", cup:'cup', cap:'cap', subset:'subset', supset:'supset', subseteq:'subseteq', supseteq:'supseteq', emptyset:'emptyset', varnothing:'emptyset',
  forall:'FORALL', exists:'exists', circ:'circ', quad:'~~', qquad:'~~~~', displaystyle:'', limits:'', nolimits:'', mid:'~|~', lvert:'|', rvert:'|',
  lfloor:'lfloor', rfloor:'rfloor', lceil:'lceil', rceil:'rceil' };
const ACC = { vec:'vec', overrightarrow:'vec', hat:'hat', widehat:'hat', tilde:'tilde', widetilde:'tilde', overline:'overline', bar:'bar', underline:'underline', dot:'dot', ddot:'ddot', mathbf:'bold', boldsymbol:'bold', bm:'bold', boxed:'BOX' };
const TXT = 'text|textrm|mathrm|mbox|operatorname|mathbb';
const known = n => GREEK.includes(n) || GREEK.includes(n.toLowerCase()) || Object.hasOwn(MAP, n);

const close = (s, i) => { let d = 0; for (; i < s.length; i++) { if (s[i] === '{') d++; else if (s[i] === '}' && --d === 0) return i; } return s.length - 1; };
function arg(s, i) {
  while (s[i] === ' ') i++;
  if (s[i] === '{') { const j = close(s, i); return [s.slice(i + 1, j), j + 1]; }
  return [s[i] ?? '', i + 1];
}
// 치환 결과 앞뒤에 공백을 둬요. 안 그러면 \pm\sqrt{2} 가 'pmsqrt' 처럼 붙어 버려요.
function rep(s, re, fn) {
  for (let m; (m = re.exec(s)); ) { const [r, end] = fn(s, m.index + m[0].length, m); s = s.slice(0, m.index) + ' ' + r + ' ' + s.slice(end); }
  return s;
}
const ENV = /\\begin\{(cases|pmatrix|bmatrix|vmatrix|matrix)\}([\s\S]*?)\\end\{\1\}/;

export function latexToHnc(src) {
  let s = String(src).trim();
  // 첨자는 항상 중괄호로: x^2 → x^{2}, x^\alpha → x^{\alpha}
  s = s.replace(/([\^_])\s*\\([a-zA-Z]+)/g, (m, c, n) => known(n) ? `${c}{\\${n}}` : m).replace(/([\^_])\s*([A-Za-z0-9])/g, '$1{$2}');
  s = rep(s, /\\[dtc]?frac(?![a-zA-Z])/, (t, i) => { const [a, j] = arg(t, i), [b, k] = arg(t, j); return [`{${latexToHnc(a)}} over {${latexToHnc(b)}}`, k]; });
  s = rep(s, /\\[dt]?binom(?![a-zA-Z])/, (t, i) => { const [a, j] = arg(t, i), [b, k] = arg(t, j); return [`{${latexToHnc(a)}} choose {${latexToHnc(b)}}`, k]; });
  s = rep(s, /\\sqrt(?![a-zA-Z])/, (t, i) => {
    let n = null;
    if (t[i] === '[') { const e = t.indexOf(']', i); n = t.slice(i + 1, e); i = e + 1; }
    const [a, k] = arg(t, i);
    return [n ? `root {${latexToHnc(n)}} of {${latexToHnc(a)}}` : `sqrt {${latexToHnc(a)}}`, k];
  });
  s = rep(s, new RegExp(`\\\\(${Object.keys(ACC).join('|')})(?![a-zA-Z])`), (t, i, m) => { const [a, k] = arg(t, i); return [`${ACC[m[1]]} {${latexToHnc(a)}}`, k]; });
  s = rep(s, new RegExp(`\\\\(${TXT})(?![a-zA-Z])`), (t, i) => { const [a, k] = arg(t, i); return [`{rm "${a}" it}`, k]; });
  for (let m; (m = ENV.exec(s)); )
    s = s.slice(0, m.index) + ` ${m[1]} {${m[2].split(/\\\\/).map(x => latexToHnc(x)).join(' # ')}} ` + s.slice(m.index + m[0].length);
  // 문자가 아닌 기호 이스케이프 (\\ \{ \} \, \; \: \!)
  s = s.replace(/\\left\s*\\\{/g, ' LEFT { ').replace(/\\right\s*\\\}/g, ' RIGHT } ')
    .replace(/\\(\\|[{}]|[,;: !])/g, (_, c) => ({ '\\': ' # ', '{': ' LBRACE ', '}': ' RBRACE ', ',': ' ` ', ';': ' ~ ', ':': ' ~ ', ' ': ' ~ ', '!': ' ' })[c]);
  s = s.replace(/\\([a-zA-Z]+)/g, (_, n) => ' ' + (GREEK.includes(n) ? n : GREEK.includes(n.toLowerCase()) ? n.toUpperCase() : Object.hasOwn(MAP, n) ? MAP[n] : n) + ' ');
  return s.replace(/\\%/g, '%').replace(/\s+/g, ' ').trim();
}
