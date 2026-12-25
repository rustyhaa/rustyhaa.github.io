// 돌아올 만큼만: 규칙만. 주사위는 없다. 모든 표시는 참이다.
export const D = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
export const key = (q, r) => (q + 40) * 100 + r + 40, unkey = k => [Math.floor(k / 100) - 40, k % 100 - 40];
export const len = (q, r) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)), gap = (a, b) => len(a[0] - b[0], a[1] - b[1]);
export function rng(a) { return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const add = (c, d, n = 1) => [c[0] + D[d][0] * n, c[1] + D[d][1] * n];
// 바다마다 다른 성질
export const SEAS = [
  { name: '가까운 바다', line: '새를 따라가면 땅이 있습니다', R: 9, n: 9, water: 22, up: 3, voyages: 3, gain: 14 },
  { name: '빠른 바다', line: '물살이 셉니다. 타고 갈 길과 돌아올 길이 다릅니다', R: 11, n: 12, water: 26, up: 5, voyages: 3, gain: 14 },
  { name: '고요한 바다', line: '새가 멀리 날지 않습니다. 구름과 나뭇잎을 읽으세요', R: 11, n: 12, water: 24, up: 4, voyages: 3, gain: 16, birds: 3 },
  { name: '먼 바다', line: '땅이 드문드문 있습니다. 섬을 징검다리로 쓰세요', R: 12, n: 14, water: 26, up: 4, voyages: 3, gain: 18, sparse: 1 },
];
const NAMES = '늦잠섬 까치섬 주머니섬 조약돌섬 귤빛섬 하품섬 오래된섬 휘파람섬 첫눈섬 낮달섬 모닥불섬 엽서섬 나루섬 소금섬 반딧불섬 손차양섬 고래등섬 우산섬 외등섬 물수제비섬 책갈피섬 느린섬 솔방울섬 쉼표섬 등받이섬 보름섬 이불섬 메아리섬'.split(' ');

export function createSea(level, seed) {
  const o = SEAS[Math.min(level, SEAS.length - 1)], R0 = rng(seed * 7919 + level * 131 + 17), R = o.R;
  const cells = []; for (let q = -R; q <= R; q++) for (let r = -R; r <= R; r++) if (len(q, r) <= R) cells.push([q, r]);
  const cur = new Map(), a = R0() * 6, b = R0() * 6, c = .15 + R0() * .1, turn = R0() * 6;
  for (const [q, r] of cells) { const v = (Math.sin((q + r * .5) * c + a) + Math.cos(r * c * 1.1 + b)) * 1.5 + turn; cur.set(key(q, r), ((Math.round(v) % 6) + 6) % 6); }
  const wind = R0() * 6 | 0, great = R0() * 6 | 0, land = [];
  // 큰 땅: 지도 끝에 있다
  const tip = add([0, 0], great, R - 1), side = (great + 2) % 6; for (const i of [-1, 0, 1]) { const p = add(tip, side, i); if (len(...p) <= R) land.push(p); } land.push(...[add(tip, great)].filter(p => len(...p) <= R));
  const isl = [{ at: land[0], cells: land, type: 'great', name: '큰 땅' }], names = [...NAMES].sort(() => R0() - .5);
  let g = 0; const kinds = ['spring', 'forest', 'mount', 'forest', 'mount', 'spring'];
  while (isl.length <= o.n && g++ < 8000) {
    const p = cells[R0() * cells.length | 0], d = len(...p), i = isl.length; if (d < 3 || d > R - 1) continue; if (i === 1 && d !== (level ? 4 : 3)) continue; if (i === 2 && (d < 4 || d > 6)) continue;
    if (isl.some(q => q.cells.some(k => gap(k, p) < (o.sparse ? 4 : 3)))) continue; isl.push({ at: p, cells: [p], type: i === 1 ? 'spring' : kinds[i % 6], name: names[i] });
  }
  const s = { level, o, R, cells, cur, wind, isl, seed, home: [0, 0], ports: [[0, 0]], known: new Set(), seen: new Set(), leaf: new Set(), clouds: [], clues: [], visited: new Map(), trail: [], hold: [], cap: o.water, water: o.water, voyage: 0, pos: [0, 0], at: 'port', land: new Map(), lostN: 0, over: false };
  isl.forEach((k, i) => { k.id = i; k.state = 'hidden'; k.cells.forEach(p => s.land.set(key(...p), k)); });
  // 숲섬의 나뭇잎은 해류를 타고 내려간다
  for (const k of isl) if (k.type === 'forest') { let p = k.at; const been = new Set(); for (let i = 0; i < 7; i++) { p = add(p, cur.get(key(...p))); const h = key(...p); if (!cur.has(h) || s.land.has(h) || been.has(h) || len(...p) === 0) break; been.add(h); s.leaf.add(h); } }
  // 산섬의 구름은 바람에 두 칸 밀려 걸린다
  for (const k of isl) if (k.type === 'mount' || k.type === 'great') s.clouds.push({ at: add(k.at, wind, 2), of: k, seen: false });
  look(s, 1); return s;
}
export const stepCost = (s, from, d) => { const k = (d - s.cur.get(key(...from)) + 6) % 6; return k === 0 ? 1 : k === 3 ? s.o.up : 2; };
function look(s, n) { const out = []; for (const c of s.cells) { const g = gap(c, s.pos), k = key(...c); if (g <= n && !s.known.has(k)) { s.known.add(k); out.push(c); } } for (const c of s.clouds) if (!c.seen && gap(c.at, s.pos) <= 5) { c.seen = true; out.cloud = c; } s.seen.add(key(...s.pos)); return out; }
// 새: 아직 못 찾은 가장 가까운 섬 쪽으로 난다. 세 마리 두 칸, 두 마리 세 칸, 한 마리 네 칸
export function birds(s, p) {
  let best = null, bd = (s.o.birds || 4) + 1; for (const k of s.isl) if (k.state === 'hidden') for (const c of k.cells) { const g = gap(c, p); if (g < bd) { bd = g; best = c; } }
  if (!best || bd < 2) return null; const x = v => v[0] + v[1] / 2, y = v => v[1] * .8660254, an = Math.atan2(y(best) - y(p), x(best) - x(p));
  let d = 0, m = 9; for (let i = 0; i < 6; i++) { const e = Math.atan2(y(D[i]), x(D[i])), w = Math.abs(Math.atan2(Math.sin(an - e), Math.cos(an - e))); if (w < m - 1e-6) { m = w; d = i; } } return { n: 5 - bd, dir: d, dist: bd };
}
// 아는 바다만 지나 가장 가까운 항구까지 드는 물
export function returns(s) {
  const dst = new Map(), nx = new Map(), Q = []; for (const p of s.ports) { dst.set(key(...p), 0); Q.push([0, p]); }
  while (Q.length) { let bi = 0; for (let i = 1; i < Q.length; i++) if (Q[i][0] < Q[bi][0]) bi = i; const [c, p] = Q.splice(bi, 1)[0]; if (c > dst.get(key(...p))) continue;
    for (let d = 0; d < 6; d++) { const n = add(p, d, -1), k = key(...n); if (!s.known.has(k)) continue; const v = c + stepCost(s, n, d); if (!(dst.get(k) <= v)) { dst.set(k, v); nx.set(k, d); Q.push([v, n]); } } } return { dst, nx };
}
export function options(s, ret = returns(s)) {
  const o = []; for (let d = 0; d < 6; d++) { const n = add(s.pos, d), k = key(...n); if (!s.cur.has(k)) { o.push(null); continue; } const c = stepCost(s, s.pos, d), L = s.land.get(k); let w = s.water - c; if (L && L.state === 'hidden') w = Math.min(s.cap, w + (L.type === 'spring' ? 99 : s.o.gain || 10)); let b = ret.dst.get(k);
    if (b === undefined) b = 99; for (let e = 0; e < 6 && b > 90; e++) { const m = add(n, e); if (ret.dst.has(key(...m)) && s.cur.has(k)) b = Math.min(b, 0); }
    o.push({ d, to: n, cost: c, can: s.water >= c, left: s.water - c - b, back: b }); } return o;
}
export function sail(s) { s.at = 'sea'; s.water = s.cap; s.hold = []; s.fresh = []; s.trail = [s.pos]; s.voyage++; }
export function depart(s, port) { s.pos = port; look(s, 1); }
export function move(s, d) {
  const n = add(s.pos, d), k = key(...n), ev = []; if (s.over || !s.cur.has(k)) return null; const c = stepCost(s, s.pos, d); if (s.at === 'port') sail(s); if (c > s.water) return null;
  s.water -= c; s.pos = n; s.trail.push(n); const L = s.land.get(k); const f = look(s, 1); let far = []; s.fresh.push(...f); if (f.length) ev.push({ e: 'reveal', cells: f }); if (f.cloud) ev.push({ e: 'cloud', cloud: f.cloud });
  if (L && L.state === 'hidden') { L.state = 'held'; s.hold.push(L); const w = s.water; s.water = Math.min(s.cap, s.water + (L.type === 'spring' ? 99 : s.o.gain || 10)); ev.push({ e: 'land', isl: L, water: s.water - w }); if (L.type === 'mount' || L.type === 'great') { const g = look(s, 3); far = g; s.fresh.push(...g); ev.push({ e: 'reveal', cells: g, far: true }); } }
  for (const c of [...f, ...far]) { const I = s.land.get(key(...c)); if (I && I.state === 'hidden' && I !== L && !ev.some(e => e.e === 'sight' && e.isl === I)) ev.push({ e: 'sight', isl: I }); }
  if (s.ports.some(p => gap(p, n) === 0)) { ev.push({ e: 'home', got: [...s.hold] }); bank(s); }
  else if (![0, 1, 2, 3, 4, 5].some(e => s.cur.has(key(...add(n, e))) && stepCost(s, n, e) <= s.water)) { ev.push({ e: 'dry', lost: [...s.hold] }); dry(s); }
  return ev;
}
// 소문: 빈손으로 돌아오면 가까운 섬 하나, 마지막 항해 앞에는 큰 땅이 있을 만한 자리를 들려준다. 섬은 반드시 동그라미 안에 있다
function tell(s, empty, lost = []) {
  if (s.over) return; const near = k => Math.min(...s.ports.flatMap(p => k.cells.map(c => gap(p, c)))), add1 = k => { const c = k.cells[k.cells.length > 1 ? 1 : 0]; let at = c; for (let i = 0; i < 6; i++) { const q = add(c, (k.id * 7 + s.seed + i) % 6); if (s.cur.has(key(...q))) { at = q; break; } } s.clues.push({ at, of: k, r: 2 }); }, fresh = k => k.state === 'hidden' && !s.clues.some(c => c.of === k) && !k.cells.some(c => s.known.has(key(...c)));
  if (s.voyage === s.o.voyages - 1 && fresh(s.isl[0])) add1(s.isl[0]); if (empty) { const k = s.isl.slice(1).filter(fresh).sort((a, b) => lost.includes(a) - lost.includes(b) || near(a) - near(b))[0]; if (k) add1(k); }
}
function bank(s) { const empty = !s.hold.length; for (const k of s.hold) { k.state = 'found'; k.voyage = s.voyage; s.ports.push(k.at); if (k.type === 'forest') s.cap += 4; } s.hold = []; s.at = 'port'; s.water = s.cap; if (s.voyage >= s.o.voyages) s.over = true; tell(s, empty); }
function dry(s) { const lost = s.hold; for (const k of lost) k.state = 'hidden'; s.hold = []; for (const c of s.fresh) if (!s.ports.some(p => gap(p, c) <= 1)) s.known.delete(key(...c)); s.clouds.forEach(c => { if (!s.known.has(key(...c.at)) && !s.ports.some(p => gap(p, c.at) <= 5)) c.seen = false; }); s.lostN++; s.pos = s.trail[0]; s.at = 'port'; s.water = s.cap; if (s.voyage >= s.o.voyages) s.over = true; tell(s, true, lost); }
// 아는 바다만 지나 그 칸까지 가장 싸게 가는 길. 다른 항구에 닿으면 항해가 끝나므로 피해 간다
export function route(s, to) {
  const T = key(...to), S = key(...s.pos); if (T === S || !s.known.has(T)) return null; const stop = new Set(s.ports.map(p => key(...p))), dst = new Map([[S, 0]]), from = new Map(), Q = [[0, s.pos]];
  while (Q.length) { let bi = 0; for (let i = 1; i < Q.length; i++) if (Q[i][0] < Q[bi][0]) bi = i; const [c, p] = Q.splice(bi, 1)[0], pk = key(...p); if (c > dst.get(pk)) continue; if (pk === T) break; if (pk !== S && stop.has(pk)) continue;
    for (let d = 0; d < 6; d++) { const n = add(p, d), k = key(...n); if (!s.known.has(k)) continue; const L = s.land.get(k); if (L && L.state === 'hidden' && k !== T) continue; const v = c + stepCost(s, p, d); if (!(dst.get(k) <= v)) { dst.set(k, v); from.set(k, [d, p]); Q.push([v, n]); } } }
  if (!dst.has(T)) return null; const dirs = [], path = [to]; for (let k = T; k !== S;) { const [d, p] = from.get(k); dirs.unshift(d); path.unshift(p); k = key(...p); } return { dirs, path, cost: dst.get(T) };
}
// 떠나기 좋은 섬: 본 것만으로 고른다. 가까이에 모르는 바다가 많고, 새나 구름이 보이는 곳
export function advise(s) {
  let best = s.ports[s.ports.length - 1], bs = -1; for (const p of s.ports) { let v = 0; for (const c of s.cells) { const g = gap(c, p); if (g < 6 && !s.known.has(key(...c))) v += 1 / (g + 1); } const b = birds(s, p); if (b) v += b.n * 2; for (const c of s.clouds) if (c.seen && c.of.state === 'hidden' && gap(c.at, p) < 7) v += 4; for (const I of s.isl) if (I.state === 'hidden' && I.cells.some(q => s.known.has(key(...q)) && gap(q, p) < 8)) v += 5; for (const k of s.leaf) if (s.known.has(k) && gap(unkey(k), p) < 4) v += .4; for (const c of s.clues) if (c.of.state === 'hidden' && gap(c.at, p) < 11) v += (c.of.type === 'great' ? 14 : 9) / (gap(c.at, p) + 1); if (v > bs) { bs = v; best = p; } } return best;
}
export const found = s => s.isl.filter(k => k.state === 'found');
export const score = s => found(s).reduce((a, k) => a + (k.type === 'great' ? 3 : 1), 0);
