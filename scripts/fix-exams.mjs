// inbox, inbox_1, inbox_2 … 폴더에 올린 HML 시험지를 읽어서 GitHub Release의 exams-<숫자>.json 에 합쳐 넣어요.
// 읽는 코드(hml-read.js)·수식 고치기(util.js)는 앱과 같은 파일을 그대로 써요. 서버(worker)는 거치지 않아요.
//
// 환경변수
//   GH_TOKEN / GH_REPO   (필수) fix-exams.mjs 와 같아요
//   APPLY      true 일 때만 실제로 저장. 아니면 읽어 보기만 하고 리포트만 만들어요 (기본: 읽기만)
//   FOLDER     이 폴더만 처리 (예: inbox_2). 비우면 inbox, inbox_1, inbox_2 … 전부
//   UTIL_DIR   앱의 js 폴더 (기본 public/js) — hml-read.js, hnc2latex.js, util.js, icons.js 가 있어야 해요
//   DATA_TAG   Release 태그 (기본 data)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const env = process.env, API = env.GH_API || 'https://api.github.com', UP = env.GH_UPLOAD || 'https://uploads.github.com';
const REPO = env.GH_REPO, TOKEN = env.GH_TOKEN, TAG = env.DATA_TAG || 'data', NAME = 'exams';
const APPLY = /^(1|true|yes)$/i.test(env.APPLY || ''), FOLDER = (env.FOLDER || '').trim().replace(/\/+$/, '');
const UTIL_DIR = env.UTIL_DIR || 'public/js';
if (!REPO || !TOKEN) { console.error('GH_REPO 와 GH_TOKEN 환경변수가 필요해요'); process.exit(1); }

// ── 앱 코드 불러오기: Node가 ES 모듈로 읽도록 임시 폴더에 복사해요
const require = createRequire(process.cwd() + '/');
globalThis.katex = require('katex');
globalThis.DOMParser = new (require('jsdom').JSDOM)('').window.DOMParser; // hml-read.js 는 브라우저의 DOMParser 를 써요
const sharp = require('sharp');
// 그림 줄이기(브라우저 canvas 대신 sharp): 긴 변 800px JPEG — hml-read.js 의 toJpeg 와 같은 결과예요
globalThis.__toJpeg = async blob => {
  try {
    const out = await sharp(Buffer.from(await blob.arrayBuffer())).resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 85 }).toBuffer();
    return 'data:image/jpeg;base64,' + out.toString('base64');
  } catch { return ''; } // 읽지 못하는 그림 형식(bmp·wmf 등)이면 빈 값 → 문항에 '그림 못 읽음' 표시가 붙어요
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ub-'));
fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
for (const f of fs.readdirSync(UTIL_DIR).filter(f => f.endsWith('.js'))) {
  let s = fs.readFileSync(path.join(UTIL_DIR, f), 'utf8');
  if (f === 'hml-read.js') { // 앱 파일은 그대로 두고, 임시 복사본에서만 그림 변환을 갈아끼워요
    const needle = 'async function toJpeg(blob) {';
    if (!s.includes(needle)) throw new Error('hml-read.js 의 toJpeg 모양이 달라졌어요. scripts/import-inbox.mjs 의 패치 부분을 손봐야 해요');
    s = s.replace(needle, needle + ' if (globalThis.__toJpeg) return globalThis.__toJpeg(blob);');
  }
  fs.writeFileSync(path.join(tmp, f), s);
}
const load = f => import(pathToFileURL(path.join(tmp, f)).href);
const { readHml } = await load('hml-read.js');
const { repairFields, latexErrors } = await load('util.js');

// ── GitHub Release (서버 worker 의 load/save, fix-exams.mjs 와 같은 방식)
const gh = (url, init = {}) => fetch(url, { ...init, headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'unvul-bank-import', 'X-GitHub-Api-Version': '2022-11-28', ...init.headers } });
async function release() {
  const r = await gh(`${API}/repos/${REPO}/releases/tags/${TAG}`);
  if (!r.ok) throw new Error(`Release '${TAG}' 를 못 읽었어요 (${r.status}). GH_REPO·GH_TOKEN 을 확인해 주세요`);
  return r.json();
}
const examAssets = rel => rel.assets.map(a => ({ a, rev: +(new RegExp(`^${NAME}-(\\d+)\\.json$`).exec(a.name)?.[1] ?? NaN) })).filter(x => x.rev).sort((x, y) => y.rev - x.rev);
async function download(a) {
  const r = await gh(a.url, { headers: { Accept: 'application/octet-stream' } });
  if (!r.ok) throw new Error(`시험지 파일을 못 받았어요 (${r.status})`);
  const d = await r.json(); if (!Array.isArray(d)) throw new Error('시험지 파일 형식이 올바르지 않아요'); return d;
}

// ── inbox 폴더 찾기: inbox, inbox_1, inbox_2 … (번호 순)
const num = d => +(d.split('_')[1] || 0);
const dirs = fs.readdirSync('.', { withFileTypes: true }).filter(d => d.isDirectory() && /^inbox(_\d+)?$/.test(d.name)).map(d => d.name).filter(d => !FOLDER || d === FOLDER).sort((a, b) => num(a) - num(b));
const walk = d => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'ko')).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : /\.hml$/i.test(e.name) ? [path.join(d, e.name)] : []);
const files = [], seen = new Map(), dup = [];
for (const d of dirs) for (const p of walk(d)) {
  const buf = fs.readFileSync(p), hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
  if (seen.has(hash)) { dup.push({ rel: p, same: seen.get(hash) }); continue; } // 다른 폴더에 같은 파일이 또 있으면 한 번만
  seen.set(hash, p); files.push({ rel: p.split(path.sep).join('/'), hash, text: buf.toString('utf8').replace(/^\uFEFF/, '') });
}

// ── 문항 만들기: 읽은 문항에 앱과 같은 수식 고치기·오류 표시를 해요
function toExams(f, parsed, now) {
  return parsed.items.map(it => {
    const r = repairFields({ ...it }), err = latexErrors(r) || [];
    return {
      id: `${f.hash.slice(0, 8)}-${it.number}`, source: parsed.title, number: it.number,
      body: r.body, box: r.box, choices: r.choices, answer: r.answer, solution: r.solution,
      image: it.image, points: it.points, flags: it.flags, err,
      srcFile: f.rel, srcHash: f.hash, createdAt: now, updatedAt: now,
    };
  });
}

// ── 실행
const hashesOf = list => new Set(list.map(p => p.srcHash).filter(Boolean));
async function readCurrent() { const rel = await release(), cur = examAssets(rel)[0]; return { rel, cur, list: cur ? await download(cur.a) : [] }; }

let st = await readCurrent();
const parsed = [], failed = [], skipped = [];
for (const f of files) { // 이미 들어간 파일(같은 내용)은 읽지도 않아요
  if (hashesOf(st.list).has(f.hash)) { skipped.push(f); continue; }
  try { const r = await readHml(f.text, path.basename(f.rel)); if (!r.items.length) throw new Error('문항을 하나도 못 찾았어요'); parsed.push({ f, r }); }
  catch (e) { failed.push({ f, msg: e.message }); }
}

let done = false;
for (let attempt = 1; attempt <= 3 && !done; attempt++) {
  if (attempt > 1) st = await readCurrent();
  const { rel, cur, list } = st, have = hashesOf(list), now = Date.now();
  if (cur) { fs.mkdirSync('backup', { recursive: true }); fs.writeFileSync(`backup/${NAME}-${cur.rev}.json`, JSON.stringify(list)); } // 저장 전에 원본 먼저 보관
  const add = [], rows = [], titles = new Set(list.map(p => p.source));
  for (const { f, r } of parsed) {
    if (have.has(f.hash)) { skipped.push(f); continue; } // 그 사이 다른 곳에서 넣었다면 건너뛰어요
    const ex = toExams(f, r, now); add.push(...ex);
    rows.push({ f, title: r.title, n: ex.length, flag: ex.filter(x => x.flags.length).length, err: ex.filter(x => x.err.length).length, same: titles.has(r.title) });
  }
  const L = [`## 시험지 가져오기 ${APPLY ? '' : '(읽기만 · 저장 안 함)'}`, '',
    `- 찾은 폴더: ${dirs.join(', ') || '없음'} · HML ${files.length}개`, `- 새로 넣을 문항: **${add.length}** (${rows.length}개 파일)`, `- 이미 들어 있어서 건너뜀: ${skipped.length}개${dup.length ? ` · 폴더끼리 겹침 ${dup.length}개` : ''}`, `- 읽지 못한 파일: **${failed.length}**`, ''];
  if (rows.length) { L.push('| 파일 | 시험 이름 | 문항 | 확인 필요 | 수식 오류 |', '|---|---|---|---|---|'); rows.forEach(x => L.push(`| ${x.f.rel} | ${x.title}${x.same ? ' ⚠️같은 이름이 이미 있어요' : ''} | ${x.n} | ${x.flag} | ${x.err} |`)); L.push(''); }
  if (failed.length) { L.push('읽지 못한 파일:', ...failed.map(x => `- ${x.f.rel} — ${x.msg}`), ''); }
  const flagged = add.filter(x => x.flags.length || x.err.length).slice(0, 100);
  if (flagged.length) { L.push('확인이 필요한 문항 (최대 100개):', ...flagged.map(x => `- ${x.source} ${x.number}번 — ${[...x.flags, ...x.err.map(e => '오류 ' + e)].join(', ')}`), ''); }
  const note = [];
  if (APPLY && add.length) {
    const again = examAssets(await release())[0]; // 쓰기 직전에 다시 확인: 그 사이 바뀌었다면 처음부터 다시
    if ((again?.rev ?? 0) !== (cur?.rev ?? 0)) { console.log(`다른 곳에서 먼저 저장했어요. 다시 시도해요 (${attempt}/3)`); continue; }
    const rev = Math.max(Date.now(), (cur?.rev ?? 0) + 1);
    const up = await gh(`${UP}/repos/${REPO}/releases/${rel.id}/assets?name=${NAME}-${rev}.json`, { method: 'POST', body: JSON.stringify([...list, ...add]), headers: { 'Content-Type': 'application/json' } });
    if (!up.ok) throw new Error(`올리기 실패 (${up.status}) — 원본은 그대로예요`);
    await Promise.all(examAssets(rel).map(x => gh(x.a.url, { method: 'DELETE' }))); // 새 파일 업로드가 성공한 뒤에만 옛 파일 삭제
    note.push(`저장했어요: ${NAME}-${rev}.json (전체 ${list.length + add.length}문항)`);
  } else if (APPLY) note.push('새로 넣을 문항이 없어서 저장하지 않았어요.');
  else note.push('읽기만 했어요. 실제로 저장하려면 APPLY=true 로 실행하세요.');
  const text = [...L, ...note].join('\n'); console.log(text); fs.writeFileSync('report.md', text);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, text + '\n');
  done = true;
}
if (!done) { console.error('여러 번 시도했지만 계속 충돌했어요. 잠시 뒤 다시 실행해 주세요.'); process.exit(1); }
if (failed.length) process.exitCode = 1; // 읽지 못한 파일이 있으면 Actions 에서 빨간 표시로 알려요