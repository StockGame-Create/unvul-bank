// 공용: 교육과정(2028 수능 기준), 입력 검증, 화면 도우미
import { ic, icons } from './icons.js';

export const DIFFS = ['하', '중', '상', '최상'];

// 비고 = 2028학년도 수능 기준 과목. 공통수학은 고1, 대수·미적분Ⅰ·확률과 통계는 고2·3.
export const DEFAULT_CUR = [
  { subject: '공통수학1', grade: '고1', units: [
    ['다항식', ['다항식의 연산', '항등식과 나머지 정리', '인수분해']],
    ['방정식과 부등식', ['복소수와 이차방정식', '이차방정식과 이차함수', '여러 가지 방정식과 부등식']],
    ['경우의 수', ['합의 법칙과 곱의 법칙', '순열과 조합']],
    ['행렬', ['행렬과 그 연산']]] },
  { subject: '공통수학2', grade: '고1', units: [
    ['도형의 방정식', ['평면좌표', '직선의 방정식', '원의 방정식', '도형의 이동']],
    ['집합과 명제', ['집합', '명제']],
    ['함수와 그래프', ['함수', '유리함수와 무리함수']]] },
  { subject: '대수', grade: '고2·3', units: [
    ['지수함수와 로그함수', ['지수와 로그', '지수함수와 로그함수']],
    ['삼각함수', ['삼각함수', '사인법칙과 코사인법칙']],
    ['수열', ['등차수열과 등비수열', '수열의 합', '수학적 귀납법']]] },
  { subject: '미적분Ⅰ', grade: '고2·3', units: [
    ['함수의 극한과 연속', ['함수의 극한', '함수의 연속']],
    ['미분', ['미분계수', '도함수', '도함수의 활용']],
    ['적분', ['부정적분', '정적분', '정적분의 활용']]] },
  { subject: '확률과 통계', grade: '고2·3', units: [
    ['경우의 수', ['순열과 조합', '이항정리']],
    ['확률', ['확률의 개념과 활용', '조건부확률']],
    ['통계', ['확률분포', '통계적 추정']]] },
  { subject: '미적분Ⅱ', grade: '고3', units: [
    ['수열의 극한', ['수열의 극한', '급수']],
    ['미분법', ['여러 가지 함수의 미분', '여러 가지 미분법', '도함수의 활용']],
    ['적분법', ['여러 가지 적분법', '정적분의 활용']]] },
  { subject: '기하', grade: '고3', units: [
    ['이차곡선', ['이차곡선', '이차곡선의 접선']],
    ['공간도형과 공간좌표', ['공간도형', '공간좌표']],
    ['벡터', ['벡터의 연산', '벡터의 성분과 내적', '도형의 방정식']]] },
  { subject: '기타', grade: '', units: [] },
];
// 선생님이 직접 고친 교육과정은 setCurriculum()으로 바꿔 끼워요. 아래 값들은 "라이브 바인딩"이라 import한 쪽에서도 바뀐 값이 보여요.
export let CUR = DEFAULT_CUR, SUBJECTS, ALL_UNITS, UNIT_LABELS; // UNIT_LABELS: AI에게 넘기는 "과목 · 단원" 목록 (마지막은 어디에도 안 맞을 때)
const curListeners = [];
const derive = () => {
  SUBJECTS = CUR.map(c => c.subject);
  ALL_UNITS = [...new Set(CUR.flatMap(c => c.units.map(u => u[0])))];
  UNIT_LABELS = [...CUR.flatMap(c => c.units.map(u => `${c.subject} · ${u[0]}`)), '기타'];
};
derive();
// 저장된 교육과정을 검사·정리해요: 빈 이름·중복 이름은 버리고, ' · ' 는 라벨 구분자라 '·' 로 바꿔요.
export const cleanCur = c => {
  if (!Array.isArray(c) || !c.length) return null;
  const nm = x => String(x ?? '').replace(/\s·\s/g, '·').trim(), seen = new Set(), out = [];
  for (const s of c) {
    const subject = nm(s?.subject); if (!subject || seen.has(subject)) continue; seen.add(subject);
    const us = new Set(), units = [];
    for (const u of Array.isArray(s.units) ? s.units : []) {
      const n = nm(u?.[0]); if (!n || us.has(n)) continue; us.add(n);
      units.push([n, [...new Set((Array.isArray(u[1]) ? u[1] : []).map(nm).filter(Boolean))]]);
    }
    out.push({ subject, grade: nm(s.grade), units });
  }
  return out.length ? out : null;
};
export function setCurriculum(c) { CUR = cleanCur(c) || DEFAULT_CUR; derive(); curListeners.forEach(f => f()); } // null이면 기본값으로 되돌려요
export const onCurriculum = f => curListeners.push(f);
export const gradeOf = s => CUR.find(c => c.subject === s)?.grade || '';
export const unitsOf = s => (CUR.find(c => c.subject === s)?.units || []).map(u => u[0]);
export const topicsOf = (s, u) => CUR.find(c => c.subject === s)?.units.find(x => x[0] === u)?.[1] || [];
export const parseLabel = l => {
  const [s, u] = String(l || '').split(' · ');
  return u && SUBJECTS.includes(s) && unitsOf(s).includes(u) ? { subject: s, unit: u } : null;
};
// 예전(과목 구분 없던) 문항의 단원을 새 체계로 옮길 때 쓰는 표
export const LEGACY = {
  '지수함수와 로그함수': ['대수', '지수함수와 로그함수'], '삼각함수': ['대수', '삼각함수'], '수열': ['대수', '수열'],
  '함수의 극한과 연속': ['미적분Ⅰ', '함수의 극한과 연속'], '미분': ['미적분Ⅰ', '미분'], '적분': ['미적분Ⅰ', '적분'],
};

// 필수 항목: 비고(과목)·단원·난이도·출제연도·본문 (정답·풀이는 선택)
export function missing(p) {
  const m = [], add = (key, label) => m.push({ key, label });
  if (!SUBJECTS.includes(p.subject)) add('subject', '비고(과목)');
  if (unitsOf(p.subject).length && !unitsOf(p.subject).includes(p.unit)) add('unit', '단원'); // 단원이 없는 과목(미적분Ⅱ·기하·기타)은 건너뜀
  if (!DIFFS.includes(p.difficulty)) add('difficulty', '난이도');
  if (!Number.isInteger(p.year) || p.year < 1990 || p.year > 2100) add('year', '출제연도');
  if (!String(p.body || '').trim()) add('body', '본문');
  return m;
}

export const $ = s => document.querySelector(s);
export const $$ = s => [...document.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function fillSel(el, arr, ph, val = '') {
  el.innerHTML = (ph != null ? `<option value="">${esc(ph)}</option>` : '') + arr.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
  el.value = arr.map(String).includes(String(val)) ? String(val) : (ph != null ? '' : String(arr[0] ?? ''));
}
const render = x => { try { return globalThis.katex ? katex.renderToString(x, { throwOnError: false, strict: 'ignore' }) : esc(x); } catch { return esc(x); } };

// 수식 정리: \( \)·\[ \]·$$ 는 $ 하나로 통일하고, $ 없이 그냥 적은 LaTeX(\frac, x^2, a_n …)는 $ 로 감싸 줘요.
// 이미 $ 로 감싼 부분은 건드리지 않아요. 한글이나 줄바꿈을 만나면 수식이 끝난 것으로 봐요.
const ENV = /\\begin\{([a-zA-Z]+\*?)\}[\s\S]*?\\end\{\1\}/g; // cases, pmatrix 등은 여러 줄이어도 한 덩어리
const RUN = /[ -#%-~]+/g;                                     // 한글·줄바꿈·$ 를 뺀 ASCII 덩어리
const TRIG = /\\[a-zA-Z]+|[\^_]\s*[{A-Za-z0-9\\]/;             // LaTeX 명령이나 첨자가 있으면 수식으로 봄
const wrapRuns = s => s.replace(RUN, r => {
  if (!TRIG.test(r)) return r;
  let [, a, b, c] = /^(\s*)([\s\S]*?)([\s.,;:?!]*)$/.exec(r); // 앞뒤 공백·문장부호는 수식 밖에 둠
  if (b.endsWith('\\') && c) { b += c[0]; c = c.slice(1); } // 수식 끝의 \, \; \: 는 한 덩어리 (쉼표만 떼어 내면 \ 만 남아 오류가 나요)
  return b ? `${a}$${b}$${c}` : r;
});
const wrapPlain = s => {
  let out = '', last = 0;
  for (const m of s.matchAll(ENV)) { out += wrapRuns(s.slice(last, m.index)) + `$${m[0]}$`; last = m.index + m[0].length; }
  return out + wrapRuns(s.slice(last));
};
const fixMathRaw = t => String(t ?? '').replace(/\\\(|\\\)|\\\[|\\\]/g, '$').replace(/\$\$([^$]+)\$\$/g, '$$$1$$')
  .split(/(\$[^$]+\$)/).map(s => s.length > 2 && s.startsWith('$') && s.endsWith('$') ? s : wrapPlain(s)).join('');

// ── 수식 자동 고침: ₩(원화 기호)가 백슬래시 자리에 들어간 것, 한글 수식의 BOX 빈칸(BOX{~(가)~}, box (가))을 \boxed 로
const WON = /[₩￦](?!\s*\d)/g; // "₩ 10,000" 같은 돈 표시(뒤에 숫자)는 건드리지 않아요
const boxed = x => { const t = String(x).replace(/\\[ ,;:!]|[~`]/g, ' ').replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim(); return /[가-힣]/.test(t) ? `\\boxed{\\text{${t}}}` : `\\boxed{${t}}`; };
const fixBoxes = m => m.replace(/(?<![\\A-Za-z])(?:BOX|box)\s*\{([^{}]*)\}/g, (_, x) => boxed(x)).replace(/(?<![\\A-Za-z])(?:BOX|box)\s*\(\s*([가-힣A-Za-z0-9])\s*\)/g, (_, x) => `\\boxed{\\text{(${x})}}`);
// 한글 수식에서 넘어온 OVER·SQRT를 LaTeX로 (대소문자 모두). 분수는 바로 앞·뒤 한 덩어리를 분자·분모로 봐요.
const un = s => (s[0] === '{' && s.endsWith('}') ? s.slice(1, -1) : s);
const OP = String.raw`(\{[^{}]*\}|\\[A-Za-z]+(?:\{[^{}]*\})*|[A-Za-z0-9.]+)`;
const HOVER = new RegExp(`${OP}\\s*(?<![\\\\A-Za-z])(?:OVER|over)(?![A-Za-z])\\s*${OP}`);
const fixHnc = m => {
  m = m.replace(/(?<![\\A-Za-z])(?:SQRT|sqrt)(?=\s*\{)/g, '\\sqrt');
  for (let prev; prev !== m; ) { prev = m; m = m.replace(HOVER, (_, a, b) => `\\frac{${un(a)}}{${un(b)}}`); }
  return m;
};
// 수식 안의 한글은 \text{} 로 감싸요 (이미 \text{…} 안에 있는 건 그대로)
const KO = /[가-힣ㄱ-ㅎㅏ-ㅣ]+(?:[ ]+[가-힣ㄱ-ㅎㅏ-ㅣ]+)*/g;
const TXTCMD = /(\\(?:text|textrm|mathrm|mbox|operatorname)\s*\{[^{}]*\})/;
const hangulText = m => m.split(TXTCMD).map((s, i) => i % 2 ? s : s.replace(KO, k => `\\text{${k}}`)).join('');
// \log \, _{2} \, 9 처럼 간격 명령(\, \; \: \! \ ) 바로 뒤에 첨자(_ ^ ')가 오면 KaTeX가 'Got group of unknown type' 오류를 내요 → 그 간격만 지워요
const fixSpace = m => m.replace(/(?<!\\)(?:\\[,;:! ]\s*)+(?=[_^'])/g, '');
// 미분 기호: f^{\prime}, f^\prime, f′, f^{'} → f' (f^{\prime}^{2} 같은 'Double superscript' 오류도 같이 사라져요)
const fixPrime = m => m.replace(/\^\s*(?:\{\s*((?:\\prime\s*|'\s*)+)\}|\\prime(?![A-Za-z]))/g, (s, g) => "'".repeat((((g || s).match(/\\prime|'/g)) || []).length || 1))
  .replace(/′/g, "'").replace(/″/g, "''").replace(/\\prime(?![A-Za-z])/g, "'");
// 한글 수식 root 3 of 32, \sqrt{3}of32 → \sqrt[3]{32}
const OF = String.raw`\s*of\s*(\{[^{}]*\}|[A-Za-z0-9.]+)`;
const fixRoot = m => m.replace(new RegExp(String.raw`\\sqrt\s*\{([^{}]*)\}` + OF, 'g'), (_, n, a) => `\\sqrt[${n}]{${un(a)}}`)
  .replace(new RegExp(String.raw`(?<![\\A-Za-z])(?:root|ROOT)\s*(\{[^{}]*\}|[A-Za-z0-9.]+)` + OF, 'g'), (_, n, a) => `\\sqrt[${un(n)}]{${un(a)}}`);
// left(가right) · LEFT(x RIGHT) 처럼 백슬래시 없이 남은 괄호: \text{} 안이면 (…) 로, 밖이면 \left( … \right) 로
const LR = /(?<![\\A-Za-z])(?:left|LEFT)\s*([(\[|])\s*([^()\[\]|]*?)\s*(?<!\\)(?:right|RIGHT)\s*([)\]|])/g;
const fixLR = m => m.split(TXTCMD).map((s, i) => i % 2 ? s.replace(LR, (_, a, b, c) => a + b + c) : s.replace(LR, (_, a, b, c) => `\\left${a} ${b} \\right${c}`)).join('');
// 한글 수식 기호 단어(대소문자 모두) → LaTeX: x LEQ 0 → x \le 0
const SYM = { leq: '\\le', geq: '\\ge', neq: '\\ne', times: '\\times', div: '\\div', cdot: '\\cdot', infty: '\\infty', INF: '\\infty' };
const fixSym = m => m.replace(/(?<!\\)(LEQ|GEQ|NEQ)/g, (_, w) => ` ${SYM[w.toLowerCase()]} `).replace(/(?<![\\A-Za-z])(LEQ|GEQ|NEQ|TIMES|DIV|CDOT|INFTY|leq|geq|neq|times|div|cdot|infty|INF)(?![A-Za-z])/g, (_, w) => SYM[w] || SYM[w.toLowerCase()]);
// ── 그 밖에 자주 생기는 것들 (\text{} 안은 건드리지 않아요)
const outText = f => m => m.split(TXTCMD).map((s, i) => i % 2 ? s : f(s)).join('');
// 백슬래시 없이 남은 함수·그리스 문자·기호 단어: sin x, lim, pi, rarrow, therefore … → \sin x, \lim, \pi, \to, \therefore
const FN = 'sin cos tan sec csc cot sinh cosh tanh arcsin arccos arctan log ln lim exp max min'.split(' ');
const GK = 'alpha beta gamma delta epsilon theta lambda pi sigma omega phi'.split(' ');
const WORD = { rarrow: '\\to', larrow: '\\leftarrow', LRARROW: '\\Leftrightarrow', Rightarrow: '\\Rightarrow', Leftarrow: '\\Leftarrow', therefore: '\\therefore', because: '\\because',
  TRIANGLE: '\\triangle', BOT: '\\perp', parallel: '\\parallel', approx: '\\approx', emptyset: '\\emptyset', partial: '\\partial', FORALL: '\\forall', ldots: '\\ldots', cdots: '\\cdots',
  LBRACE: '\\{', RBRACE: '\\}', angle: '\\angle', cup: '\\cup', cap: '\\cap', subset: '\\subset', supset: '\\supset' };
const BARE = new RegExp(String.raw`(?<![\\A-Za-z])(${[...FN, ...GK, ...Object.keys(WORD)].join('|')})(?![A-Za-z])`, 'g');
const fixWords = outText(s => s.replace(BARE, (_, w) => WORD[w] || '\\' + w)
  .replace(/"([^"]*)"/g, (_, x) => `\\text{${x}}`)                                   // "abc" → \text{abc}
  .replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)));          // 전각 ＝（）， → = ( ) ,
// 구조 오류: 짝이 안 맞는 { } · \left \right · \begin \end, 수식 밖의 #(한글 수식의 줄 구분), 끝에 매달린 _ ^, \mbox · \cr
const fixStruct = m => {
  m = m.replace(/\\mbox(?![A-Za-z])/g, '\\text').replace(/\\cr(?![A-Za-z])/g, '\\\\').replace(/\\left\s*\{/g, '\\left\\{').replace(/\\right\s*\}/g, '\\right\\}')
    .replace(/(?<!\\)#/g, /\\begin\{/.test(m) ? ' \\\\ ' : '\\#').replace(/[_^]\s*$/, '');
  let d = 0, out = '';
  for (let i = 0; i < m.length; i++) { const c = m[i]; if (c === '\\') { out += c + (m[i + 1] ?? ''); i++; continue; } if (c === '}' && !d) continue; if (c === '{') d++; else if (c === '}') d--; out += c; }
  m = out + '}'.repeat(d);
  const n = r => (m.match(r) || []).length, dl = n(/\\left(?![A-Za-z])/g) - n(/\\right(?![A-Za-z])/g);
  if (dl > 0) m += ' \\right.'.repeat(dl); else if (dl < 0) m = '\\left. '.repeat(-dl) + m;
  const env = {}; for (const [, k, nm] of m.matchAll(/\\(begin|end)\{([A-Za-z]+\*?)\}/g)) env[nm] = (env[nm] || 0) + (k === 'begin' ? 1 : -1);
  for (const [nm, c] of Object.entries(env)) if (c > 0) m += ` \\end{${nm}}`.repeat(c);
  return m;
};
const fixSeg = m => fixStruct(hangulText(fixSpace(fixLR(fixRoot(fixWords(fixSym(fixPrime(fixHnc(fixBoxes(m))))))))));
export const repairMath = t => String(t ?? '').replace(WON, '\\').replace(/[⦁∙]/g, '·')
  .split(/(\$[^$]+\$)/).map(s => s.length > 2 && s[0] === '$' && s.endsWith('$') ? '$' + fixSeg(s.slice(1, -1)) + '$' : s).join('');
export const fixMath = t => repairMath(fixMathRaw(String(t ?? '').replace(WON, '\\')));
export const repairFields = p => ({ ...p, body: repairMath(p.body), box: repairMath(p.box), answer: repairMath(p.answer), solution: repairMath(p.solution), choices: (p.choices || []).map(repairMath) });

// ── 오류 코드 (자동 고침을 거친 뒤에도 남는 것만 세요)
//   001 = LaTeX 수식 오류: KaTeX가 못 읽어서 빨간 글자로 나와요
//   002 = 수식 표기 잔재: 오류 없이 그려지지만 left(가right)·of·OVER 같은 한글 수식 문법이 글자로 남아 모양이 틀려요
export const ERR_NAMES = { '001': 'LaTeX 수식 오류', '002': '수식 표기 잔재' };
const LEFTOVER = /(?<![\\A-Za-z])(?:LEFT|RIGHT|left|right|rpile|lpile|cpile|rarrow|larrow|over|OVER|CHOOSE|choose|SQRT|sqrt|of|OF|ROOT|root|BOX|box|LEQ|GEQ|NEQ|TIMES|DIV|CDOT|leq|geq|neq|times|div|cdot)(?![A-Za-z])/;
const TEXTLEFT = /(?<![A-Za-z])(?:LEFT|RIGHT|left|right|over|OVER|SQRT|sqrt|rarrow|larrow)(?![A-Za-z])/;
export function latexIssues(raw) { // → [{ seg, msg, code }]
  const out = []; if (!globalThis.katex) return out;
  for (const s of fixMath(raw).split(/(\$[^$]+\$)/)) {
    if (!(s.length > 2 && s[0] === '$' && s.endsWith('$'))) continue;
    const m = s.slice(1, -1), texts = [...m.matchAll(/\\text\{([^{}]*)\}/g)].map(x => x[1]).join(' ');
    try { katex.renderToString(m, { throwOnError: true, strict: 'ignore' }); }
    catch (e) { out.push({ seg: m.slice(0, 60), code: '001', msg: String(e.message || e).replace(/^KaTeX parse error:\s*/, '').slice(0, 90) }); continue; }
    if (LEFTOVER.test(m.replace(/\\text\{[^{}]*\}/g, '')) || TEXTLEFT.test(texts)) out.push({ seg: m.slice(0, 60), code: '002', msg: '한글 수식 문법이 글자로 남아 있어요' });
  }
  return out;
}
const errMemo = new Map();
export function latexErrors(p) { // ['001', '002'] 중 해당하는 것 | [] | null(수식 라이브러리를 아직 못 불러옴)
  if (!globalThis.katex) return null;
  const texts = [p.body, p.box, p.answer, p.solution, ...(p.choices || [])], key = texts.join('\u0001');
  if (!errMemo.has(key)) { if (errMemo.size > 3000) errMemo.clear(); errMemo.set(key, [...new Set(texts.flatMap(x => latexIssues(x).map(i => i.code)))].sort()); }
  return errMemo.get(key);
}
// 조건 박스를 항목별로 줄 나누기: "ㄱ. … ㄴ. … ㄷ. …" · "(가) … (나) …" 가 한 줄에 이어 붙어 있으면 줄을 바꿔요
export const itemize = t => String(t ?? '').split(/\r?\n/).map(l => {
  if (/(^|\s)ㄱ\.\s/.test(l)) l = l.replace(/\s+(?=[ㄴㄷㄹㅁㅂ]\.\s)/g, '\n');
  if (/^\s*\(가\)\s/.test(l)) l = l.replace(/\s+(?=\((?:나|다|라|마)\)\s)/g, '\n');
  return l;
}).join('\n');

export const math = t => fixMath(t).split(/(\$[^$]+\$)/).map(s =>
  s.length > 2 && s.startsWith('$') && s.endsWith('$') ? render(s.slice(1, -1)) : esc(s).replace(/\n/g, '<br>')).join('');

export async function api(path, opt = {}) {
  const body = opt.body && typeof opt.body !== 'string' ? JSON.stringify(opt.body) : opt.body;
  const r = await fetch(path, { ...opt, body, headers: { 'Content-Type': 'application/json', ...opt.headers } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error || '오류 ' + r.status); e.status = r.status; throw e; }
  return d;
}
export function dl(blob, name) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000); // 바로 해제하면 브라우저에 따라 다운로드가 실패해요
}
export const today = () => new Date().toISOString().slice(0, 10);

export function toast(msg, kind = 'ok') {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('popover', 'manual'); box.setAttribute('role', 'status'); document.body.append(box); }
  try { box.hidePopover(); box.showPopover(); } catch {} // 열려 있는 대화상자 위에도 보이게
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.innerHTML = ic(kind === 'err' ? 'triangle-alert' : kind === 'info' ? 'info' : 'circle-check') + `<span>${esc(msg)}</span>`;
  box.append(t); icons();
  setTimeout(() => t.classList.add('out'), 3200);
  setTimeout(() => t.remove(), 3700);
}