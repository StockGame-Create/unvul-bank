// 정적 파일(public/) + /api/db. 데이터는 GitHub Release 자산(db-<rev>.json)으로 저장.
const GH = 'https://api.github.com', TAG = 'data';
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
const gh = (env, url, init = {}) => fetch(url, { ...init, headers: { Authorization: `Bearer ${env.GH_TOKEN}`, Accept: 'application/vnd.github+json',
  'User-Agent': 'unvul-bank', 'X-GitHub-Api-Version': '2022-11-28', ...init.headers } });

async function release(env) {
  const base = `${GH}/repos/${env.GH_REPO}/releases`;
  let r = await gh(env, `${base}/tags/${TAG}`);
  if (r.status === 404) r = await gh(env, base, { method: 'POST', body: JSON.stringify({ tag_name: TAG, name: 'data', body: '앱이 자동 관리합니다. 수정하지 마세요.' }) });
  if (!r.ok) throw new Error('release ' + r.status);
  return r.json();
}
const dbAssets = rel => rel.assets.map(a => ({ a, rev: +(/^db-(\d+)\.json$/.exec(a.name)?.[1] ?? NaN) })).filter(x => x.rev).sort((x, y) => y.rev - x.rev);

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    if (req.headers.get('Authorization') !== `Bearer ${env.APP_TOKEN}`) return json({ error: 'unauthorized' }, 401);
    if (url.pathname !== '/api/db') return json({ error: 'not found' }, 404);
    try {
      const rel = await release(env), assets = dbAssets(rel), latest = assets[0];
      if (req.method === 'GET') {
        if (!latest) return json({ rev: 0, problems: [] });
        const r = await gh(env, latest.a.url, { headers: { Accept: 'application/octet-stream' } });
        return json({ rev: latest.rev, problems: r.ok ? await r.json() : [] });
      }
      if (req.method === 'PUT') {
        const { baseRev, problems } = await req.json();
        if ((latest?.rev ?? 0) !== baseRev) return json({ error: 'conflict' }, 409);
        const rev = Date.now();
        const up = await gh(env, `https://uploads.github.com/repos/${env.GH_REPO}/releases/${rel.id}/assets?name=db-${rev}.json`,
          { method: 'POST', body: JSON.stringify(problems), headers: { 'Content-Type': 'application/json' } });
        if (!up.ok) return json({ error: 'upload ' + up.status }, 502);
        // 새 파일 업로드가 성공한 뒤에만 이전 버전을 지움 (중간에 실패해도 데이터 유실 없음)
        await Promise.all(assets.map(x => gh(env, x.a.url, { method: 'DELETE' })));
        return json({ rev });
      }
      return json({ error: 'method' }, 405);
    } catch (e) { return json({ error: String(e.message || e) }, 500); }
  },
};
