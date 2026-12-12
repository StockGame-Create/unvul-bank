// HWPX(한글) 문서 → 문항 목록. AI 없이 글·수식·표(조건 박스)·그림을 직접 읽어요. JSZip은 HTML에서 불러와요.
import { hncToLatex } from './hnc2latex.js';
import { isDataGrid, cleanTables } from './tables.js';
const NS = '*';
const NOISE = /^(5\s*지선다형|단\s*답\s*형|수학\s*영역.*|\d+\s*\/\s*\d+|이 문제지에 관한 저작권.*|제\s*\d\s*교시|\*\s*확인\s*사항.*|.*대학수학능력시험.*)$/;

// 한 문단(또는 하위 요소)을 훑어 글·수식·표·그림을 모아요
function walk(node, o) {
  for (const c of node.children) {
    const n = c.localName;
    if (n === 't') o.text += c.textContent;
    else if (n === 'lineBreak') o.text += '\n';
    else if (n === 'equation') { const l = hncToLatex(c.getElementsByTagNameNS(NS, 'script')[0]?.textContent || ''); if (l) o.text += `$${l}$`; }
    else if (n === 'tbl') { const g = gridOf(c); if (isDataGrid(g) && !/[①-⑤]/.test(g.flat().join(''))) { o.tabs.push({ rows: g }); o.text += '\n[표]\n'; } else o.boxes.push(tableText(c)); } // 칸이 가지런한 데이터 표는 표로, 나머지는 조건 박스로
    else if (n === 'pic') { const im = c.getElementsByTagNameNS(NS, 'img')[0]; if (im) o.pics.push(im.getAttribute('binaryItemIDRef')); }
    else if (n !== 'secPr' && n !== 'ctrl') walk(c, o);
  }
}
const readP = p => { const o = { text: '', pics: [], boxes: [], tabs: [] }; walk(p, o); o.text = o.text.replace(/[ \t\u00a0]+/g, ' ').trim(); return o; };
const gridOf = tbl => [...tbl.children].filter(c => c.localName === 'tr').map(tr => [...tr.children].filter(c => c.localName === 'tc').map(tc => [...tc.getElementsByTagNameNS(NS, 'p')].map(p => readP(p).text).filter(Boolean).join(' ')));
const tableText = tbl => [...tbl.getElementsByTagNameNS(NS, 'p')].map(p => readP(p).text).filter(Boolean).join('\n');

async function toJpeg(blob) { // 그림은 긴 변 800px JPEG로 줄여요
  const b = await createImageBitmap(blob), k = Math.min(1, 800 / Math.max(b.width, b.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(b.width * k), height: Math.round(b.height * k) }), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .85);
}

export async function readHwpx(file) {
  if (typeof JSZip === 'undefined') throw new Error('압축 라이브러리(JSZip)를 불러오지 못했어요. 새로고침해 주세요');
  const zip = await JSZip.loadAsync(await file.arrayBuffer()), parse = s => new DOMParser().parseFromString(s, 'application/xml');
  const secs = zip.file(/^Contents\/section\d+\.xml$/).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (!secs.length) throw new Error('HWPX 문서가 아니에요. .hwp 파일은 한글에서 "HWPX로 저장"한 뒤 올려 주세요');
  const href = {}, hpf = zip.file('Contents/content.hpf');
  if (hpf) [...parse(await hpf.async('string')).getElementsByTagNameNS(NS, 'item')].forEach(e => { href[e.getAttribute('id')] = e.getAttribute('href'); });

  const paras = [];
  for (const f of secs) for (const p of [...parse(await f.async('string')).documentElement.children].filter(c => c.localName === 'p')) paras.push(readP(p));

  // 번호("1.", "2." …)로 시작하는 문단마다 새 문항. 번호가 하나도 없으면 빈 줄로 나눠요.
  let probs = [], cur = null, last = 0;
  const add = (p, t) => { if (t) cur.lines.push(t); cur.boxes.push(...p.boxes.filter(Boolean)); cur.tabs.push(...p.tabs); cur.pics.push(...p.pics); };
  for (const p of paras) {
    const t = p.text; if (NOISE.test(t)) continue;
    const m = /^(\d{1,3})\s*[.．](?!\d)\s*/.exec(t);
    if (m && +m[1] > last) { last = +m[1]; cur = { lines: [], boxes: [], tabs: [], pics: [] }; probs.push(cur); add(p, t.slice(m[0].length)); }
    else if (cur) add(p, t);
  }
  if (!probs.length) {
    cur = null;
    for (const p of paras) {
      if (!p.text && !p.pics.length && !p.boxes.length) { cur = null; continue; }
      if (!cur) { cur = { lines: [], boxes: [], tabs: [], pics: [] }; probs.push(cur); } add(p, p.text);
    }
  }
  const out = [];
  for (const x of probs) {
    let image = '';
    if (x.pics[0]) { try { const path = href[x.pics[0]], zf = (path && zip.file(path)) || zip.file(new RegExp('BinData/' + x.pics[0] + '\\.'))[0]; if (zf) image = await toJpeg(await zf.async('blob')); } catch {} }
    const body = x.lines.join('\n').trim();
    if (body || x.boxes.length || x.tabs.length) out.push({ body, box: x.boxes.join('\n'), tables: cleanTables(x.tabs), image });
  }
  return out;
}
