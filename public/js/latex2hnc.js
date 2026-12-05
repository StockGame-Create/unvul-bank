// LaTeX → 한컴 수식 스크립트 (기본 변환. 기능은 차차 추가)
const GREEK = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi chi psi omega'.split(' ');
const MAP = { cdot:'cdot', times:'times', div:'div', le:'<=', leq:'<=', ge:'>=', geq:'>=', ne:'!=', neq:'!=',
  infty:'inf', pm:'+-', mp:'-+', to:'->', rightarrow:'->', leftarrow:'<-', Rightarrow:'=>', ldots:'cdots', cdots:'cdots',
  sum:'sum', prod:'prod', int:'int', lim:'lim', sin:'sin', cos:'cos', tan:'tan', sec:'sec', csc:'csc', cot:'cot',
  log:'log', ln:'ln', exp:'exp', max:'max', min:'min', left:'left', right:'right', in:'in', approx:'approx',
  sim:'sim', angle:'angle', triangle:'triangle', parallel:'//', perp:'bot', therefore:'therefore', partial:'partial', prime:"'" };
const close = (s, i) => { let d = 0; for (; i < s.length; i++) { if (s[i] === '{') d++; else if (s[i] === '}' && --d === 0) return i; } return s.length - 1; };
function arg(s, i) {
  while (s[i] === ' ') i++;
  if (s[i] === '{') { const j = close(s, i); return [s.slice(i + 1, j), j + 1]; }
  return [s[i] ?? '', i + 1];
}
function rep(s, re, fn) {
  for (let m; (m = re.exec(s)); ) { const [r, end] = fn(s, m.index + m[0].length); s = s.slice(0, m.index) + r + s.slice(end); }
  return s;
}
export function latexToHnc(src) {
  let s = src.trim();
  s = rep(s, /\\[dt]?frac(?![a-zA-Z])/, (t, i) => { const [a, j] = arg(t, i), [b, k] = arg(t, j); return [`{${latexToHnc(a)}} over {${latexToHnc(b)}}`, k]; });
  s = rep(s, /\\sqrt(?![a-zA-Z])/, (t, i) => {
    let n = null;
    if (t[i] === '[') { const e = t.indexOf(']', i); n = t.slice(i + 1, e); i = e + 1; }
    const [a, k] = arg(t, i);
    return [n ? `root {${latexToHnc(n)}} of {${latexToHnc(a)}}` : `sqrt {${latexToHnc(a)}}`, k];
  });
  s = rep(s, /\\(overline|bar)(?![a-zA-Z])/, (t, i) => { const [a, k] = arg(t, i); return [`overline {${latexToHnc(a)}}`, k]; });
  s = rep(s, /\\vec(?![a-zA-Z])/, (t, i) => { const [a, k] = arg(t, i); return [`vec {${latexToHnc(a)}}`, k]; });
  s = rep(s, /\\(text|mathrm)(?![a-zA-Z])/, (t, i) => { const [a, k] = arg(t, i); return [`"${a}"`, k]; });
  s = s.replace(/\\begin\{cases\}([\s\S]*?)\\end\{cases\}/g, (_, b) => `cases{${b.split('\\\\').map(x => latexToHnc(x.replace(/&/g, ' '))).join(' # ')}}`);
  s = s.replace(/\\([a-zA-Z]+)/g, (_, n) => {
    if (GREEK.includes(n)) return ' ' + n + ' ';
    const l = n.toLowerCase();
    if (GREEK.includes(l)) return ' ' + n.toUpperCase() + ' ';
    return ' ' + (n in MAP ? MAP[n] : n) + ' ';
  });
  s = s.replace(/\\\\/g, ' # ').replace(/\\[,;: ]/g, ' ~ ').replace(/\\([{}])/g, '$1');
  return s.replace(/\s+/g, ' ').trim();
}
