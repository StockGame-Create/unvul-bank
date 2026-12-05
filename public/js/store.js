// 로컬(IndexedDB) = 작업용 캐시, Worker(/api/db) = GitHub Release에 저장되는 원본
const db = new Dexie('mathbank2');
db.version(1).stores({ problems: 'id,unit,difficulty,year,updatedAt' });
const LS = k => localStorage.getItem(k);

export const list = async () => (await db.problems.toArray()).filter(p => !p.deleted);
export async function put(p) {
  const rec = { ...p, id: p.id || crypto.randomUUID(), updatedAt: Date.now() };
  await db.problems.put(rec); return rec;
}
export const del = id => db.problems.put({ id, deleted: true, updatedAt: Date.now() }); // 동기화를 위해 삭제 표시만 남김

const api = (path, opt = {}) => fetch((LS('mb_api') || '') + path, {
  ...opt, headers: { Authorization: 'Bearer ' + LS('mb_token'), 'Content-Type': 'application/json' } });

export async function sync() {
  if (!LS('mb_token')) {
    const t = prompt('동기화 비밀번호(APP_TOKEN)를 입력하세요'); if (!t) throw new Error('동기화를 취소했어요');
    localStorage.setItem('mb_token', t);
  }
  for (let n = 0; n < 2; n++) {
    const r = await api('/api/db');
    if (r.status === 401) { localStorage.removeItem('mb_token'); throw new Error('비밀번호가 맞지 않아요'); }
    if (!r.ok) throw new Error('불러오기 실패 (' + r.status + ')');
    const remote = await r.json(), rmap = new Map(remote.problems.map(p => [p.id, p])), map = new Map(rmap);
    for (const l of await db.problems.toArray()) { const o = map.get(l.id); if (!o || l.updatedAt > o.updatedAt) map.set(l.id, l); }
    const merged = [...map.values()];
    await db.problems.bulkPut(merged);
    if (!merged.some(p => rmap.get(p.id)?.updatedAt !== p.updatedAt)) return merged.length;
    const w = await api('/api/db', { method: 'PUT', body: JSON.stringify({ baseRev: remote.rev, problems: merged }) });
    if (w.ok) return merged.length;
    if (w.status !== 409) throw new Error('저장 실패 (' + w.status + ')');
  }
  throw new Error('다른 기기에서 동시에 수정했어요. 다시 시도해 주세요');
}
