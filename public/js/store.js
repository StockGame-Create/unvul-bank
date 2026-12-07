// 이 기기(IndexedDB)에 먼저 저장하고, 곧바로 서버(/api/db)에 반영합니다. 동기화 버튼은 없어요.
import { LEGACY } from './util.js';
let db; // 로그인한 계정(sub)마다 따로 만든 IndexedDB

let listeners = [], synced = [], state = { s: 'idle', msg: '' }, timer = null, retry = null, running = false, again = false;
const emit = (s, msg = '') => { state = { s, msg }; listeners.forEach(f => f(state)); };
export const onStatus = f => { listeners.push(f); f(state); };
export const onSynced = f => synced.push(f);

export async function init(sub) {
  sub = sub || localStorage.getItem('ub_sub'); // 오프라인이면 마지막으로 쓴 계정
  if (!sub) { location.href = '/'; throw new Error('login'); }
  localStorage.setItem('ub_sub', sub);
  db = new Dexie('unvul-bank-' + sub); // 예전 공용 DB('unvul-bank')는 여러 선생님 문항이 섞여 있어 옮기지 않아요
  db.version(1).stores({ problems: 'id,unit,difficulty,year,updatedAt' });
  localStorage.removeItem('mb_token'); localStorage.removeItem('mb_api');
  const fix = (await db.problems.toArray()).filter(p => !p.deleted && !p.subject && LEGACY[p.unit])
    .map(p => ({ ...p, subject: LEGACY[p.unit][0], unit: LEGACY[p.unit][1], updatedAt: Date.now() }));
  if (fix.length) { await db.problems.bulkPut(fix); schedule(); }
}

// 내 교육과정(과목·단원·소단원) 설정은 문항과 같은 저장소의 특수 기록(meta)으로 둬서 기기 사이에도 함께 동기화돼요.
// 문항 목록·자료실에는 나오지 않아요(list()가 걸러내고, 자료실은 subject·body가 없어 제외).
const CURID = '__curriculum__';
export const loadCur = async () => { const r = await db.problems.get(CURID); return r && !r.deleted ? r.cur : null; };
export async function saveCur(cur) { await db.problems.put({ id: CURID, meta: true, cur: cur || null, updatedAt: Date.now() }); schedule(); }
export const list = async () => (await db.problems.toArray()).filter(p => !p.deleted && !p.meta);
export async function put(p) {
  const rec = { ...p, id: p.id || crypto.randomUUID(), updatedAt: Date.now() };
  await db.problems.put(rec); schedule(); return rec;
}
export async function putMany(arr) {
  const t = Date.now(), recs = arr.map((p, i) => ({ ...p, id: p.id || crypto.randomUUID(), updatedAt: t + i }));
  await db.problems.bulkPut(recs); schedule(); return recs;
}
export async function del(id) { await db.problems.put({ id, deleted: true, updatedAt: Date.now() }); schedule(); }
export async function delMany(ids) { const t = Date.now(); await db.problems.bulkPut(ids.map(id => ({ id, deleted: true, updatedAt: t }))); schedule(); }
export async function importAll(arr) {
  const ok = (Array.isArray(arr) ? arr : arr?.problems || []).filter(p => p && typeof p.body === 'string' && p.body.trim());
  if (!ok.length) throw new Error('복원할 문항이 없어요');
  return (await putMany(ok.map(p => ({ ...p, deleted: undefined })))).length;
}

function schedule() { clearTimeout(timer); emit('pending'); timer = setTimeout(sync, 500); }

async function syncOnce() {
  for (let n = 0; n < 3; n++) {
    const r = await fetch('/api/db');
    if (r.status === 401) { location.href = '/'; throw new Error('login'); }
    if (r.status === 403) throw new Error('승인된 선생님만 저장할 수 있어요');
    if (!r.ok) throw new Error('불러오기 실패 (' + r.status + ')');
    const remote = await r.json(), rlist = Array.isArray(remote.problems) ? remote.problems : [];
    const rmap = new Map(rlist.map(p => [p.id, p])), map = new Map(rmap), cutoff = Date.now() - 30 * 864e5;
    for (const l of await db.problems.toArray()) { const o = map.get(l.id); if (!o || l.updatedAt > o.updatedAt) map.set(l.id, l); }
    const merged = [...map.values()].filter(p => !(p.deleted && p.updatedAt < cutoff));
    await db.transaction('rw', db.problems, async () => { // 동기화 중에 새로 저장한 문항은 덮어쓰지 않음
      const local = new Map((await db.problems.toArray()).map(p => [p.id, p]));
      await db.problems.bulkPut(merged.filter(p => !local.has(p.id) || local.get(p.id).updatedAt < p.updatedAt));
      await db.problems.where('updatedAt').below(cutoff).filter(p => p.deleted).delete();
    });
    const changed = merged.length !== rlist.length || merged.some(p => rmap.get(p.id)?.updatedAt !== p.updatedAt);
    if (!changed) return;
    const w = await fetch('/api/db', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ baseRev: remote.rev, problems: merged }) });
    if (w.ok) return;
    if (w.status === 401) { location.href = '/'; throw new Error('login'); }
    if (w.status !== 409) throw new Error('저장 실패 (' + w.status + ')');
  }
  throw new Error('다른 기기에서 동시에 수정했어요. 잠시 뒤 다시 시도할게요');
}
export async function sync() {
  if (running) { again = true; return; }
  running = true; clearTimeout(retry); emit('saving');
  try {
    do { again = false; await syncOnce(); } while (again);
    emit('saved'); synced.forEach(f => f());
  } catch (e) {
    if (e.message === 'login') return;
    emit(navigator.onLine ? 'error' : 'offline', e.message);
    retry = setTimeout(sync, 15000); // 실패해도 이 기기에는 저장돼 있고, 15초 뒤 다시 시도
  } finally { running = false; }
}
export function start() {
  sync();
  setInterval(sync, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
  addEventListener('online', sync);
}