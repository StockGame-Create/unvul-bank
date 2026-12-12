// 앱(public/) + Google 로그인 + 선생님 신청/승인 + 선생님별 문항 저장(GitHub Release) + 학생·선생님용 자료실
import { handleAI } from './ai.js';
const GH = 'https://api.github.com', TAG = 'data', enc = new TextEncoder();
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const gh = (env, url, init = {}) => fetch(url, { ...init, headers: { Authorization: `Bearer ${env.GH_TOKEN}`, Accept: 'application/vnd.github+json',
  'User-Agent': 'unvul-bank', 'X-GitHub-Api-Version': '2022-11-28', ...init.headers } });

// ── 세션 (HMAC 서명 쿠키)
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const hkey = (env, u) => crypto.subtle.importKey('raw', enc.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, [u]);
const cookie = (req, n) => (req.headers.get('Cookie') || '').split(/;\s*/).map(c => c.split('=')).find(([k]) => k === n)?.[1];
async function mkSession(env, p) {
  const body = b64u(enc.encode(JSON.stringify(p)));
  return `${body}.${b64u(await crypto.subtle.sign('HMAC', await hkey(env, 'sign'), enc.encode(body)))}`;
}
async function session(req, env) {
  const [body, sig] = (cookie(req, 'sid') || '').split('.'); if (!sig) return null;
  try {
    if (!await crypto.subtle.verify('HMAC', await hkey(env, 'verify'), unb64u(sig), enc.encode(body))) return null;
    const p = JSON.parse(new TextDecoder().decode(unb64u(body))); return p.exp > Date.now() ? p : null;
  } catch { return null; }
}

// ── GitHub Release 저장소: <name>-<rev>.json (새 파일 업로드 성공 후에만 이전 버전 삭제)
async function rel(env) {
  const base = `${GH}/repos/${env.GH_REPO}/releases`;
  let r = await gh(env, `${base}/tags/${TAG}`);
  if (r.status === 404) r = await gh(env, base, { method: 'POST', body: JSON.stringify({ tag_name: TAG, name: 'data', body: '앱이 자동 관리합니다. 수정하지 마세요.' }) });
  if (!r.ok) throw new Error('release ' + r.status);
  return r.json();
}
async function load(env, name) {
  const r = await rel(env), re = new RegExp(`^${name}-(\\d+)\\.json$`);
  const f = r.assets.map(a => ({ a, rev: +(re.exec(a.name)?.[1] ?? NaN) })).filter(x => x.rev).sort((x, y) => y.rev - x.rev);
  if (!f[0]) return { r, f, rev: 0, data: null };
  const x = await gh(env, f[0].a.url, { headers: { Accept: 'application/octet-stream' } });
  return { r, f, rev: f[0].rev, data: x.ok ? await x.json() : null };
}
async function save(env, name, c, data) {
  const rev = Date.now();
  const up = await gh(env, `https://uploads.github.com/repos/${env.GH_REPO}/releases/${c.r.id}/assets?name=${name}-${rev}.json`,
    { method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'application/json' } });
  if (!up.ok) throw new Error('upload ' + up.status);
  await Promise.all(c.f.map(x => gh(env, x.a.url, { method: 'DELETE' })));
  return rev;
}
// 선생님 명단: 요청마다 GitHub를 부르지 않도록 8초만 기억 (승인·거절 직후에는 바로 새로 읽음)
let ADM = new Set(), UC = { at: 0, c: null }, LIB = { at: 0, items: [], ans: new Map() };
async function usersCtx(env, fresh) {
  if (!fresh && UC.c && Date.now() - UC.at < 8000) return UC.c;
  const c = await load(env, 'users'); UC = { at: Date.now(), c }; ADM = new Set((c.data?.admins || []).map(e => String(e).toLowerCase())); return c;
}
async function mutateData(env, fn) {
  const c = await usersCtx(env, true), d = c.data || {}; d.users ||= {}; d.admins ||= []; d.notices ||= [];
  fn(d); await save(env, 'users', c, d); UC.at = 0; LIB.at = 0; ADM = new Set(d.admins.map(e => e.toLowerCase()));
}
const mutateUsers = (env, fn) => mutateData(env, d => fn(d.users));
const SUPER = env => (env.SUPER_EMAIL || '1111116gae@gmail.com').toLowerCase(); // 최고 관리자(adminreal 소유자)
const roleOf = (env, email, u) => { const e = email.toLowerCase(); return e === SUPER(env) || e === (env.ADMIN_EMAIL || '').toLowerCase() || ADM.has(e) ? 'admin' : u?.status === 'approved' ? 'teacher' : 'student'; };

// ── 자료실: 승인된 선생님(관리자 포함)의 "필수 항목이 모두 채워진" 문항만 모음. 정답·풀이는 목록에 싣지 않음(없어도 공개).
const NOUNIT = new Set(['기타']); // 단원이 없는 과목 (미적분Ⅱ·기하도 이제 단원이 있어요)
const BASE = new Set(["공통수학1", "공통수학2", "대수", "미적분Ⅰ", "확률과 통계", "미적분Ⅱ", "기하", "기타"]); // 기본 과목. 그 밖의 과목은 선생님이 직접 추가한 것이라 단원이 없어도 돼요
const unitOk = p => p.unit || NOUNIT.has(p.subject) || !BASE.has(p.subject);
const done = p => p && !p.deleted && !p.fromExam && typeof p.subject === 'string' && p.subject && typeof p.unit === 'string' && unitOk(p) && p.difficulty &&
  Number.isInteger(p.year) && String(p.body || '').trim(); // 정답·풀이는 선택
async function library(env, users) {
  if (Date.now() - LIB.at < 60000) return LIB;
  const r = await rel(env), latest = new Map();
  for (const a of r.assets) {
    const m = /^db_(.+)-(\d+)\.json$/.exec(a.name); if (!m) continue;
    const rev = +m[2], c = latest.get(m[1]); if (!c || rev > c.rev) latest.set(m[1], { a, rev });
  }
  const items = [], ans = new Map();
  await Promise.all([...latest].map(async ([sub, { a }]) => {
    const u = users[sub]; if (!u || roleOf(env, u.email, u) === 'student') return;
    const x = await gh(env, a.url, { headers: { Accept: 'application/octet-stream' } }); if (!x.ok) return;
    const list = await x.json().catch(() => null); if (!Array.isArray(list)) return;
    for (const p of list) {
      if (!done(p)) continue;
      items.push({ id: sub + ':' + p.id, subject: p.subject, unit: p.unit, topic: p.topic || '', difficulty: p.difficulty, year: p.year, source: p.source || '', type: p.type === '단답형' ? '단답형' : '객관식', points: Number.isInteger(p.points) ? p.points : null,
        body: p.body, box: String(p.box || ''), tables: cleanTables(p.tables), choices: Array.isArray(p.choices) ? p.choices.slice(0, 5).map(c => String(c || '')) : [],
        image: /^data:image\/(jpeg|png|webp);base64,/.test(p.image || '') ? p.image : '', number: Number.isInteger(p.number) && p.number > 0 ? p.number : null, by: u.name || '선생님', t: p.updatedAt || 0 });
      ans.set(sub + ':' + p.id, { answer: p.answer, solution: String(p.solution || '') });
    }
  }));
  items.sort((a, b) => b.t - a.t);
  LIB = { at: Date.now(), items, ans }; return LIB;
}

// ── 평가원·교육청 자료: 관리자만 올리고·고치고·지워요. 열람은 로그인한 누구나. 정답·풀이는 학생이 "확인"을 누를 때만 따로 내려보내요.
const XNAME = 'exams', DIFF = ['하', '중', '상', '최상'], ERRS = ['001', '002']; // 오류 코드: 001 = LaTeX 수식 오류, 002 = 수식 표기 잔재(오류 없이 그려지지만 모양이 틀림)
let XL = { at: 0, items: [], ans: new Map() };
const str = (v, n) => String(v ?? '').slice(0, n);
// 문항 속 표: [{ rows: [[칸…]…] }] — 8개·30행·12열·칸 300자까지, 모든 행의 칸 수를 맞추고 빈 표는 버려요 (public/js/tables.js 와 같은 규칙)
const cleanTables = a => (Array.isArray(a) ? a : []).slice(0, 8).map(t => {
  const rows = (Array.isArray(t?.rows) ? t.rows : []).slice(0, 30).map(r => (Array.isArray(r) ? r : []).slice(0, 12).map(c => str(c, 300))), w = Math.max(0, ...rows.map(r => r.length));
  return w && rows.some(r => r.some(c => c.trim())) ? { rows: rows.map(r => [...r, ...Array(w - r.length).fill('')]) } : null;
}).filter(Boolean);
const intIn = (v, a, b) => Number.isInteger(v) && v >= a && v <= b ? v : null;
const normB = s => String(s || '').replace(/[\s$]/g, '');
function cleanX(p) { // 관리자가 보낸 문항을 검사·정리 (필수: 과목·난이도·출제연도·본문)
  if (!p || typeof p !== 'object') return null;
  const body = str(p.body, 8000).trim(), subject = str(p.subject, 40).trim(), year = intIn(p.year, 1990, 2100), difficulty = DIFF.includes(p.difficulty) ? p.difficulty : '';
  if (!body || !subject || !year || !difficulty) return null;
  return { id: crypto.randomUUID(), subject, unit: str(p.unit, 40), topic: str(p.topic, 40), difficulty, year, source: str(p.source, 120).trim(), number: intIn(p.number, 1, 999), seq: intIn(p.seq, 1, 999), track: str(p.track, 2).trim(), code: str(p.code, 20).trim(),
    type: p.type === '단답형' ? '단답형' : '객관식', points: intIn(p.points, 1, 20), body, box: str(p.box, 4000), tables: cleanTables(p.tables), choices: Array.isArray(p.choices) ? p.choices.slice(0, 5).map(c => str(c, 500)) : [],
    image: /^data:image\/(jpeg|png|webp);base64,/.test(p.image || '') && p.image.length < 600000 ? p.image : '', answer: str(p.answer, 500).trim(), solution: str(p.solution, 8000), err: Array.isArray(p.err) ? p.err.filter(c => ERRS.includes(c)) : [], updatedAt: Date.now() };
}
function applyX(q, b) { // 관리자가 보낸 수정 내용을 문항에 반영 (보낸 항목만)
  if (typeof b.subject === 'string' && b.subject.trim()) q.subject = str(b.subject, 40).trim();
  if (typeof b.unit === 'string') q.unit = str(b.unit, 40); if (typeof b.topic === 'string') q.topic = str(b.topic, 40);
  if (DIFF.includes(b.difficulty)) q.difficulty = b.difficulty; if (intIn(b.year, 1990, 2100)) q.year = b.year;
  if (typeof b.source === 'string') q.source = str(b.source, 120).trim();
  if (typeof b.code === 'string') q.code = str(b.code, 20).trim(); if (typeof b.track === 'string') q.track = str(b.track, 2).trim();
  if (typeof b.body === 'string' && b.body.trim()) q.body = str(b.body, 8000);
  if (typeof b.box === 'string') q.box = str(b.box, 4000);
  if (Array.isArray(b.tables)) q.tables = cleanTables(b.tables);
  if (Array.isArray(b.choices)) q.choices = b.choices.slice(0, 5).map(c => str(c, 500));
  if (typeof b.answer === 'string') q.answer = str(b.answer, 500).trim(); if (typeof b.solution === 'string') q.solution = str(b.solution, 8000);
  if (Array.isArray(b.err)) q.err = b.err.filter(c => ERRS.includes(c));
  q.updatedAt = Date.now();
}
async function examLib(env) {
  if (Date.now() - XL.at < 60000) return XL;
  const c = await load(env, XNAME), list = Array.isArray(c.data) ? c.data : [], items = [], ans = new Map();
  for (const p of list) {
    items.push({ id: p.id, subject: p.subject, unit: p.unit || '', topic: p.topic || '', difficulty: p.difficulty, year: p.year, source: p.source || '', type: p.type, points: p.points ?? null, body: p.body, box: p.box || '', tables: cleanTables(p.tables),
      choices: p.choices || [], image: p.image || '', number: p.number ?? null, seq: p.seq ?? p.number ?? null, track: p.track || '', code: p.code || '', err: p.err || [], by: '', t: p.updatedAt || 0 });
    ans.set(p.id, { answer: p.answer || '', solution: p.solution || '' });
  }
  items.sort((a, b) => b.year - a.year || a.source.localeCompare(b.source) || (a.seq ?? a.number ?? 0) - (b.seq ?? b.number ?? 0));
  XL = { at: Date.now(), items, ans }; return XL;
}
async function mutateX(env, fn) { // fn(list) → { list, info, skip? }  (skip이면 저장하지 않아요)
  const c = await load(env, XNAME), r = fn(Array.isArray(c.data) ? c.data : []);
  if (!r.skip) { if (r.list.length > 20000) throw new Error('문항이 너무 많아요'); await save(env, XNAME, c, r.list); XL.at = 0; }
  return r.info;
}

// ── 문제 풀기: 시험지(문항 모음) 저장·공유. 문항 자체는 복사하지 않고 (자료실 'l' / 평가원·교육청 'x') 참조만 저장해요.
const SNAME = 'sets'; let SL = { at: 0, list: [] };
async function setsLoad(env) {
  if (Date.now() - SL.at < 10000) return SL.list;
  const c = await load(env, SNAME); SL = { at: Date.now(), list: Array.isArray(c.data) ? c.data : [] }; return SL.list;
}
async function mutateS(env, fn) { // fn(list) → { list, info, skip? }
  const c = await load(env, SNAME), r = fn(Array.isArray(c.data) ? c.data : []);
  if (!r.skip) { await save(env, SNAME, c, r.list); SL = { at: 0, list: [] }; }
  return r.info;
}
const maskName = n => { const a = [...String(n || '학생')]; return a[0] + '*'.repeat(Math.max(1, Math.min(3, a.length - 1))); }; // 학생 이름은 일부만 보여요

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    if (p === '/auth/login') {
      const st = crypto.randomUUID();
      const q = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: url.origin + '/auth/callback', response_type: 'code', scope: 'openid email profile', state: st, prompt: 'select_account' });
      return new Response(null, { status: 302, headers: { Location: 'https://accounts.google.com/o/oauth2/v2/auth?' + q, 'Set-Cookie': `st=${st}; Path=/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=600` } });
    }
    if (p === '/auth/callback') {
      if (!url.searchParams.get('code') || url.searchParams.get('state') !== cookie(req, 'st')) return new Response('로그인 요청이 올바르지 않아요. 다시 시도해 주세요.', { status: 400 });
      const t = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code: url.searchParams.get('code'),
        client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: url.origin + '/auth/callback', grant_type: 'authorization_code' }) })).json();
      const u = t.access_token && await (await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: 'Bearer ' + t.access_token } })).json();
      if (!u?.sub || !u.email_verified) return new Response('Google 로그인에 실패했어요.', { status: 400 });
      const h = new Headers({ Location: '/' });
      h.append('Set-Cookie', `sid=${await mkSession(env, { sub: u.sub, email: u.email, name: u.name || u.email, picture: u.picture || '', exp: Date.now() + 30 * 864e5 })}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`);
      h.append('Set-Cookie', 'st=; Path=/auth; Max-Age=0');
      return new Response(null, { status: 302, headers: h });
    }
    if (p === '/auth/logout' && req.method === 'POST')
      return new Response('{}', { headers: { 'Content-Type': 'application/json', 'Set-Cookie': 'sid=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0' } });
    if (!p.startsWith('/api/')) return env.ASSETS.fetch(req);

    const s = await session(req, env); if (!s) return J({ error: 'login' }, 401);
    try {
      const users = (await usersCtx(env)).data?.users || {}, me = users[s.sub], role = roleOf(env, s.email, me);
      if (p === '/api/me') {
        if (role === 'admin' && !me) // 관리자의 문항도 자료실에 나오도록 명단에 한 번 기록
          await mutateUsers(env, u => { u[s.sub] = { email: s.email, name: s.name, status: 'approved', appliedAt: Date.now(), admin: true }; });
        return J({ sub: s.sub, email: s.email, name: s.name, picture: s.picture || '', role, super: s.email.toLowerCase() === SUPER(env), status: me?.status || null, appliedAt: me?.appliedAt || null });
      }
      if (p === '/api/apply' && req.method === 'POST') {
        if (role !== 'student') return J({ error: 'already' }, 409);
        await mutateUsers(env, u => { u[s.sub] = { email: s.email, name: s.name, status: 'pending', appliedAt: Date.now() }; });
        return J({ ok: true });
      }
      const data = (await usersCtx(env)).data || {}, isSuper = s.email.toLowerCase() === SUPER(env);
      if (p.startsWith('/api/super/')) { // 최고 관리자만: 관리자 권한 부여·해제
        if (!isSuper) return J({ error: 'forbidden' }, 403);
        if (p === '/api/super/admins') return J({ super: SUPER(env), admins: data.admins || [] });
        if (p === '/api/super/grant' && req.method === 'POST') {
          const b = await req.json().catch(() => ({})), e = String(b.email || '').trim().toLowerCase();
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) || e === SUPER(env)) return J({ error: '이메일이 올바르지 않아요' }, 400);
          await mutateData(env, d => { const a = new Set(d.admins); b.admin ? a.add(e) : a.delete(e); d.admins = [...a]; });
          return J({ ok: true });
        }
      }
      if (p.startsWith('/api/admin/board')) { // 관리자끼리 업데이트 로그·메시지
        if (role !== 'admin') return J({ error: 'forbidden' }, 403);
        if (req.method === 'GET') return J({ notices: (data.notices || []).slice(-100).reverse() });
        const b = await req.json().catch(() => ({}));
        if (p === '/api/admin/board') {
          const title = String(b.title || '').trim().slice(0, 80), body = String(b.body || '').trim().slice(0, 2000);
          if (!body) return J({ error: '내용을 입력하세요' }, 400);
          await mutateData(env, d => { d.notices.push({ id: crypto.randomUUID(), at: Date.now(), kind: b.kind === 'update' ? 'update' : 'msg', title, body, name: s.name, email: s.email }); d.notices = d.notices.slice(-300); });
          return J({ ok: true });
        }
        if (p === '/api/admin/board/delete') {
          await mutateData(env, d => { d.notices = d.notices.filter(n => n.id !== b.id || !(isSuper || n.email === s.email)); });
          return J({ ok: true });
        }
      }
      if (p.startsWith('/api/admin/')) {
        if (role !== 'admin') return J({ error: 'forbidden' }, 403);
        if (p === '/api/admin/users') return J(Object.entries(users).filter(([, v]) => !v.admin && roleOf(env, v.email, v) !== 'admin')
          .map(([sub, v]) => ({ sub, ...v })).sort((a, b) => b.appliedAt - a.appliedAt));
        if (p === '/api/admin/decide' && req.method === 'POST') {
          const { sub, status } = await req.json();
          if (!users[sub] || users[sub].admin || !['approved', 'rejected'].includes(status)) return J({ error: 'bad request' }, 400);
          await mutateUsers(env, u => { u[sub].status = status; u[sub].decidedAt = Date.now(); });
          return J({ ok: true });
        }
      }
      if (p === '/api/solve/answers' && req.method === 'POST') { // 제출한 뒤 채점용으로만 정답·풀이를 내려줘요 (로그인한 누구나)
        const b = await req.json().catch(() => ({})), pick = a => (Array.isArray(a) ? a.slice(0, 200).map(String) : []);
        const lib = (await library(env, users)).ans, ex = (await examLib(env)).ans, out = { lib: {}, exam: {} };
        pick(b.lib).forEach(id => { const a = lib.get(id); if (a) out.lib[id] = a; });
        pick(b.exam).forEach(id => { const a = ex.get(id); if (a) out.exam[id] = a; });
        return J(out);
      }
      if (p === '/api/sets' && req.method === 'GET') { // 공유된 시험지 + 내가 만든 시험지
        const list = await setsLoad(env);
        return J({ sets: list.filter(x => x.shared || x.sub === s.sub).map(({ sub, ...x }) => ({ ...x, mine: sub === s.sub })).sort((a, b) => b.at - a.at).slice(0, 300) });
      }
      if (p === '/api/sets/save' && req.method === 'POST') {
        const b = await req.json().catch(() => ({})), title = str(b.title, 60).trim(), minutes = intIn(Math.round(+b.minutes || 0), 0, 300) ?? 0;
        const refs = (Array.isArray(b.refs) ? b.refs : []).slice(0, 100).filter(r => r && (r.k === 'l' || r.k === 'x') && typeof r.id === 'string' && r.id.length < 80).map(r => ({ k: r.k, id: r.id }));
        if (!title || !refs.length) return J({ error: '제목과 문항을 채워 주세요' }, 400);
        const by = role === 'student' ? maskName(s.name) : s.name + ' 선생님';
        const info = await mutateS(env, list => {
          if (list.filter(x => x.sub === s.sub).length >= 50) return { list, info: { full: true }, skip: true };
          const set = { id: crypto.randomUUID(), sub: s.sub, by, title, minutes, refs, shared: !!b.shared, at: Date.now() }; list.push(set); return { list, info: { id: set.id } };
        });
        return info.full ? J({ error: '시험지는 한 사람당 50개까지 만들 수 있어요' }, 400) : J(info);
      }
      if (p === '/api/sets/delete' && req.method === 'POST') {
        const b = await req.json().catch(() => ({})), id = String(b.id || '');
        return J(await mutateS(env, list => { const keep = list.filter(x => x.id !== id || !(x.sub === s.sub || role === 'admin')); return { list: keep, info: { removed: list.length - keep.length }, skip: keep.length === list.length }; }));
      }
      if (p.startsWith('/api/exam/')) { // 평가원·교육청: 열람은 누구나, 올리기·고치기·지우기는 관리자만
        const act = p.slice(10);
        if (act === 'list' && req.method === 'GET') return J({ items: (await examLib(env)).items });
        if (act === 'answer' && req.method === 'GET') { const x = (await examLib(env)).ans.get(url.searchParams.get('id') || ''); return x ? J(x) : J({ error: '문항을 찾을 수 없어요' }, 404); }
        if (act === 'export' && req.method === 'POST') { // 선생님·관리자: 고른 문항을 정답·풀이까지 받아 '내 문항'으로 가져가기
          if (role === 'student') return J({ error: 'teacher only' }, 403);
          const b = await req.json().catch(() => ({})), ids = Array.isArray(b.ids) ? b.ids.slice(0, 300).map(String) : [], x = await examLib(env), m = new Map(x.items.map(q => [q.id, q]));
          return J({ items: ids.map(id => m.has(id) ? { ...m.get(id), ...x.ans.get(id) } : null).filter(Boolean) });
        }
        if (role !== 'admin') return J({ error: 'forbidden' }, 403);
        if (act === 'full' && req.method === 'GET') { const c = await load(env, XNAME); return J({ items: Array.isArray(c.data) ? c.data : [] }); } // 관리자: 정답·풀이까지 모두 (수식 검사용)
        if (req.method !== 'POST') return J({ error: 'method' }, 405);
        const b = await req.json().catch(() => ({}));
        if (act === 'add') {
          const inc = Array.isArray(b.problems) ? b.problems : []; if (!inc.length || inc.length > 60) return J({ error: '한 번에 1~60문항까지 올릴 수 있어요' }, 400);
          return J(await mutateX(env, list => {
            const seen = new Set(list.map(q => (q.source || '') + '|' + normB(q.body))); let added = 0, skipped = 0, invalid = 0;
            for (const raw of inc) { const q = cleanX(raw); if (!q) { invalid++; continue; } const k = q.source + '|' + normB(q.body); if (seen.has(k)) { skipped++; continue; } seen.add(k); list.push(q); added++; }
            return { list, info: { added, skipped, invalid }, skip: !added };
          }));
        }
        if (act === 'patch') {
          const id = String(b.id || ''), info = await mutateX(env, list => { const q = list.find(x => x.id === id); if (!q) return { list, info: { ok: false }, skip: true }; applyX(q, b); return { list, info: { ok: true } }; });
          return info.ok ? J({ ok: true }) : J({ error: '문항을 찾을 수 없어요' }, 404);
        }
        if (act === 'bulk') { // 여러 문항을 한 번에 (수식 검사 결과·자동 고침 저장용, 100개까지)
          const ups = Array.isArray(b.updates) ? b.updates.slice(0, 100) : []; if (!ups.length) return J({ error: 'bad request' }, 400);
          return J(await mutateX(env, list => { const byId = new Map(list.map(q => [q.id, q])); let updated = 0; for (const u of ups) { const q = byId.get(String(u?.id)); if (q) { applyX(q, u); updated++; } } return { list, info: { updated }, skip: !updated }; }));
        }
        if (act === 'delete') {
          const ids = new Set(Array.isArray(b.ids) ? b.ids.map(String) : []), src = typeof b.source === 'string' ? b.source : null;
          if (!ids.size && src === null) return J({ error: 'bad request' }, 400);
          return J(await mutateX(env, list => { const keep = list.filter(q => !(ids.has(q.id) || (src !== null && (q.source || '') === src))); return { list: keep, info: { removed: list.length - keep.length }, skip: keep.length === list.length }; }));
        }
        return J({ error: 'not found' }, 404);
      }
      // 자료실: 로그인한 누구나 열람. 정답·풀이는 학생이 "확인" 버튼을 눌렀을 때만 따로 내려보냄.
      if (p === '/api/library' && req.method === 'GET') return J({ items: (await library(env, users)).items });
      if (p === '/api/library/answer' && req.method === 'GET') {
        const x = (await library(env, users)).ans.get(url.searchParams.get('id') || '');
        return x ? J(x) : J({ error: '문항을 찾을 수 없어요' }, 404);
      }
      if (p.startsWith('/api/ai/')) {
        if (role === 'student') return J({ error: 'teacher only' }, 403);
        return await handleAI(req, env, p);
      }
      if (p === '/api/db') {
        if (role === 'student') return J({ error: 'teacher only' }, 403);
        const name = `db_${s.sub}`, c = await load(env, name);
        if (req.method === 'GET') return J({ rev: c.rev, problems: c.data || [] });
        if (req.method === 'PUT') {
          const { baseRev, problems } = await req.json();
          if (!Array.isArray(problems) || problems.length > 20000) return J({ error: 'bad request' }, 400);
          if (c.rev !== baseRev) return J({ error: 'conflict' }, 409);
          const rev = await save(env, name, c, problems); LIB.at = 0;
          return J({ rev });
        }
      }
      return J({ error: 'not found' }, 404);
    } catch (e) { return J({ error: String(e.message || e) }, 500); }
  },
};