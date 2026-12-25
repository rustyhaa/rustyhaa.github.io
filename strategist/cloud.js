// 기기를 바꿔도 이어지게 한다. 기록을 본인만 읽을 수 있는 자리에도 함께 둔다.
// 그 자리를 쓸 수 없으면 아무 일도 하지 않고, 기록은 이 기기에만 남는다.
// pack(): 지금 기록 전체, join(남의 기록): 합치고 달라졌으면 true
export function createCloud({ pack, join, on }) {
  let ref = null, ready = false, busy = false, timer = 0, sent = '';
  const sort = v => Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => [k, sort(v[k])])) : v, same = o => JSON.stringify(sort(o)), stop = () => { ref = null; api.ok = false; on?.(); };
  const push = (wait = 1500) => { if (!ref || !ready) return; clearTimeout(timer); timer = setTimeout(flush, wait); };
  async function flush(again) {
    clearTimeout(timer); if (!ref || !ready) return; if (busy) { push(); return; } const o = pack(), j = same(o); if (j === sent) return; busy = true;
    try { await ref.set(JSON.parse(j)); sent = j; } catch (e) { if (e?.code === 'unavailable' || e?.code === 'resource_exhausted') { if (!again) setTimeout(() => flush(1), 2000 + Math.random() * 3000); } else stop(); }
    busy = false; if (ref && !again && same(pack()) !== sent && sent === j) push();
  }
  const api = { ok: false, push, flush };
  (async () => {
    try {
      const C = globalThis.claude; if (!C?.use) return; const [db, user] = await Promise.all([C.use('db'), C.use('user')]), id = await user?.id(); if (!db || !id) return;
      ref = db.doc(`data/users/${id}/save`);
      ref.onSnapshot(s => {
        if (s.metadata.fromCache || s.metadata.hasPendingWrites) return; const o = s.exists ? JSON.parse(same(s.data())) : null, first = !ready; ready = true; api.ok = true; let changed = false; if (o) { sent = same(o); changed = join(o); }
        if (first) push(300); if (first || changed) on?.(changed);
      }, stop);
    } catch { stop(); }
  })();
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  return api;
}
