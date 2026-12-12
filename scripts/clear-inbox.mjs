// inbox 폴더(기본 inbox_1)의 파일을 모두 지워요. 폴더 안의 하위 폴더 파일까지 포함해요.
// 환경변수
//   FOLDER  비울 폴더 (기본 inbox_1). inbox, inbox_1, inbox_2 … 형태만 허용해서 다른 폴더는 절대 지우지 않아요
//   APPLY   true 일 때만 실제로 지워요. 아니면 지울 목록만 보여 줘요 (기본: 목록만)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const FOLDER = (process.env.FOLDER || 'inbox_1').trim().replace(/\/+$/, '');
const APPLY = /^(1|true|yes)$/i.test(process.env.APPLY || '');
if (!/^inbox(_\d+)?$/.test(FOLDER)) { console.error(`'${FOLDER}' 는 비울 수 없는 폴더예요. inbox, inbox_1, inbox_2 … 만 가능해요`); process.exit(1); }
if (!fs.existsSync(FOLDER) || !fs.statSync(FOLDER).isDirectory()) { console.log(`'${FOLDER}' 폴더가 없어요. 할 일이 없어요.`); process.exit(0); }

const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk(FOLDER).sort();
const out = [`## ${FOLDER} 비우기 ${APPLY ? '' : '(목록만 · 지우지 않음)'}`, '', `- 파일 ${files.length}개`, ...files.slice(0, 200).map(f => `  - ${f}`), ...(files.length > 200 ? [`  - … 외 ${files.length - 200}개`] : [])];
if (APPLY && files.length) {
  execFileSync('git', ['rm', '-r', '-q', '--ignore-unmatch', '--', FOLDER], { stdio: 'inherit' });
  fs.rmSync(FOLDER, { recursive: true, force: true }); // git이 추적하지 않던 파일도 정리
  out.push('', '지웠어요.');
} else if (!APPLY) out.push('', '실제로 지우려면 APPLY=true 로 실행하세요.');
const text = out.join('\n'); console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
