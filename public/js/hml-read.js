// HML(한글 XML 문서, .hml) → 문항 목록. AI 없이 본문·선지·배점·보기 표·그림과 "정답·해설(미주)"까지 직접 읽어요.
// 교육청·평가원 기출처럼 한 파일에 문항이 수십 개 든 문서를 한꺼번에 올릴 때 써요.
import { hncToLatex } from './hnc2latex.js';
import { isDataGrid, cleanTables } from './tables.js';
const SKIP = new Set(['FOOTER', 'HEADER', 'SHAPEOBJECT', 'SHAPECOMMENT', 'ENDNOTE', 'FOOTNOTE', 'EQUATION', 'TABLE', 'PICTURE']);
const HEAD_NOISE = /제\s*\d\s*교시|수학\s*영역|\((?:빠른\s*정답|해설)\)/; // 쪽 머리말·끝 표지 표

const kids = (n, tag) => [...n.children].filter(c => c.nodeName === tag);
const first = (n, tag) => n.getElementsByTagName(tag)[0];

// 한 문단(또는 하위 요소)을 훑어 글·수식·표·그림·미주를 모아요
function walk(node, o) {
  for (const c of node.childNodes) {
    if (c.nodeType === 3) { o.text += c.nodeValue; continue; }
    if (c.nodeType !== 1) continue;
    const n = c.nodeName;
    if (n === 'EQUATION') { const l = hncToLatex(first(c, 'SCRIPT')?.textContent || ''); if (l) o.text += `$${l}$`; }
    else if (n === 'TABLE') o.tables.push(c);
    else if (n === 'PICTURE') { const im = first(c, 'IMAGE'); if (im) o.pics.push(im.getAttribute('BinItem')); }
    else if (n === 'ENDNOTE') o.notes.push(c);
    else if (n === 'LINEBREAK') o.text += '\n';
    else if (n === 'TAB') o.text += ' ';
    else if (!SKIP.has(n)) walk(c, o);
  }
}
const readP = p => { const o = { text: '', pics: [], tables: [], notes: [] }; walk(p, o); o.text = o.text.replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').trim(); return o; };
const paras = list => kids(list, 'P').map(readP);
const listOf = n => kids(n, 'PARALIST')[0] || n;

// 표 → 셀 글 목록. 선지가 표로 되어 있으면(①|…|②|…) 'choices', 아니면 보기·조건 상자로 'box'
// (셀 안의 문단만 읽어요. 수식·그림 개체 속 숨은 캡션 문단은 건너뛰어요)
const cellLines = c => paras(listOf(c)).flatMap(p => p.text.split('\n')).map(s => s.trim()).filter(Boolean);
function readTable(t) {
  const rows = kids(t, 'ROW').map(r => kids(r, 'CELL').map(cellLines).filter(c => c.length)).filter(r => r.length);
  const cells = rows.flat().map(c => c.join(' ')), text = cells.join(' ').trim();
  if (!text || (text.length < 80 && HEAD_NOISE.test(text)) || /\((?:빠른\s*정답|해설)\)/.test(text)) return null;
  if (/①/.test(text) && /⑤/.test(text)) return { kind: 'choices', text, cells: cells.length };
  const raw = kids(t, 'ROW').map(r => kids(r, 'CELL').map(c => cellLines(c).join(' '))).filter(r => r.length);
  if (isDataGrid(raw)) return { kind: 'data', rows: raw, text, cells: cells.length }; // 칸이 가지런한 데이터 표(확률분포표 등)
  // 칸이 하나인 줄은 문단마다 한 줄(ㄱ. ㄴ. ㄷ.이 줄별로 나뉘게), 칸이 여럿인 줄은 공백으로 이어요
  return { kind: 'box', text: rows.flatMap(r => r.length === 1 ? r[0] : [r.map(c => c.join(' ')).join('  ')]).join('\n'), cells: cells.length };
}
const cellText = c => cellLines(c).join(' ');

const POINT = /\[\s*(\d+(?:\.\d+)?)\s*점\s*\]/;
function parseChoices(lines) {
  const parts = lines.join(' ').split(/[①②③④⑤]/).slice(1).map(x => x.replace(/\s+/g, ' ').trim());
  return parts.length >= 2 ? [0, 1, 2, 3, 4].map(i => parts[i] || '') : [];
}
function parseNote(note) { // 미주: "[정답] ③" + "[해설]" + 풀이 줄들
  const ps = paras(listOf(note)).map(p => p.text), lines = ps.filter(Boolean);
  let answer = '', si = lines.findIndex(l => /\[\s*해설\s*\]/.test(l));
  const ai = lines.findIndex(l => /\[\s*정답\s*\]/.test(l));
  if (ai >= 0) answer = lines[ai].replace(/^.*\[\s*정답\s*\]\s*/, '').replace(/\s*\[\s*해설\s*\].*$/, '').trim();
  const solution = si >= 0 ? [lines[si].replace(/^.*\[\s*해설\s*\]\s*/, ''), ...lines.slice(si + 1)].filter(Boolean).join('\n') : '';
  return { answer, solution };
}
async function toJpeg(blob) { // 그림은 긴 변 800px JPEG로 줄여요 (브라우저에서만)
  if (typeof createImageBitmap === 'undefined') return '';
  const b = await createImageBitmap(blob), k = Math.min(1, 800 / Math.max(b.width, b.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(b.width * k), height: Math.round(b.height * k) }), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .85);
}
// 한글이 압축한 그림은 raw deflate 뒤에 8바이트 꼬리표가 붙어 있어요. 브라우저는 여분 바이트를 싫어해서, 실패하면 꼬리표를 떼고 다시 풀어요.
const inflateRaw = async u => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
const inflate = async u => { try { return await inflateRaw(u); } catch { return await inflateRaw(u.slice(0, -8)); } };
const bytes = b64 => Uint8Array.from(atob(b64.replace(/\s+/g, '')), c => c.charCodeAt(0));
async function pic(root, id) {
  const bd = [...root.getElementsByTagName('BINDATA')].find(b => b.getAttribute('Id') === id); if (!bd) return '';
  try {
    let u = bytes(bd.textContent);
    if (bd.getAttribute('Compress') === 'true') u = await inflate(u);
    return await toJpeg(new Blob([u]));
  } catch (e) { console.warn('HML 그림을 읽지 못했어요', id, e); return ''; }
}

// 반환: { title, items: [{ number, body, box, choices, points, image, answer, solution, flags }] }
export async function readHml(file, name = '') {
  const xml = typeof file === 'string' ? file : await file.text();
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length || !doc.getElementsByTagName('HWPML').length) throw new Error('HML 문서가 아니에요. 한글에서 "다른 이름으로 저장 → HML 문서(*.hml)"로 저장한 파일을 올려 주세요');
  const sec = doc.getElementsByTagName('SECTION')[0]; if (!sec) throw new Error('문서에서 본문을 찾지 못했어요');
  let title = '';
  const probs = []; let cur = null;
  for (const p of kids(sec, 'P')) {
    const o = readP(p);
    if (!title) for (const t of o.tables) { const m = kids(t, 'ROW').flatMap(r => kids(r, 'CELL')).map(cellText).find(s => /^\d{4}년/.test(s) && s.length < 60); if (m) { title = m; break; } }
    if (o.notes.length) { cur = { lines: [], tables: [], pics: [], note: parseNote(o.notes[0]) }; probs.push(cur); } // 미주(정답·해설)가 달린 문단 = 한 문항의 시작
    if (!cur) continue;
    if (o.text) cur.lines.push(...o.text.split('\n'));
    for (const t of o.tables) { const r = readTable(t); if (r) { if (r.kind === 'data') cur.lines.push('[표]'); cur.tables.push(r); } }
    cur.pics.push(...o.pics);
  }
  const items = [];
  for (let i = 0; i < probs.length; i++) {
    const x = probs[i], lines = x.lines.map(l => l.trim()).filter(Boolean); let points = null;
    const pi = lines.findIndex(l => POINT.test(l));
    if (pi >= 0) { points = Math.round(+POINT.exec(lines[pi])[1]) || null; lines[pi] = lines[pi].replace(POINT, '').trim(); }
    const from = pi >= 0 ? pi : 0, ci = lines.findIndex((l, k) => k >= from && /^①/.test(l));
    let choices = ci >= 0 ? parseChoices(lines.slice(ci)) : [], bodyLines = (ci >= 0 ? lines.slice(0, ci) : lines).filter(Boolean);
    const ct = x.tables.find(t => t.kind === 'choices'); if (!choices.length && ct) choices = parseChoices([ct.text]);
    const boxes = x.tables.filter(t => t.kind === 'box'), flags = [];
    if (boxes.some(t => t.cells > 12)) flags.push('큰 표');
    if (ct && !choices.some(Boolean)) flags.push('선지가 그림'); // ①~⑤가 그림이라 글로는 못 읽어요
    if (x.pics.length > 1) flags.push('그림 ' + x.pics.length + '장');
    let image = ''; if (x.pics[0]) image = await pic(doc, x.pics[0]);
    if (x.pics[0] && !image) flags.push('그림 못 읽음');
    items.push({ number: i + 1, body: bodyLines.join('\n').trim(), box: boxes.map(t => t.text).join('\n'), tables: cleanTables(x.tables.filter(t => t.kind === 'data').map(t => ({ rows: t.rows }))), choices, points, image, answer: x.note.answer, solution: x.note.solution, flags });
  }
  if (!title) title = String(name || file?.name || '').replace(/\.hml$/i, '').replace(/_+/g, ' ').trim();
  return { title, items: items.filter(x => x.body || x.box) };
}
