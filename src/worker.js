// 앱(public/) + Google 로그인 + 선생님 신청/승인 + 선생님별 문항 저장(GitHub Release)
const GH = 'https://api.github.com', TAG = 'data', enc = new TextEncoder();
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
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
async function mutateUsers(env, fn) { const c = await load(env, 'users'), d = c.data || { users: {} }; fn(d.users); await save(env, 'users', c, d); }
const roleOf = (env, email, u) => email.toLowerCase() === (env.ADMIN_EMAIL || '').toLowerCase() ? 'admin' : u?.status === 'approved' ? 'teacher' : 'student';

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
      h.append('Set-Cookie', `sid=${await mkSession(env, { sub: u.sub, email: u.email, name: u.name || u.email, exp: Date.now() + 30 * 864e5 })}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`);
      h.append('Set-Cookie', 'st=; Path=/auth; Max-Age=0');
      return new Response(null, { status: 302, headers: h });
    }
    if (p === '/auth/logout' && req.method === 'POST')
      return new Response('{}', { headers: { 'Content-Type': 'application/json', 'Set-Cookie': 'sid=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0' } });
    if (!p.startsWith('/api/')) return env.ASSETS.fetch(req);

    const s = await session(req, env); if (!s) return J({ error: 'login' }, 401);
    try {
      const users = (await load(env, 'users')).data?.users || {}, me = users[s.sub], role = roleOf(env, s.email, me);
      if (p === '/api/me') return J({ email: s.email, name: s.name, role, status: me?.status || null, appliedAt: me?.appliedAt || null });

      if (p === '/api/apply' && req.method === 'POST') {
        if (role !== 'student') return J({ error: 'already' }, 409);
        await mutateUsers(env, u => { u[s.sub] = { email: s.email, name: s.name, status: 'pending', appliedAt: Date.now() }; });
        return J({ ok: true });
      }
      if (p.startsWith('/api/admin/')) {
        if (role !== 'admin') return J({ error: 'forbidden' }, 403);
        if (p === '/api/admin/users') return J(Object.entries(users).map(([sub, v]) => ({ sub, ...v })).sort((a, b) => b.appliedAt - a.appliedAt));
        if (p === '/api/admin/decide' && req.method === 'POST') {
          const { sub, status } = await req.json();
          if (!users[sub] || !['approved', 'rejected'].includes(status)) return J({ error: 'bad request' }, 400);
          await mutateUsers(env, u => { u[sub].status = status; u[sub].decidedAt = Date.now(); });
          return J({ ok: true });
        }
      }
      if (p === '/api/db') {
        if (role === 'student') return J({ error: 'teacher only' }, 403);
        const name = `db_${s.sub}`, c = await load(env, name);
        if (req.method === 'GET') return J({ rev: c.rev, problems: c.data || [] });
        if (req.method === 'PUT') {
          const { baseRev, problems } = await req.json();
          if (c.rev !== baseRev) return J({ error: 'conflict' }, 409);
          return J({ rev: await save(env, name, c, problems) });
        }
      }
      return J({ error: 'not found' }, 404);
    } catch (e) { return J({ error: String(e.message || e) }, 500); }
  },
};
