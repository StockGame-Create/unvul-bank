// 시험지(평가원·교육청) 수식 자동 고치기 — GitHub Actions(또는 내 컴퓨터)에서 돌려요.
// 서버(worker)를 거치지 않고, 서버와 똑같은 방식으로 GitHub Release의 exams-<숫자>.json 을 읽고 고쳐서 다시 올려요.
// 고치는 규칙은 앱과 같은 public/js/util.js 를 그대로 불러다 써요 (규칙이 두 군데로 갈라지지 않게).
//
// 환경변수
//   GH_TOKEN   (필수) 데이터 저장소의 Release를 읽고 쓸 수 있는 토큰
//   GH_REPO    (필수) 데이터 저장소 "소유자/이름"  (서버의 GH_REPO와 같은 값)
//   APPLY      true 일 때만 실제로 저장. 아니면 점검만 하고 리포트만 만들어요 (기본: 점검만)
//   SOURCE     이 시험(출처 이름)만 고치기. 비우면 전체
//   UTIL_DIR   util.js 와 icons.js 가 있는 폴더 (기본 public/js)
//   DATA_TAG   Release 태그 (기본 data)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const env = process.env, API = env.GH_API || 'https://api.github.com', UP = env.GH_UPLOAD || 'https://uploads.github.com';
const REPO = env.GH_REPO, TOKEN = env.GH_TOKEN, TAG = env.DATA_TAG || 'data', NAME = 'exams';
const APPLY = /^(1|true|yes)$/i.test(env.APPLY || ''), ONLY = env.SOURCE ? (env.SOURCE === '출처 없음' ? '' : env.SOURCE) : null;
const UTIL_DIR = env.UTIL_DIR || 'public/js';
if (!REPO || !TOKEN) { console.error('GH_REPO 와 GH_TOKEN 환경변수가 필요해요'); process.exit(1); }

// ── util.js(앱과 같은 파일) 불러오기: Node가 ES 모듈로 읽도록 임시 폴더에 .mjs 로 복사해요
const require = createRequire(process.cwd() + '/');
globalThis.katex = require('katex');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ub-'));
fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
for (const f of ['util.js', 'icons.js']) fs.copyFileSync(path.join(UTIL_DIR, f), path.join(tmp, f));
const { repairFields, latexErrors } = await import(pathToFileURL(path.join(tmp, 'util.js')).href);

// ── GitHub Release (서버 worker.js 의 load/save 와 같은 방식)
const gh = (url, init = {}) => fetch(url, { ...init, headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'unvul-bank-fix', 'X-GitHub-Api-Version': '2022-11-28', ...init.headers } });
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

// ── 고치기
const same = (p, r) => ['body', 'box', 'answer', 'solution'].every(k => String(p[k] ?? '') === String(r[k] ?? '')) && (r.choices || []).every((c, i) => String(p.choices?.[i] ?? '') === c);
function process_(list) {
  let fixed = 0, flagged = 0, touched = 0; const left = [], now = Date.now();
  const out = list.map(p => {
    if (ONLY !== null && (p.source || '') !== ONLY) return p;
    const r = repairFields(p), fx = !same(p, r), err = latexErrors(r) || [];
    if (err.length) { flagged++; left.push({ id: p.id, source: p.source || '', number: p.number, err, text: String(r.body || '').replace(/\s+/g, ' ').slice(0, 60) }); }
    if (!fx && err.join() === (p.err || []).join()) return p;
    touched++; if (fx) fixed++;
    return { ...p, ...(fx ? { body: r.body, box: r.box, choices: r.choices, answer: r.answer, solution: r.solution } : {}), err, updatedAt: now };
  });
  return { out, fixed, flagged, touched, left };
}

// ── 실행
let done = false;
for (let attempt = 1; attempt <= 3 && !done; attempt++) {
  const rel = await release(), cur = examAssets(rel)[0];
  if (!cur) { console.log('시험지 파일(exams-*.json)이 아직 없어요. 할 일이 없어요.'); break; }
  const list = await download(cur.a);
  fs.mkdirSync('backup', { recursive: true }); fs.writeFileSync(`backup/${NAME}-${cur.rev}.json`, JSON.stringify(list)); // 저장 전에 원본을 먼저 보관
  const R = process_(list);
  const lines = [`## 시험지 수식 자동 고치기 ${APPLY ? '' : '(점검만 · 저장 안 함)'}`, '',
    `- 대상: ${ONLY === null ? '전체' : `'${ONLY || '출처 없음'}'`} · 전체 ${list.length}문항`, `- 자동으로 고친 문항: **${R.fixed}**`, `- 오류 표시가 바뀐 문항(고침 포함): ${R.touched}`, `- 고친 뒤에도 오류가 남은 문항: **${R.flagged}**`, ''];
  if (R.left.length) { lines.push('| 시험 | 번호 | 오류 | 본문 앞부분 |', '|---|---|---|---|'); R.left.slice(0, 200).forEach(x => lines.push(`| ${x.source} | ${x.number ?? ''} | ${x.err.join(',')} | ${x.text.replace(/\|/g, '\\|')} |`)); if (R.left.length > 200) lines.push(`… 외 ${R.left.length - 200}문항`); }
  const note = [];
  if (APPLY && R.touched) {
    const again = examAssets(await release())[0]; // 쓰기 직전에 다시 확인: 그 사이 관리자가 고쳤다면 처음부터 다시
    if (again.rev !== cur.rev) { console.log(`다른 곳에서 먼저 저장했어요. 다시 시도해요 (${attempt}/3)`); continue; }
    const rev = Math.max(Date.now(), cur.rev + 1);
    const up = await gh(`${UP}/repos/${REPO}/releases/${rel.id}/assets?name=${NAME}-${rev}.json`, { method: 'POST', body: JSON.stringify(R.out), headers: { 'Content-Type': 'application/json' } });
    if (!up.ok) throw new Error(`올리기 실패 (${up.status}) — 원본은 그대로예요`);
    await Promise.all(examAssets(rel).map(x => gh(x.a.url, { method: 'DELETE' }))); // 새 파일 업로드가 성공한 뒤에만 옛 파일 삭제
    note.push('', `저장했어요: ${NAME}-${rev}.json (원본은 backup 산출물에 있어요)`);
  } else if (APPLY) note.push('', '바꿀 내용이 없어서 저장하지 않았어요.');
  else note.push('', '점검만 했어요. 실제로 저장하려면 APPLY=true 로 실행하세요.');
  const text = [...lines, ...note].join('\n'); console.log(text); fs.writeFileSync('report.md', text);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, text + '\n');
  done = true;
}
if (!done) { console.error('여러 번 시도했지만 계속 충돌했어요. 잠시 뒤 다시 실행해 주세요.'); process.exit(1); }
