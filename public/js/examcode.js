// 평가원·교육청 문항 코드: 학년도(2자리) + 월(2자리) + 문항번호(2자리). 예) 2027학년도 11월 7번 → 271107
//  · 선택과목(23~30번)이 있는 시험이면 뒤에 -확 / -미 / -기 를 붙여요.  예) 271124-확, 271124-미, 271124-기
//  · 문·이과가 나뉜 옛 시험(가형·나형, 문과·이과)이면 -문 / -이 를 붙여요.  예) 201107-이
//  · 28학년도 수능처럼 선택과목도 문·이과 구분도 없으면 코드만 그대로 둬요.
// 브라우저(upload.js)와 가져오기 스크립트(import-inbox.mjs)가 같은 파일을 써요.
export const ELEC = [['확', '확률과 통계'], ['미', '미적분Ⅱ'], ['기', '기하']]; // 선택과목 순서 (시험지에 실린 순서)
const pad = n => String(n).padStart(2, '0');

// 제목에서 학년도·월·문이과 구분을 읽어요. 못 읽으면 해당 값은 null
export function parseTitle(title) {
  const t = String(title || ''), hak = /(\d{4})\s*학년도/.exec(t), yr = /(\d{4})\s*년/.exec(t), mo = /(\d{1,2})\s*월/.exec(t);
  const hakYear = hak ? +hak[1] : yr ? +yr[1] : null, month = mo && +mo[1] >= 1 && +mo[1] <= 12 ? +mo[1] : /수능|대학수학능력/.test(t) ? 11 : null; // 제목에 월이 없는 수능은 11월
  const track = /이과|가\s*형/.test(t) ? '이' : /문과|나\s*형/.test(t) ? '문' : '';
  return { hakYear, month, track, common: /공통/.test(t) };
}

// n: 문항 수 → 선택과목 구성. 22번까지 공통 + 8문항짜리 선택 3과목(총 46) 이면 { common: 22, per: 8 }, 아니면 null
export function electiveShape(n) { return n === 46 ? { common: 22, per: 8 } : null; }

// 시험 하나(제목, 읽은 순서대로의 문항 수)에서 i번째(0부터) 문항의 { number, track, code, seq }
export function codeFor(title, i, total) {
  const { hakYear, month, track } = parseTitle(title), sh = electiveShape(total), seq = i + 1;
  let number = seq, tr = track;
  if (sh && seq > sh.common) { const k = Math.floor((seq - sh.common - 1) / sh.per); number = sh.common + ((seq - sh.common - 1) % sh.per) + 1; tr = ELEC[k][0]; }
  const code = hakYear && month ? `${pad(hakYear % 100)}${pad(month)}${pad(number)}${tr ? '-' + tr : ''}` : '';
  return { number, track: tr, code, seq };
}
// 선택과목 약자 → 앱의 과목 이름 (선택과목 문항의 과목은 따로 분류하지 않아도 정해져요)
export const subjectOfTrack = tr => ELEC.find(e => e[0] === tr)?.[1] || '';

// 문항 목록(이미 저장된 것 포함)에 코드를 채워요. 같은 시험(source)끼리 seq(없으면 number) 순으로 세어요. 이미 code가 있으면 건드리지 않아요.
export function fillCodes(items, key = p => p.source || '') {
  const g = new Map(); for (const p of items) { const k = key(p); if (!g.has(k)) g.set(k, []); g.get(k).push(p); }
  let n = 0;
  for (const [title, a] of g) {
    a.sort((x, y) => (x.seq ?? x.number ?? 0) - (y.seq ?? y.number ?? 0));
    const tot = Math.max(a.length, ...a.map(p => p.seq ?? p.number ?? 0)); // 일부만 있어도 번호 기준으로 세요
    a.forEach((p, i) => { if (p.code) return; const c = codeFor(title, (p.seq ?? p.number ?? i + 1) - 1, tot); if (!c.code) return; Object.assign(p, c); n++; });
  }
  return n;
}

// 검색어가 코드를 가리키는지: "271107", "27-11-07", "271124 확", "271124-미" 모두 맞춰요. 코드 일부(앞부분)만 써도 돼요.
export const normCode = s => String(s || '').toLowerCase().replace(/[\s_.·\-–—~]+/g, '');
export const codeMatches = (code, q) => { const a = normCode(code), b = normCode(q); return !!a && !!b && a.includes(b); };
