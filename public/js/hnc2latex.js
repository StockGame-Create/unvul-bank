// 한컴 수식 스크립트 → LaTeX (latex2hnc.js의 반대 방향). HWPX 업로드에서 수식을 $…$ 로 되살릴 때 써요.
const GREEK = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi chi psi omega'.split(' ');
const FN = new Set('sin cos tan sec csc cot sinh cosh tanh arcsin arccos arctan log ln exp max min lim mod'.split(' '));
const W = { times: '\\times', div: '\\div', cdot: '\\cdot', leq: '\\le', le: '\\le', geq: '\\ge', ge: '\\ge', neq: '\\ne', ne: '\\ne', infty: '\\infty', inf: '\\infty', INF: '\\infty',
  sum: '\\sum', prod: '\\prod', int: '\\int', oint: '\\oint', Rightarrow: '\\Rightarrow', Leftarrow: '\\Leftarrow', LRARROW: '\\Leftrightarrow', leftarrow: '\\leftarrow', rightarrow: '\\rightarrow',
  approx: '\\approx', sim: '\\sim', in: '\\in', notin: '\\notin', cup: '\\cup', cap: '\\cap', union: '\\cup', inter: '\\cap', subset: '\\subset', supset: '\\supset', subseteq: '\\subseteq', supseteq: '\\supseteq',
  emptyset: '\\emptyset', therefore: '\\therefore', because: '\\because', angle: '\\angle', BOT: '\\perp', parallel: '\\parallel', TRIANGLE: '\\triangle', circ: '\\circ', partial: '\\partial',
  rarrow: '\\to', larrow: '\\leftarrow', langle: '\\langle', rangle: '\\rangle', uparrow: '\\uparrow', downarrow: '\\downarrow', ldots: '\\ldots', cdots: '\\cdots', exists: '\\exists', FORALL: '\\forall', LBRACE: '\\{', RBRACE: '\\}', lfloor: '\\lfloor', rfloor: '\\rfloor', lceil: '\\lceil', rceil: '\\rceil', prime: "'" };
const S = { '->': '\\to', '<->': '\\leftrightarrow', '+-': '\\pm', '-+': '\\mp', '!=': '\\ne', '<=': '\\le', '>=': '\\ge', '#': '\\\\', '~': '\\ ', '`': '\\,', '%': '\\%' };
const ACC = { vec: '\\vec', hat: '\\hat', bar: '\\bar', tilde: '\\tilde', dot: '\\dot', ddot: '\\ddot', overline: '\\overline', underline: '\\underline', bold: '\\mathbf' };
const PILE = new Set(['pile', 'lpile', 'rpile', 'cpile']);
const ENV = { cases: 'cases', pmatrix: 'pmatrix', bmatrix: 'bmatrix', vmatrix: 'vmatrix', matrix: 'matrix' };
const DELIM = { '{': '\\{', '}': '\\}', LBRACE: '\\{', RBRACE: '\\}', '(': '(', ')': ')', '[': '[', ']': ']', '|': '|', '.': '.' };
const tok = s => (String(s).match(/"[^"]*"|[A-Za-z]+|\d+(?:\.\d+)?|<->|->|\+-|-\+|!=|<=|>=|\s+|[\s\S]/g) || []).filter(t => !/^\s+$/.test(t));

const KW = new Set('over choose sqrt root of times div cdot leq geq neq sum prod int lim sin cos tan infty vec hat bar cases pmatrix bmatrix vmatrix matrix'.split(' '));
export function hncToLatex(src) {
  const T = tok(src).map(t => /^[A-Za-z]+$/.test(t) && KW.has(t.toLowerCase()) ? t.toLowerCase() : t); let i = 0;
  const u = a => (a.g ? a.s.slice(1, -1) : a.s);
  function atom() {
    const t = T[i++]; if (t === undefined) return { s: '' };
    if (t === '{') return { s: '{' + seq() + '}', g: 1 };
    if (t === 'sqrt') return { s: `\\sqrt{${u(atom())}}` };
    if (t === 'root') { const n = atom(); if (T[i] === 'of') i++; const a = atom(); return { s: `\\sqrt[${u(n)}]{${u(a)}}` }; }
    if (ACC[t]) return { s: `${ACC[t]}{${u(atom())}}` };
    if (ENV[t] && T[i] === '{') return { s: `\\begin{${ENV[t]}} ${u(atom())} \\end{${ENV[t]}}` };
    if (t === '^' || t === '_') return { s: `${t}{${u(atom())}}` };
    if (t === 'BOX' || t === 'box') { // 빈칸 상자: BOX{~ (가) ~}
      const st = i, a = atom(), sl = T.slice(st, i);
      if (sl.some(x => /[가-힣]/.test(x))) return { s: `\\boxed{\\text{${sl.filter(x => x !== '{' && x !== '}').map(x => x === '~' || x === '`' ? ' ' : x).join('').replace(/\s+/g, ' ').trim()}}}` };
      return { s: `\\boxed{${u(a).replace(/\\[ ,;:!]/g, ' ').trim()}}` };
    }
    if (PILE.has(t) && T[i] === '{') { i++; const inner = seq().replace(/&\s*&/g, '&'); return { s: `\\begin{matrix} ${inner} \\end{matrix}` }; } // 한글 수식의 rpile·lpile·cpile (한 칸에 쌓기, 행렬 모양)
    if (t === 'LEFT' || t === 'RIGHT' || t === 'left' || t === 'right') { const d = T[i++] ?? '.'; return { s: `\\${t.toLowerCase()}${DELIM[d] ?? d}` }; }
    if (t === 'rm' || t === 'it') return { s: '' };
    if (t[0] === '"') return { s: `\\text{${t.slice(1, -1)}}` };
    if (/^[A-Za-z]+$/.test(t)) {
      if (Object.hasOwn(W, t)) return { s: W[t] };
      if (FN.has(t)) return { s: '\\' + t };
      if (GREEK.includes(t)) return { s: '\\' + t };
      const lo = t.toLowerCase(); if (t === t.toUpperCase() && GREEK.includes(lo)) return { s: '\\' + lo[0].toUpperCase() + lo.slice(1) };
      return { s: t };
    }
    return { s: S[t] ?? t };
  }
  function seq() { // '}' 를 만나면 소비하고 끝내요
    const out = [];
    while (i < T.length) {
      if (T[i] === '}') { i++; break; }
      let a = atom();
      while (T[i] === 'over' || T[i] === 'choose') { const op = T[i++], b = atom(); a = { s: op === 'over' ? `\\frac{${u(a)}}{${u(b)}}` : `\\binom{${u(a)}}{${u(b)}}` }; }
      if (a.s) out.push(a.s);
    }
    return out.join(' ');
  }
  const r = []; while (i < T.length) { let a = atom(); while (T[i] === 'over' || T[i] === 'choose') { const op = T[i++], b = atom(); a = { s: op === 'over' ? `\\frac{${u(a)}}{${u(b)}}` : `\\binom{${u(a)}}{${u(b)}}` }; } if (a.s) r.push(a.s); }
  return r.join(' ').replace(/\s+/g, ' ').trim();
}
