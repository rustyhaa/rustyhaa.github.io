// 책사: 규칙만. 운은 없다. 적은 이미 내린 명령대로 움직인다.
export const W = 7, H = 8, DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const at = (x, y) => y * W + x, inB = (x, y) => x >= 0 && y >= 0 && x < W && y < H, X = i => i % W, Y = i => i / W | 0;
export const KIND = { foot: { move: 1, hp: 1 }, horse: { move: 2, hp: 1 }, chief: { move: 1, hp: 2 }, drum: { move: 1, hp: 1 } };
export const TRICKS = {
  fire: { name: '화공', text: '마른 풀, 숲, 배에 불을 놓습니다. 불은 바람 앞 세 칸으로 번집니다.' },
  bait: { name: '유인', text: '깃발을 세웁니다. 세 칸 안의 적이 명령을 버리고 달려옵니다.' },
  rock: { name: '낙석', text: '산 옆 칸에 바위를 떨어뜨립니다. 적을 치고 길을 막습니다.' },
  flood: { name: '수공', text: '둑을 터뜨립니다. 이번 턴 강에 있거나 들어서는 적이 휩쓸립니다.' },
  stall: { name: '허세', text: '빈 성문을 엽니다. 고른 칸과 둘레의 적이 한 턴 멈춥니다.' },
  wind: { name: '동남풍', text: '바람의 방향을 바꿉니다.' },
};
const burns = c => c === 'g' || c === 'f' || c === 's', solid = c => c === 'm' || c === 'b' || c === 'w', CAP = 14;
export function create(L) {
  const g = L.map.join('').split(''), s = { L, turn: 1, g, fire: new Int8Array(W * H), flood: 0, wind: L.wind, bait: null, units: [], uses: { ...L.uses }, camp: L.camp, hp: 3, over: null, id: 0, killed: 0, total: L.foes.length, due: L.foes.filter(f => f[3] > 1) };
  L.foes.filter(f => f[3] === 1).forEach(f => join(s, f)); plan(s); return s;
}
function join(s, f) { s.units.push({ id: ++s.id, kind: f[0], p: at(f[1], f[2]), hp: KIND[f[0]].hp, plan: [], stun: 0 }); }
export const clone = s => ({ ...s, g: s.g.slice(), fire: s.fire.slice(), units: s.units.map(u => ({ ...u, plan: u.plan.slice() })), uses: { ...s.uses }, bait: s.bait && { ...s.bait }, due: s.due.slice() });
// 불과 산을 피해 걷는 거리. 바위로 다 막혔으면 바위를 부수고 간다
export function field(s, goal, smash) { const d = new Int16Array(W * H).fill(999), q = [goal]; d[goal] = 0; for (let h = 0; h < q.length; h++) { const p = q[h]; for (const [dx, dy] of DIR) { const x = X(p) + dx, y = Y(p) + dy; if (!inB(x, y)) continue; const n = at(x, y); if (d[n] < 999 || (solid(s.g[n]) && !(smash && s.g[n] === 'b')) || s.fire[n]) continue; d[n] = d[p] + 1; q.push(n); } } return d; }
const near = (a, b) => Math.abs(X(a) - X(b)) + Math.abs(Y(a) - Y(b));
function order(s, u, goal, F) {
  const drum = s.units.some(v => v !== u && v.kind === 'drum' && v.hp > 0 && near(v.p, u.p) <= 2), n = KIND[u.kind].move + (drum ? 1 : 0); let p = u.p; u.plan = []; u.fast = drum;
  for (let i = 0; i < n && p !== goal; i++) { let b = p, bd = F[p]; for (const [dx, dy] of [DIR[2], DIR[1], DIR[3], DIR[0]]) { const x = X(p) + dx, y = Y(p) + dy; if (inB(x, y) && F[at(x, y)] < bd) { bd = F[at(x, y)]; b = at(x, y); } } if (b === p) break; p = b; u.plan.push(p); }
}
export function plan(s) { const C = field(s, s.camp), C2 = field(s, s.camp, 1), B = s.bait && field(s, s.bait.p); for (const u of s.units) { u.lured = !!(B && near(u.p, s.bait.p) <= 3 && B[u.p] < 999); order(s, u, u.lured ? s.bait.p : s.camp, u.lured ? B : C[u.p] < 999 ? C : C2); } }
export function legal(s, k, p) {
  if (k === 'pass') return true; if (!(s.uses[k] > 0) || s.over) return false; if (k === 'flood') return s.g.includes('r'); if (k === 'wind') return p >= 0 && p < 4 && p !== s.wind; if (p === s.camp) return false; const c = s.g[p], u = s.units.some(q => q.p === p);
  if (k === 'fire') return burns(c) && !s.fire[p]; if (k === 'bait') return !solid(c) && !u && !s.fire[p];
  if (k === 'rock') return !solid(c) && DIR.some(([a, b]) => inB(X(p) + a, Y(p) + b) && s.g[at(X(p) + a, Y(p) + b)] === 'm'); if (k === 'stall') return s.units.some(q => Math.abs(X(q.p) - X(p)) < 2 && Math.abs(Y(q.p) - Y(p)) < 2); return false;
}
export function act(s, k, p) {
  const ev = [], hit = (u, how, n = 1) => { u.hp -= n; ev.push({ e: u.hp > 0 ? 'hurt' : 'die', id: u.id, p: u.p, how }); if (u.hp <= 0) s.killed++; }, live = () => s.units.filter(u => u.hp > 0);
  const ignite = q => { if (!burns(s.g[q]) || s.fire[q]) return false; s.fire[q] = s.g[q] === 'g' ? 2 : 3; ev.push({ e: 'fire', p: q }); live().forEach(u => u.p === q && hit(u, 'fire')); return true; };
  if (k !== 'pass') s.uses[k]--; ev.push({ e: 'trick', k, p });
  if (k === 'fire') ignite(p);
  if (k === 'wind') s.wind = p;
  if (k === 'bait') { s.bait = { p, t: 2 }; plan(s); ev.push({ e: 'plan' }); }
  if (k === 'rock') { live().forEach(u => u.p === p && hit(u, 'rock')); if (!live().some(u => u.p === p)) { s.g[p] = 'b'; s.fire[p] = 0; } }
  if (k === 'flood') { s.flood = 1; live().forEach(u => s.g[u.p] === 'r' && hit(u, 'flood', 2)); ev.push({ e: 'flood' }); }
  if (k === 'stall') live().forEach(u => { if (Math.abs(X(u.p) - X(p)) < 2 && Math.abs(Y(u.p) - Y(p)) < 2) { u.plan = []; u.stun = 1; ev.push({ e: 'stun', id: u.id }); } });
  // 불은 바람 앞 세 칸으로
  const [wx, wy] = DIR[s.wind], src = []; for (let i = 0; i < W * H; i++) if (s.fire[i]) src.push(i); ev.push({ e: 'spread' });
  for (const i of src) for (const t of [-1, 0, 1]) { const x = X(i) + wx + (wy ? t : 0), y = Y(i) + wy + (wx ? t : 0); if (inB(x, y) && at(x, y) !== s.camp) ignite(at(x, y)); }
  ev.push({ e: 'march', plans: s.units.filter(u => u.hp > 0).map(u => ({ id: u.id, p: u.p, plan: u.plan.slice(), lured: u.lured })) });
  for (const u of live().sort((a, b) => near(a.p, s.camp) - near(b.p, s.camp) || a.id - b.id)) for (const q of u.plan) {
    if (s.g[q] === 'b') { s.g[q] = '.'; ev.push({ e: 'smash', id: u.id, p: q }); break; }
    if (solid(s.g[q]) || live().some(v => v !== u && v.p === q)) { ev.push({ e: 'stop', id: u.id, p: q }); break; }
    ev.push({ e: 'step', id: u.id, from: u.p, p: q }); u.p = q; if (s.fire[q]) { hit(u, 'fire'); if (u.hp <= 0) break; } if (s.flood && s.g[q] === 'r') { hit(u, 'flood', 2); break; }
    if (s.bait && q === s.bait.p) { s.bait.t = 0; ev.push({ e: 'taken', p: q }); break; } if (q === s.camp) { u.hp = 0; s.hp = Math.max(0, s.hp - 1); ev.push({ e: 'camp', id: u.id }); break; }
  }
  s.units = live(); s.units.forEach(u => u.stun = 0); s.flood = 0; for (let i = 0; i < W * H; i++) if (s.fire[i] && !--s.fire[i]) { s.g[i] = s.g[i] === 's' ? 'w' : '.'; ev.push({ e: 'ash', p: i }); s.units.forEach(u => { if (u.p === i && s.g[i] === 'w') { hit(u, 'flood', 2); } }); }
  s.units = live(); if (s.bait && --s.bait.t <= 0) { s.bait = null; ev.push({ e: 'baitEnd' }); } s.turn++;
  // 뒤따르는 적: 들어올 칸이 차 있거나 불타면 기다렸다가 들어온다
  s.due = s.due.filter(f => { const p = at(f[1], f[2]); if (f[3] > s.turn || s.fire[p] || solid(s.g[p]) || s.units.some(u => u.p === p)) return true; join(s, f); ev.push({ e: 'join', id: s.id, p }); return false; });
  if (s.hp <= 0) s.over = 'lost'; else if (s.turn > CAP || (!s.units.length && !s.due.length)) s.over = 'won'; plan(s); if (s.over) ev.push({ e: 'over', r: s.over }); return ev;
}
