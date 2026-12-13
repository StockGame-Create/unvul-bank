// HWPX(한글) 문서 생성. 서식은 "수학_문제지_예시파일.hwpx"와 같아요 (hwpx-template.js가 그 파일에서 가져온 뼈대):
//   B4 세로 · 2단 · 여백(좌우 18mm·위 15mm·아래 13mm) · 한양신명조 11.5pt(장평 95%·자간 -5%·줄간격 165%)
//   문제 번호 = 한글의 문단 번호 기능("1." 모양), 출처 = 테두리 없는 표, 조건 박스 = 실선 1칸 표, 선지 = ①②③ / ④⑤ 가지런히
// 여기서는 본문(section0.xml)만 만들어요. JSZip은 HTML에서 불러와요.
import { latexToHnc } from './latex2hnc.js';
import { T } from './hwpx-template.js';
import { fixMath } from './util.js';
import { layoutOf, lastText, stripMarks } from './tables.js';

const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const EQFONT = 'HYhwpEQ'; // 수식 글꼴
const U = 1000;  // 수식 너비를 어림할 때 쓰는 기준 크기
const EU = 1100; // 수식 기준 크기 11pt (예시 파일과 같게)

// ── 수식 상자 크기 추정 (HWPUNIT). Windows 한글은 저장된 상자 크기를 그대로 써서 배치하므로 수식에 맞아야 겹치지 않아요.
const KW = /^(sin|cos|tan|sec|csc|cot|log|ln|exp|lim|max|min|mod|sum|int|prod|oint)$/;
const OPS = new Set(['+', '-', '=', '<', '>', '+-', '-+', '->', '<->', 'times', 'div', 'cdot', 'leq', 'geq', 'neq', 'approx', 'sim', 'in', 'notin', 'cup', 'cap', 'subset', 'supset', 'subseteq', 'supseteq', 'therefore', 'because', 'Rightarrow', 'Leftarrow', 'LRARROW', 'leftarrow', 'parallel', 'BOT', 'angle', 'TRIANGLE', 'FORALL', 'exists', 'choose']);
function toks(s) {
  const out = []; let i = 0;
  while (i < s.length) {
    if (/\s/.test(s[i])) { i++; continue; }
    if (s[i] === '{') { let d = 0, j = i; for (; j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}' && --d === 0) break; } out.push({ g: s.slice(i + 1, j) }); i = j + 1; continue; }
    const m = /^(?:"[^"]*"|[A-Za-z]+|\d+(?:\.\d+)?|<->|->|\+-|-\+|.)/.exec(s.slice(i)); out.push({ t: m[0] }); i += m[0].length;
  }
  return out;
}
const GREEKW = new Set('alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi chi psi omega'.split(' '));
const DECO = new Set(['vec', 'hat', 'bar', 'tilde', 'dot', 'ddot', 'underline', 'overline', 'bold']);
const opw = t => t.g !== undefined ? wid(t.g) : wid(t.t);
function wid(s) {
  const a = toks(s); let w = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i], nx = a[i + 1], t = x.t;
    if (x.g !== undefined) {
      if ((nx?.t === 'over' || nx?.t === 'choose') && a[i + 2]) { w += Math.max(wid(x.g), opw(a[i + 2])) + (nx.t === 'choose' ? .9 : .55) * U; i += 2; } else w += wid(x.g);
      continue;
    }
    if ((a[i + 1]?.t === 'over' || a[i + 1]?.t === 'choose') && a[i + 2]) { w += Math.max(opw(x), opw(a[i + 2])) + .55 * U; i += 2; continue; }
    if (t === '^' || t === '_') { if (nx) { w += .7 * opw(nx); i++; } continue; }
    if (t === 'sum' || t === 'prod' || t === 'lim') { // 위·아래 첨자가 글자 위아래로 쌓여요
      let sw = 0; while (a[i + 1]?.t === '_' || a[i + 1]?.t === '^') { if (a[i + 2]) sw = Math.max(sw, .7 * opw(a[i + 2])); i += 2; }
      w += Math.max(t === 'lim' ? 1.6 * U : 1.1 * U, sw); continue;
    }
    if (t === 'sqrt') { w += .95 * U; continue; }
    if (t === 'cases' || /matrix$/.test(t)) { if (nx?.g !== undefined) { w += .5 * U + Math.max(...nx.g.split('#').map(wid)); i++; } continue; }
    if (t === 'rm' || t === 'it' || t === 'root' || t === 'of' || t === 'LEFT' || t === 'RIGHT' || t === '#' || t === '`' || DECO.has(t)) continue;
    if (t[0] === '"') { for (const c of t.slice(1, -1)) w += c.charCodeAt(0) > 255 ? U : .65 * U; continue; }
    if (t === 'int' || t === 'oint') w += .8 * U;
    else if (OPS.has(t)) w += U;
    else if (KW.test(t)) w += .55 * t.length * U;
    else if (GREEKW.has(t)) w += .7 * U;
    else if (/^(LBRACE|RBRACE|INF|BOX|DOTS)$/.test(t)) w += .8 * U;
    else if (/^[A-Za-z]+$/.test(t)) { for (const c of t) w += (c >= 'A' && c <= 'Z' ? .72 : .52) * U; } // 기울임 글자: 대문자(PQR)는 소문자보다 넓어요
    else if (/^\d/.test(t)) w += .5 * t.length * U;
    else w += .45 * U;
  }
  return w;
}
// 수식 상자 크기: 너비는 글자 수로 어림하고(10pt 기준 → 11pt로 환산), 높이·기준선은 수식 모양(분수·큰 기호·행렬 …)으로 정해요.
export function eqBox(sc) {
  const frac = /\bover\b|\bchoose\b/.test(sc), sq = /\bsqrt\b|\broot\b/.test(sc), big = /\b(sum|int|prod|oint)\b/.test(sc), lim = /\blim\b/.test(sc), cs = /\bcases\b|matrix\b/.test(sc), scr = /[\^_]/.test(sc);
  let h = .99, b = 86;
  if (cs) { h = 2.23; b = 67; } else if (big) { h = 2.7; b = 57; } else if (frac) { h = sq ? 2.63 : 2.32; b = 66; } else if (lim) { h = 2.45; b = 63; } else if (scr) { h = 1.37; b = 75; } else if (sq) { h = 1.13; b = 88; }
  return { w: Math.max(400, Math.round(wid(sc) * EU / U)), h: Math.round(h * EU), b };
}

// ── 서식 (예시 파일과 같게)
const FONT = '한양신명조';                                   // 본문 글꼴 (한글에 설치된 글꼴이어야 해요)
const PW = 72850, PH = 103181, ML = 5102, MT = 4252, MB = 3685; // B4 세로(257×364mm) · 좌우 18mm · 위 15mm · 아래 13mm
const BODY_W = PW - ML * 2, COL_GAP = 2268;                  // 본문 폭, 2단일 때 단 사이 간격(8mm)
let TW = BODY_W;                                             // 현재 단의 폭 (표·그림 크기 계산용)
const CP = +/<hh:paraProperties itemCnt="(\d+)"/.exec(T.HEADER)[1], NP = CP + 1; // 새로 추가할 문단 모양: CP = 가운데 정렬, NP = 문단 번호("1." 모양)
const BF_NONE = 2, BF_LINE = 3;                              // 테두리 없음(뼈대에 있음) / 실선(아래에서 추가)
function header(start = 1) {
  // 문제 번호는 한글의 자동 문단 번호라 늘 1부터 시작해요. 평가원·교육청 문항처럼 원래 번호를 지켜야 하면 시작 번호를 바꿔 줘요(문항이 이어지면 다음 문항은 +1).
  const n = Math.min(9999, Math.max(1, Math.floor(+start) || 1));
  let h = T.HEADER.replaceAll('함초롬바탕', FONT)
    .replace('<hh:numbering id="1" start="0"><hh:paraHead start="1" level="1"', () => `<hh:numbering id="1" start="0"><hh:paraHead start="${n}" level="1"`)
    .replace(/<hh:charPr id="0"[\s\S]*?<\/hh:charPr>/, m => m.replace('height="1000"', 'height="1150"') // 11.5pt · 장평 95% · 자간 -5%
      .replace(/<hh:ratio [^>]*\/>/, '<hh:ratio hangul="95" latin="95" hanja="95" japanese="95" other="95" symbol="95" user="95"/>')
      .replace(/<hh:spacing [^>]*\/>/, '<hh:spacing hangul="-5" latin="-5" hanja="-5" japanese="-5" other="-5" symbol="-5" user="-5"/>'));
  const p0 = /<hh:paraPr id="0"[\s\S]*?<\/hh:paraPr>/.exec(h)[0], p165 = p0.replace(/value="160"/g, 'value="165"'); // 줄간격 165%
  const center = p165.replace('id="0"', `id="${CP}"`).replace('JUSTIFY', 'CENTER');
  const num = p165.replace('id="0"', `id="${NP}"`).replace('<hh:heading type="NONE" idRef="0" level="0"/>', '<hh:heading type="NUMBER" idRef="1" level="0"/>'); // 문단 번호(뼈대의 numbering 1: "^1.")
  return h.replace(p0, () => p165)
    .replace(`<hh:paraProperties itemCnt="${CP}">`, `<hh:paraProperties itemCnt="${CP + 2}">`).replace('</hh:paraProperties>', () => center + num + '</hh:paraProperties>')
    .replace('<hh:borderFills itemCnt="2">', '<hh:borderFills itemCnt="3">').replace('</hh:borderFills>', () => BF3 + '</hh:borderFills>');
}
let oid = 0, pid = 0;
const text = t => t ? `<hp:run charPrIDRef="0"><hp:t>${esc(t)}</hp:t></hp:run>` : '';
const equation = latex => {
  const sc = latexToHnc(latex); if (!sc) return '';
  const q = eqBox(sc);
  return `<hp:run charPrIDRef="0"><hp:equation id="${1000000000 + oid++}" zOrder="0" numberingType="EQUATION" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" version="Equation Version 60" baseLine="${q.b}" textColor="#000000" baseUnit="${EU}" lineMode="CHAR" font="${EQFONT}">`
    + `<hp:sz width="${q.w}" widthRelTo="ABSOLUTE" height="${q.h}" heightRelTo="ABSOLUTE" protect="0"/>`
    + '<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>'
    + `<hp:outMargin left="56" right="56" top="0" bottom="0"/><hp:shapeComment>수식입니다.</hp:shapeComment><hp:script>${esc(sc)}</hp:script></hp:equation></hp:run>`;
};
// 줄 배치 캐시(linesegarray)는 일부러 쓰지 않아요. 낡은 캐시가 있으면 한글이 줄바꿈을 잘못 그려요. (없으면 한글이 열면서 다시 계산)
const para = (inner, head = '', pr = 0, brk = '') => `<hp:p id="${pid++}" paraPrIDRef="${pr}" styleIDRef="0" pageBreak="${brk === 'p' ? 1 : 0}" columnBreak="${brk === 'c' ? 1 : 0}" merged="0">${head}${inner || '<hp:run charPrIDRef="0"><hp:t/></hp:run>'}</hp:p>`;
const L = (x, pr = 0, brk = '') => ({ x, pr, brk }); // brk: 'p' = 이 문단부터 새 쪽, 'c' = 새 단 // 본문 한 문단: 내용 XML + 문단 모양 번호

// 줄바꿈마다 새 문단, $…$ 는 수식 (여러 문단의 XML 배열)
function paragraphs(body) {
  const out = []; let cur = [];
  for (const seg of fixMath(body).split(/(\$[^$]+\$)/)) { // $ 없이 적은 LaTeX도 수식으로 바꿔서 넣어요
    if (seg.length > 2 && seg.startsWith('$') && seg.endsWith('$')) cur.push(equation(seg.slice(1, -1)));
    else seg.split(/\r?\n/).forEach((line, i) => { if (i) { out.push(cur.join('')); cur = []; } cur.push(text(line)); });
  }
  out.push(cur.join('')); return out;
}

const CIRC = ['①', '②', '③', '④', '⑤'];
const POS = '<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>';
const BF3 = '<hh:borderFill id="3" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0"><hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/>'
  + ['left', 'right', 'top', 'bottom'].map(s => `<hh:${s}Border type="SOLID" width="0.3 mm" color="#000000"/>`).join('')
  + '<hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/><hc:fillBrush><hc:winBrush faceColor="none" hatchColor="#999999" alpha="0"/></hc:fillBrush></hh:borderFill>';
const MATHY = /\\(frac|lim|sum|int|begin|binom|sqrt)/;
const plain = s => String(s).replace(/\\[a-zA-Z]+|[${}^_]/g, '');
const lineH = l => MATHY.test(l) ? 2800 : 1800; // 한 줄 높이 어림 (11.5pt · 줄간격 165%)

// 표 한 개: rows[행][칸] = 칸 안 문단 XML. 칸 안은 문단(수식 포함)이라 한글에서 그대로 편집돼요.
function tableRun(rows, widths, heights, bf, { mx = 141, my = 141, om = 0, va = 'TOP' } = {}) {
  const W = widths.reduce((a, b) => a + b, 0), H = heights.reduce((a, b) => a + b, 0);
  const trs = rows.map((r, ri) => `<hp:tr>${r.map((cell, ci) => `<hp:tc name="" header="0" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="${bf}"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="${va}" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${cell}</hp:subList>`
    + `<hp:cellAddr colAddr="${ci}" rowAddr="${ri}"/><hp:cellSpan colSpan="1" rowSpan="1"/><hp:cellSz width="${widths[ci]}" height="${heights[ri]}"/><hp:cellMargin left="${mx}" right="${mx}" top="${my}" bottom="${my}"/></hp:tc>`).join('')}</hp:tr>`).join('');
  return `<hp:run charPrIDRef="0"><hp:tbl id="${1100000000 + oid++}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="${rows.length}" colCnt="${widths.length}" cellSpacing="0" borderFillIDRef="${bf}" noAdjust="0">`
    + `<hp:sz width="${W}" widthRelTo="ABSOLUTE" height="${H}" heightRelTo="ABSOLUTE" protect="0"/>${POS}<hp:outMargin left="0" right="0" top="${om}" bottom="${om}"/><hp:inMargin left="${mx}" right="${mx}" top="${my}" bottom="${my}"/>${trs}</hp:tbl></hp:run>`;
}
// 조건 박스 = 실선 1칸 표
const boxTable = txt => tableRun([[paragraphs(txt).map(r => para(r)).join('')]], [TW], [String(txt).split(/\r?\n/).reduce((s, l) => s + lineH(l), 900)], BF_LINE, { mx: 850, my: 283, om: 283, va: 'CENTER' });
// 출처 = 테두리 없는 1칸 표 (9pt)
const srcTable = s => tableRun([[para(`<hp:run charPrIDRef="2"><hp:t>${esc(s)}</hp:t></hp:run>`)]], [TW], [1500], BF_NONE, { mx: 0, my: 0 });
// 선지: 짧으면 한 줄(①②③④⑤), 중간이면 3칸씩(①②③ / ④⑤), 길면 한 줄에 하나. 칸이 같은 폭이라 세로로 가지런해요.
function choiceParas(p) {
  const c = (p.choices || []).map((v, i) => v ? [i, v] : null).filter(Boolean); if (!c.length) return [];
  const n = Math.max(...c.map(([, v]) => plain(v).length)), cell = ([i, v]) => paragraphs(`${CIRC[i]} ${v}`);
  if (n > 16) return c.flatMap(x => cell(x).map(r => L(r)));
  const cols = n <= 7 ? c.length : 3, rows = [], hs = [];
  for (let k = 0; k < c.length; k += cols) {
    const r = c.slice(k, k + cols);
    rows.push([...r.map(x => cell(x).map(s => para(s)).join('')), ...Array(cols - r.length).fill('')]);
    hs.push(Math.max(...r.map(([, v]) => lineH(v))) + 200);
  }
  return [L(tableRun(rows, Array(cols).fill(Math.floor(TW / cols)), hs, BF_NONE))];
}
// 데이터 표(문항의 tables): 실선 표, 칸 글은 가운데 정렬. 칸 폭은 글 길이로 정하고, 단보다 넓으면 줄여요. (칸 안은 문단·수식이라 한글에서 그대로 편집돼요)
function dataTable(t) {
  const rows = t.rows, nc = rows[0].length;
  let w = Array.from({ length: nc }, (_, c) => Math.max(1800, Math.max(...rows.map(r => plain(r[c] ?? '').length), 1) * 850 + 1200)); const tot = w.reduce((a, b) => a + b, 0);
  if (tot > TW) w = w.map(x => Math.floor(x * TW / tot));
  const hs = rows.map(r => Math.max(...r.map(lineH)) + 500);
  return tableRun(rows.map(r => r.map(c => paragraphs(String(c)).map(x => para(x, '', CP)).join(''))), w, hs, BF_LINE, { mx: 141, my: 141, om: 283, va: 'CENTER' });
}
const pic = ({ id, W, H }) => `<hp:run charPrIDRef="0"><hp:pic id="${1200000000 + oid++}" zOrder="0" numberingType="PICTURE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="${1300000000 + oid}" reverse="0">`
  + `<hp:offset x="0" y="0"/><hp:orgSz width="${W}" height="${H}"/><hp:curSz width="${W}" height="${H}"/><hp:flip horizontal="0" vertical="0"/><hp:rotationInfo angle="0" centerX="${W >> 1}" centerY="${H >> 1}" rotateimage="1"/>`
  + '<hp:renderingInfo><hc:transMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/><hc:scaMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/><hc:rotMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/></hp:renderingInfo>'
  + `<hp:imgRect><hc:pt0 x="0" y="0"/><hc:pt1 x="${W}" y="0"/><hc:pt2 x="${W}" y="${H}"/><hc:pt3 x="0" y="${H}"/></hp:imgRect><hp:imgClip left="0" right="${W}" top="0" bottom="${H}"/><hp:inMargin left="0" right="0" top="0" bottom="0"/><hp:imgDim dimwidth="${W}" dimheight="${H}"/>`
  + `<hc:img binaryItemIDRef="${id}" bright="0" contrast="0" effect="REAL_PIC" alpha="0"/><hp:effects/><hp:sz width="${W}" widthRelTo="ABSOLUTE" height="${H}" heightRelTo="ABSOLUTE" protect="0"/>${POS}<hp:outMargin left="0" right="0" top="283" bottom="283"/></hp:pic></hp:run>`;
// 문항 한 개 → 문단 목록. 번호("1.")는 글자가 아니라 한글의 문단 번호 기능(NP)이 붙여요.
function problemParas(p, pc, src, pts) {
  const out = [];
  if (src && String(p.source ?? '').trim()) out.push(L(srcTable(String(p.source).trim()))); // 문항 위에 출처 표시
  // 본문 글 · 조건 박스 · 그림 · 표를 본문에 적은 자리 표시([박스] [그림] [표1]) 순서대로, 없으면 박스 → 그림 → 표 순서로 놓아요. 번호("1.")는 맨 앞 문단에만 붙어요.
  const parts = layoutOf(p), li = lastText(parts), ps = p.points && pts !== false ? ` [${p.points}점]` : '';
  if (parts[0] && parts[0].k !== 't') out.push(L('', NP));
  parts.forEach((x, i) => {
    if (x.k === 't') paragraphs(x.v + (i === li ? ps : '')).forEach((r, j) => out.push(L(r, i === 0 && j === 0 ? NP : 0)));
    else if (x.k === 'box') out.push(L(boxTable(p.box)));
    else if (x.k === 'img') out.push(pc ? L(pic(pc)) : L(text('[그림 문항 - 그림은 인쇄 미리보기(PDF)에서 확인하세요]')));
    else out.push(L(dataTable(p.tables[x.i]), CP));
  });
  if (li < 0 && ps) paragraphs(ps.trim()).forEach(r => out.push(L(r)));
  return out.concat(choiceParas(p));
}
// 문항 한 개가 차지할 높이를 어림해요 (HWPUNIT). 쪽당 문항 수를 정했을 때 아래 여백을 얼마나 줄지 계산하는 데 써요.
const CHAR_W = 820; // 글자 하나의 평균 너비 (한글·숫자·영문 섞어서)
const textH = (s, w) => String(s).split(/\r?\n/).reduce((h, l) => h + Math.max(1, Math.ceil(plain(l).length * CHAR_W / w)) * lineH(l), 0);
function estH(p, pc, src, pts) {
  let h = src && String(p.source ?? '').trim() ? 1500 : 0;
  h += textH(stripMarks(p.body) + (p.points && pts !== false ? ` [${p.points}점]` : ''), TW);
  for (const t of p.tables || []) h += t.rows.reduce((s, r) => s + Math.max(...r.map(lineH)) + 500, 0) + 566;
  if (pc) h += pc.H + 566; else if (p.image) h += 1800;
  if (p.box && String(p.box).trim()) h += textH(p.box, TW - 1700) + 900 + 566;
  const c = (p.choices || []).filter(Boolean);
  if (c.length) {
    const n = Math.max(...c.map(v => plain(v).length)), lh = Math.max(...c.map(lineH));
    h += n > 16 ? c.length * lh : Math.ceil(c.length / (n <= 7 ? c.length : 3)) * (lh + 200);
  }
  return h;
}
const spacer = gap => L(tableRun([[para('')]], [TW], [gap], BF_NONE, { mx: 0, my: 0 })); // 높이만 있는 빈 칸 (테두리 없음)
export async function buildHwpx(problems, title = '문제지', opts = {}) {
  if (typeof JSZip === 'undefined') throw new Error('압축 라이브러리(JSZip)를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요');
  oid = 0; pid = 0;
  const cols = opts.cols === 2 ? 2 : 1; // 1단 / 2단
  TW = cols === 2 ? Math.floor((BODY_W - COL_GAP) / 2) : BODY_W;
  const colPr = T.COL_PR.replace('colCount="1"', `colCount="${cols}"`).replace('sameGap="0"', `sameGap="${cols === 2 ? COL_GAP : 0}"`);
  const sec = T.SEC_PR.replace(/width="59528" height="84186"/, `width="${PW}" height="${PH}"`) // 쪽 크기·여백: B4 세로
    .replace(/<hp:margin [^>]*\/>/, `<hp:margin header="0" footer="0" gutter="0" left="${ML}" right="${ML}" top="${MT}" bottom="${MB}"/>`);
  const pics = new Map(); // 그림 넣기(선택): 문항 번호 → BinData 정보
  if (opts.pics) for (const [i, p] of problems.entries()) {
    if (!String(p.image || '').startsWith('data:image/jpeg')) continue;
    try { const bm = await createImageBitmap(await (await fetch(p.image)).blob()), W = Math.min(17000, Math.floor(TW * .8)), H = Math.min(22000, Math.round(W * bm.height / bm.width));
      pics.set(i, { id: 'image' + (pics.size + 1), W, H, b64: p.image.split(',')[1] }); } catch {}
  }
  const lines = [], per = [2, 4].includes(opts.per) ? opts.per : 0; // 쪽당 문항 수: 0 = 자동(예전처럼 한 줄 띄움), 2, 4
  const perCol = per ? Math.max(1, per / cols) : 0, colH = PH - MT - MB - 1500; // 한 단에 들어갈 문항 수 · 한 단의 높이
  problems.forEach((p, i) => {
    const ps = problemParas(p, pics.get(i), opts.src, opts.pts);
    if (per && i) ps[0].brk = i % per === 0 ? 'p' : i % perCol === 0 ? 'c' : ''; // 쪽이 바뀌는 문항은 새 쪽, 2단에서 단이 바뀌는 문항은 새 단
    lines.push(...ps);
    if (!per) return lines.push(L(''));
    if ((i + 1) % perCol && i < problems.length - 1) { // 단의 마지막 문항이 아니면 아래에 여백
      const gap = Math.floor(colH / perCol - estH(p, pics.get(i), opts.src, opts.pts) * 1.12 - 1500);
      if (gap >= 2000) lines.push(spacer(gap));
    }
  });
  if (!lines.length) lines.push(L(''));
  const head = `<hp:run charPrIDRef="0">${sec}${colPr}</hp:run>`; // 구역 설정은 첫 문단에 한 번만
  const section = `${X}<hs:sec ${T.NS}>${lines.map((l, i) => para(l.x, i ? '' : head, l.pr, l.brk)).join('')}</hs:sec>`;
  const iso = new Date().toISOString().replace(/\.\d+Z$/, 'Z');

  const zip = new JSZip(), put = (n, d, o = {}) => zip.file(n, d, { createFolders: false, ...o }); // 폴더 항목은 만들지 않아요(한글 원본과 동일)
  put('mimetype', 'application/hwp+zip', { compression: 'STORE' }); // 반드시 첫 파일, 압축 없이
  put('version.xml', T.VERSION);
  put('settings.xml', T.SETTINGS);
  put('Preview/PrvText.txt', '\r\n'); // 비어 있어도 되는 미리보기 파일 (macOS 한글 호환)
  put('META-INF/container.xml', T.CONTAINER);
  put('META-INF/container.rdf', T.RDF);
  put('META-INF/manifest.xml', T.MANIFEST);
  const items = [...pics.values()].map(b => `<opf:item id="${b.id}" href="BinData/${b.id}.jpg" media-type="image/jpg" isEmbeded="1"/>`).join('');
  put('Contents/content.hpf', T.HPF.replaceAll('{{TITLE}}', esc(title)).replaceAll('{{ISO}}', iso).replace('</opf:manifest>', items + '</opf:manifest>'));
  pics.forEach(b => put(`BinData/${b.id}.jpg`, b.b64, { base64: true }));
  put('Contents/header.xml', header(opts.start));
  put('Contents/section0.xml', section);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/hwp+zip', compression: 'DEFLATE' });
}