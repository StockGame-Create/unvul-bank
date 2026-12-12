// 문항 속 "표"(확률분포표, 표준정규분포표 같은 데이터 표) 공용 도우미. 다른 파일을 불러오지 않아서 브라우저와 import-inbox(Node) 모두에서 써요.
// 데이터 모양:  p.tables = [{ rows: [[칸, 칸, …], …] }, …]   칸 안에는 글과 $…$ 수식을 쓸 수 있어요.
//
// 자리 표시: 본문(body)에 아래처럼 한 줄만 따로 쓰면 그 자리에 나와요. 안 쓰면 본문 → 조건 박스 → 그림 → 표 순서예요.
//   [박스]  조건 박스      [그림]  그림      [표1] [표2]  첫째·둘째 표 ([표]만 쓰면 아직 안 놓인 첫 표)
export const MAXT = 8, MAXR = 30, MAXC = 12, MAXCELL = 300;
export const MARK = /^[ \t]*\[\s*(박스|그림|표)\s*(\d+)?\s*\][ \t]*$/;
export const MARKS = /^[ \t]*\[\s*(?:박스|그림|표)\s*\d*\s*\][ \t]*\n?/gm;

// 저장 전 정리: 모든 행의 칸 수를 맞추고, 크기를 제한하고, 빈 표는 버려요.
export function cleanTables(a) {
  if (!Array.isArray(a)) return [];
  const out = [];
  for (const t of a.slice(0, MAXT)) {
    const rows = (Array.isArray(t?.rows) ? t.rows : []).slice(0, MAXR).map(r => (Array.isArray(r) ? r : []).slice(0, MAXC).map(c => String(c ?? '').slice(0, MAXCELL)));
    const w = Math.max(0, ...rows.map(r => r.length));
    if (!w || !rows.some(r => r.some(c => c.trim()))) continue;
    out.push({ rows: rows.map(r => [...r, ...Array(w - r.length).fill('')]) });
  }
  return out;
}
export const copyTables = a => (Array.isArray(a) ? a : []).map(t => ({ rows: (t.rows || []).map(r => [...r]) }));
export const stripMarks = s => String(s ?? '').replace(MARKS, '');

// 문항을 "본문 글 / 박스 / 그림 / 표" 조각의 순서로 펼쳐요. 화면·시험지·한글(HWPX)이 모두 이 순서를 써요.
// → [{ k: 't', v: '글' } | { k: 'box' } | { k: 'img' } | { k: 'tb', i: 표 번호(0부터) }]
export function layoutOf(p) {
  const tables = Array.isArray(p.tables) ? p.tables : [], hasBox = !!String(p.box ?? '').trim(), hasImg = !!p.image;
  const parts = [], used = new Set(); let buf = [];
  const flush = () => { const v = buf.join('\n').trim(); if (v) parts.push({ k: 't', v }); buf = []; };
  for (const line of String(p.body ?? '').split(/\r?\n/)) {
    const m = MARK.exec(line);
    if (!m) { buf.push(line); continue; }
    if (m[1] === '박스') { if (hasBox && !used.has('box')) { flush(); parts.push({ k: 'box' }); used.add('box'); } }
    else if (m[1] === '그림') { if (hasImg && !used.has('img')) { flush(); parts.push({ k: 'img' }); used.add('img'); } }
    else {
      const i = m[2] ? +m[2] - 1 : tables.findIndex((_, j) => !used.has('t' + j));
      if (i >= 0 && tables[i] && !used.has('t' + i)) { flush(); parts.push({ k: 'tb', i }); used.add('t' + i); }
    }
  }
  flush();
  if (hasBox && !used.has('box')) parts.push({ k: 'box' });
  if (hasImg && !used.has('img')) parts.push({ k: 'img' });
  tables.forEach((_, i) => { if (!used.has('t' + i)) parts.push({ k: 'tb', i }); });
  return parts;
}
export const lastText = parts => { for (let i = parts.length - 1; i >= 0; i--) if (parts[i].k === 't') return i; return -1; };

// 표 → HTML. cell(글) 은 수식을 그려 주는 함수(보통 math)
export const tableHTML = (t, cell, cls = 'ctb') => `<table class="${cls}"><tbody>${t.rows.map(r => `<tr>${r.map(c => `<td>${cell(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

// ── 한글 문서(HWPX·HML)에서 읽은 표가 "데이터 표"인지: 칸이 가지런하고(직사각형), 2행 2열 이상이고, 칸 글이 짧으면 표예요.
// (보기·조건 상자의 ㄱ. ㄴ. / (가) (나) 표나 칸이 하나뿐인 상자는 표가 아니라 조건 박스로 둬요)
export function isDataGrid(rows) {
  if (!Array.isArray(rows) || rows.length < 2) return false;
  const w = rows[0].length; if (w < 2 || rows.some(r => r.length !== w)) return false;
  const cells = rows.flat(); if (cells.length > 150 || cells.some(c => String(c).length > 70)) return false;
  if (rows.some(r => /^\s*(\([가-하]\)|[ㄱ-ㅎ]\.)/.test(String(r[0])))) return false;
  return cells.some(c => String(c).trim());
}
// 칸을 | 로 나눠요. $…$ 수식 안의 | 와 \| 는 나누지 않아요. (AI 응답·붙여넣기용)
export function splitCells(line) {
  const out = []; let cur = '', m = false; const s = String(line);
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\') { cur += c + (s[i + 1] ?? ''); i++; continue; }
    if (c === '$') m = !m;
    if (c === '|' && !m) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  out.push(cur.trim());
  if (s.trim().startsWith('|')) out.shift();
  if (s.trim().endsWith('|')) out.pop();
  return out;
}
// 줄 목록 → 표 하나 ({ rows } | null). "---|---" 구분 줄은 건너뛰어요.
export function parseTableLines(lines) {
  const rows = lines.map(l => String(l)).filter(l => l.trim() && !/^[\s|:\-]+$/.test(l)).map(splitCells);
  return cleanTables([{ rows }])[0] || null;
}
// 표 → 글 (AI에게 보여 주거나 검색·미리보기용). 한 줄이 한 행.
export const tableText = t => t.rows.map(r => r.join(' | ')).join('\n');
