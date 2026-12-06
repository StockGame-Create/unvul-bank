// HWPX(한글) 문서 생성. 뼈대(header.xml, secPr 등)는 실제 한컴오피스 파일 구조를 그대로 쓰고(hwpx-template.js),
// 여기서는 본문(section0.xml)만 만들어요. JSZip은 HTML에서 불러와요.
import { latexToHnc } from './latex2hnc.js';
import { T } from './hwpx-template.js';
import { fixMath } from './util.js';

const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const U = 1000; // 글자 크기 10pt (header.xml의 charPr 0)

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
    else if (/^[A-Z]{3,}$/.test(t)) w += .8 * U;
    else if (/^[A-Za-z]+$/.test(t)) w += .55 * t.length * U;
    else if (/^\d/.test(t)) w += .5 * t.length * U;
    else w += .45 * U;
  }
  return w;
}
export function eqBox(sc) {
  const frac = /\bover\b|\bchoose\b/.test(sc), sq = /\bsqrt\b|\broot\b/.test(sc), big = /\b(sum|int|prod|oint)\b/.test(sc), lim = /\blim\b/.test(sc), cs = /\bcases\b|matrix\b/.test(sc), scr = /[\^_]/.test(sc);
  let h = .99, b = 86;
  if (cs) { h = 2.23; b = 67; } else if (big) { h = 2.7; b = 57; } else if (frac) { h = sq ? 2.63 : 2.32; b = 66; } else if (lim) { h = 2.45; b = 63; } else if (scr) { h = 1.37; b = 75; } else if (sq) { h = 1.13; b = 88; }
  return { w: Math.max(400, Math.round(wid(sc) * 1.1)), h: Math.round(h * U), b };
}

const FONT = '신명 중명조'; // 본문 글꼴 (한글에 설치된 글꼴이어야 해요)
const CP = +/<hh:paraProperties itemCnt="(\d+)"/.exec(T.HEADER)[1]; // 새로 추가할 '가운데 정렬' 문단 모양 번호
function header() { // 글꼴을 바꾸고, 본문 문단 모양을 복사해 가운데 정렬 문단 모양을 하나 더해요
  const h = T.HEADER, p0 = /<hh:paraPr id="0"[\s\S]*?<\/hh:paraPr>/.exec(h)[0];
  return h.replace('<hh:borderFills itemCnt="2">', '<hh:borderFills itemCnt="3">').replace('</hh:borderFills>', BF3 + '</hh:borderFills>')
    .replace(`<hh:paraProperties itemCnt="${CP}">`, `<hh:paraProperties itemCnt="${CP + 1}">`)
    .replace('</hh:paraProperties>', p0.replace('id="0"', `id="${CP}"`).replace('JUSTIFY', 'CENTER') + '</hh:paraProperties>')
    .replaceAll('함초롬바탕', FONT);
}
let oid = 0, pid = 0;
const text = t => t ? `<hp:run charPrIDRef="0"><hp:t>${esc(t)}</hp:t></hp:run>` : '';
const equation = latex => {
  const sc = latexToHnc(latex); if (!sc) return '';
  const q = eqBox(sc);
  return `<hp:run charPrIDRef="0"><hp:equation id="${1000000000 + oid++}" zOrder="0" numberingType="EQUATION" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" version="Equation Version 60" baseLine="${q.b}" textColor="#000000" baseUnit="${U}" lineMode="CHAR" font="HancomEQN">`
    + `<hp:sz width="${q.w}" widthRelTo="ABSOLUTE" height="${q.h}" heightRelTo="ABSOLUTE" protect="0"/>`
    + '<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>'
    + `<hp:outMargin left="56" right="56" top="0" bottom="0"/><hp:shapeComment>수식입니다.</hp:shapeComment><hp:script>${esc(sc)}</hp:script></hp:equation></hp:run>`;
};
// 줄 배치 캐시(linesegarray)는 일부러 쓰지 않아요. 낡은 캐시가 있으면 한글이 줄바꿈을 잘못 그려요. (없으면 한글이 열면서 다시 계산)
const para = (inner, head = '', pr = 0) => `<hp:p id="${pid++}" paraPrIDRef="${pr}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">${head}${inner || '<hp:run charPrIDRef="0"><hp:t/></hp:run>'}</hp:p>`;

// 본문 한 문항 → 문단 여러 개 (줄바꿈마다 새 문단, $…$ 는 수식)
function paragraphs(body, prefix) {
  const out = []; let cur = [text(prefix)];
  for (const seg of fixMath(body).split(/(\$[^$]+\$)/)) { // $ 없이 적은 LaTeX도 수식으로 바꿔서 넣어요
    if (seg.length > 2 && seg.startsWith('$') && seg.endsWith('$')) cur.push(equation(seg.slice(1, -1)));
    else seg.split(/\r?\n/).forEach((line, i) => { if (i) { out.push(cur.join('')); cur = []; } cur.push(text(line)); });
  }
  out.push(cur.join('')); return out;
}

const CIRC = ['①', '②', '③', '④', '⑤'];
const TW = 42520; // 본문 폭 (A4 59528 − 좌우 여백 8504×2)
const POS = '<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>';
const BF3 = '<hh:borderFill id="3" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0"><hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/>'
  + ['left', 'right', 'top', 'bottom'].map(s => `<hh:${s}Border type="SOLID" width="0.3 mm" color="#000000"/>`).join('')
  + '<hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/><hc:fillBrush><hc:winBrush faceColor="none" hatchColor="#999999" alpha="0"/></hc:fillBrush></hh:borderFill>';
const MATHY = /\\(frac|lim|sum|int|begin|binom|sqrt)/;
// 조건 박스: 테두리가 있는 1칸짜리 표. 칸 안은 문단(수식 포함)이라 한글에서 그대로 편집돼요.
function boxTable(txt) {
  const ls = paragraphs(txt, ''), h = String(txt).split(/\r?\n/).reduce((s, l) => s + (MATHY.test(l) ? 2700 : 1700), 900);
  return `<hp:run charPrIDRef="0"><hp:tbl id="${1100000000 + oid++}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="1" colCnt="1" cellSpacing="0" borderFillIDRef="3" noAdjust="0">`
    + `<hp:sz width="${TW}" widthRelTo="ABSOLUTE" height="${h}" heightRelTo="ABSOLUTE" protect="0"/>${POS}<hp:outMargin left="0" right="0" top="283" bottom="283"/><hp:inMargin left="850" right="850" top="283" bottom="283"/>`
    + `<hp:tr><hp:tc name="" header="0" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="3"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">`
    + ls.map(r => para(r)).join('') + `</hp:subList><hp:cellAddr colAddr="0" rowAddr="0"/><hp:cellSpan colSpan="1" rowSpan="1"/><hp:cellSz width="${TW}" height="${h}"/><hp:cellMargin left="850" right="850" top="283" bottom="283"/></hp:tc></hp:tr></hp:tbl></hp:run>`;
}
const pic = ({ id, W, H }) => `<hp:run charPrIDRef="0"><hp:pic id="${1200000000 + oid++}" zOrder="0" numberingType="PICTURE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="${1300000000 + oid}" reverse="0">`
  + `<hp:offset x="0" y="0"/><hp:orgSz width="${W}" height="${H}"/><hp:curSz width="${W}" height="${H}"/><hp:flip horizontal="0" vertical="0"/><hp:rotationInfo angle="0" centerX="${W >> 1}" centerY="${H >> 1}" rotateimage="1"/>`
  + '<hp:renderingInfo><hc:transMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/><hc:scaMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/><hc:rotMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/></hp:renderingInfo>'
  + `<hp:imgRect><hc:pt0 x="0" y="0"/><hc:pt1 x="${W}" y="0"/><hc:pt2 x="${W}" y="${H}"/><hc:pt3 x="0" y="${H}"/></hp:imgRect><hp:imgClip left="0" right="${W}" top="0" bottom="${H}"/><hp:inMargin left="0" right="0" top="0" bottom="0"/><hp:imgDim dimwidth="${W}" dimheight="${H}"/>`
  + `<hc:img binaryItemIDRef="${id}" bright="0" contrast="0" effect="REAL_PIC" alpha="0"/><hp:effects/><hp:sz width="${W}" widthRelTo="ABSOLUTE" height="${H}" heightRelTo="ABSOLUTE" protect="0"/>${POS}<hp:outMargin left="0" right="0" top="283" bottom="283"/></hp:pic></hp:run>`;
function problemParas(p, n, pc) {
  const out = paragraphs(String(p.body ?? '') + (p.points ? ` [${p.points}점]` : ''), `${n}. `);
  if (pc) out.push(pic(pc)); else if (p.image) out.push(text('[그림 문항 - 그림은 인쇄 미리보기(PDF)에서 확인하세요]'));
  if (p.box && String(p.box).trim()) out.push(boxTable(p.box));
  const ch = (p.choices || []).map((c, i) => c ? `${CIRC[i]} ${c}` : '').filter(Boolean);
  if (ch.length) { // 선지가 짧아 한 줄에 들어가면(① ② ③ ④ ⑤) 가운데 정렬, 길면 한 줄에 하나씩 왼쪽 정렬
    const len = c => String(c).replace(/\\[a-zA-Z]+|[${}^_]/g, '').length;
    if (Math.max(...(p.choices || []).filter(Boolean).map(len)) <= 7) out.push(...paragraphs(ch.join('      '), '').map(x => ({ x, pr: CP })));
    else ch.forEach(c => out.push(...paragraphs(c, '')));
  }
  return out;
}
export async function buildHwpx(problems, title = '문제지', opts = {}) {
  if (typeof JSZip === 'undefined') throw new Error('압축 라이브러리(JSZip)를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요');
  oid = 0; pid = 0;
  const pics = new Map(); // 그림 넣기(선택): 문항 번호 → BinData 정보
  if (opts.pics) for (const [i, p] of problems.entries()) {
    if (!String(p.image || '').startsWith('data:image/jpeg')) continue;
    try { const bm = await createImageBitmap(await (await fetch(p.image)).blob()), W = 17000, H = Math.min(22000, Math.round(W * bm.height / bm.width));
      pics.set(i, { id: 'image' + (pics.size + 1), W, H, b64: p.image.split(',')[1] }); } catch {}
  }
  const lines = [];
  problems.forEach((p, i) => { lines.push(...problemParas(p, i + 1, pics.get(i)), ''); });
  if (!lines.length) lines.push('');
  const head = `<hp:run charPrIDRef="0">${T.SEC_PR}${T.COL_PR}</hp:run>`; // 구역 설정은 첫 문단에 한 번만
  const section = `${X}<hs:sec ${T.NS}>${lines.map((l, i) => typeof l === 'object' ? para(l.x, i ? '' : head, l.pr) : para(l, i ? '' : head)).join('')}</hs:sec>`;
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
  put('Contents/header.xml', header());
  put('Contents/section0.xml', section);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/hwp+zip', compression: 'DEFLATE' });
}
  put('Contents/section0.xml', section);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/hwp+zip', compression: 'DEFLATE' });
}
