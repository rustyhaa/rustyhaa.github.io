import { SEAS, createSea, move, depart, found, gap, key, unkey, birds, returns, route, advise } from './sim.js';
import { createView, ANG, px } from './view.js';
import * as snd from './audio.js';
import { createCloud } from './cloud.js';
import { MAPS } from './maps.js';
const $ = q => document.querySelector(q), cv = $('#c'), view = createView(cv);
let save = { open: 0, best: {}, told: {}, mute: false, seed: 1, atlas: [], day: null };
const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } }; { const now = read('sea-map-2'), old = read('sea-map'); if (now) Object.assign(save, now); else if (old) Object.assign(save, { open: old.open || 0, mute: !!old.mute }); }
const keep = () => { try { localStorage.setItem('sea-map-2', JSON.stringify(save)); } catch { } cloud?.push(); };
// 섬마다 한 줄
const TALE = { 늦잠섬: '해가 높은데 아직 조용합니다', 까치섬: '까치가 먼저 알아보고 웁니다', 주머니섬: '움푹한 모래밭에 볕이 고여 있습니다', 조약돌섬: '걸을 때마다 자갈이 소리를 냅니다', 귤빛섬: '저녁이면 섬 전체가 귤색이 됩니다', 하품섬: '갈매기도 졸고 있습니다', 오래된섬: '바위에 누가 새긴 물고기가 있습니다', 휘파람섬: '바위틈으로 바람이 노래합니다', 첫눈섬: '하얀 모래가 눈처럼 쌓였습니다', 낮달섬: '한낮에도 달이 떠 있습니다', 모닥불섬: '누가 피웠던 불자리가 있습니다', 엽서섬: '그대로 부치고 싶은 풍경입니다', 나루섬: '배 대기 좋게 바위가 깎여 있습니다', 소금섬: '바위마다 소금꽃이 피었습니다', 반딧불섬: '풀숲에 작은 불이 켜집니다', 손차양섬: '이마에 손을 얹으면 먼 바다가 보입니다', 고래등섬: '둥근 언덕이 고래 등을 닮았습니다', 우산섬: '큰 나무 하나가 섬을 다 가립니다', 외등섬: '밤이면 바위 하나가 희미하게 빛납니다', 물수제비섬: '납작한 돌이 끝없이 많습니다', 책갈피섬: '절벽이 책장처럼 겹쳐 있습니다', 느린섬: '거북이 먼저 와 있습니다', 솔방울섬: '발밑에 솔방울이 구릅니다', 쉼표섬: '모양이 꼭 쉼표입니다', 등받이섬: '기대앉기 좋은 바위가 있습니다', 보름섬: '어디서 봐도 동그랗습니다', 이불섬: '이끼가 이불처럼 폭신합니다', 메아리섬: '부르면 세 번 대답합니다', '큰 땅': '끝이 보이지 않습니다' };
// 하던 항해 저장: 바다마다 따로, 간 방향만 적어 두고 그대로 되짚는다. x는 끝난 항해
const RULE = 3, RUNS = 'sea-runs', keyOf = r => r.day ? 'd' + r.day : String(r.lv); let run = null, runs = read(RUNS) || {}; { const old = read('sea-run'); if (old?.a?.length && old.v === RULE) runs[keyOf(old)] ??= { ...old, t: Date.now() }; try { localStorage.removeItem('sea-run'); } catch { } }
const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
const store = () => { const D = Object.keys(runs).filter(k => k[0] === 'd').sort(); for (const k of D.slice(0, -3)) delete runs[k]; try { localStorage.setItem(RUNS, JSON.stringify(runs)); } catch { } cloud?.push(); };
const jot = x => { if (!run) return; if (x !== undefined) run.a.push(x); if (!run.a.length) return; runs[keyOf(run)] = { ...run, a: [...run.a], t: Date.now() }; store(); }, forget = () => { if (!run) return; runs[keyOf(run)] = { t: Date.now(), x: 1 }; run = null; store(); };
const live = r => r && r.v === RULE && r.a?.length ? r : null, going = k => live(runs[k]), latest = () => Object.values(runs).filter(live).sort((a, b) => b.t - a.t)[0] || null;
// 그린 지도는 바다 칸마다 0과 1로 줄여 적는다
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', LAY = {}, lay = lv => LAY[lv] ??= createSea(lv, 1).cells.map(c => key(...c));
const pack = (lv, set) => { let o = ''; const c = lay(lv); for (let i = 0; i < c.length; i += 6) { let n = 0; for (let j = 0; j < 6; j++) if (set.has(c[i + j])) n |= 1 << j; o += B64[n]; } return o; }, unpack = a => a.k ? new Set(a.k) : new Set(lay(a.lv).filter((_, i) => B64.indexOf(a.b[i / 6 | 0]) >> i % 6 & 1));
const day2t = d => new Date(d / 10000 | 0, (d / 100 | 0) % 100 - 1, d % 100).getTime(), nameOf = a => `${a.lv}:${a.seed}:${a.t}`; save.atlas = save.atlas.map((a, i) => a.k ? { lv: a.lv, seed: a.seed, d: a.d, n: a.n, of: a.of, great: a.great, f: a.f, b: pack(a.lv, new Set(a.k)), t: day2t(a.d) + i } : a);
const worth = b => b.n + b.great * 3, better = (a, b) => !b || a && worth(a) > worth(b);
// 다른 기기의 기록과 합친다: 기록은 좋은 쪽, 하던 항해는 나중에 간 쪽, 지도는 모두
const cloud = createCloud({ pack: () => ({ open: save.open, best: save.best, told: save.told, seed: save.seed, day: save.day || null, atlas: save.atlas, runs }), on: ch => { sync(); if (ch && state === 'title') title(); }, join: o => {
  const now = () => JSON.stringify([save.open, save.best, save.told, save.seed, save.day, save.atlas.length, runs]), was = now(); save.open = Math.max(save.open, o.open || 0); save.seed = Math.max(save.seed, o.seed || 0); Object.assign(save.told, o.told || {}); for (const k in o.best || {}) if (better(o.best[k], save.best[k])) save.best[k] = o.best[k]; if (o.day && (!save.day || o.day.d > save.day.d || o.day.d === save.day.d && better(o.day, save.day))) save.day = o.day;
  const have = new Set(save.atlas.map(nameOf)); for (const a of o.atlas || []) if (!have.has(nameOf(a))) save.atlas.push(a); save.atlas.sort((a, b) => a.t - b.t); save.atlas = save.atlas.slice(-CAP); for (const k in o.runs || {}) if (!runs[k] || o.runs[k].t > runs[k].t) runs[k] = o.runs[k];
  if (now() === was) return false; try { localStorage.setItem('sea-map-2', JSON.stringify(save)); localStorage.setItem(RUNS, JSON.stringify(runs)); } catch { } return true; } }), CAP = 200;
const sync = () => { $('#sync').textContent = cloud.ok ? '하던 항해는 저장되고, 다른 기기에서도 이어집니다' : '하던 항해는 이 기기에 저장됩니다'; };
let plan = null, peek = false, daily = null, s, level = 0, seed = 1, busy = 0, wait = [], T = 0, state = 'title', picked = null, returning = false, clock = 0;
const after = (t, f) => wait.push({ t: T + t, f }), clear = () => { heard = 0; wait = []; returning = false; busy = 0; plan = null; peek = false; };
const show = id => { for (const e of document.querySelectorAll('.screen')) e.classList.toggle('on', e.id === id); const sea = !id; $('#top').classList.toggle('on', sea || id === 'menu'); $('#low').classList.toggle('on', sea); if (!sea) hint(''); };
let hintT; function hint(t, red) { const h = $('#hint'); if (t) h.firstChild.textContent = t; h.classList.toggle('on', !!t); h.classList.toggle('red', !!red); }
const once = (k, t) => { if (save.told[k]) return false; save.told[k] = 1; keep(); hint(t); return true; };

// 첫 화면: 뒤에는 내가 마지막으로 그린 지도가 깔린다
const mark = b => `섬 ${b.n}/${b.of}${b.great ? ' · 큰 땅' : ''}`;
function cell(name, sub, cls, f) { const b = document.createElement('button'), t = document.createElement('span'); b.append(name, t); t.textContent = sub; b.className = cls || ''; b.onclick = () => { snd.start(); snd.tap(); f(); }; $('#seas').append(b); }
// 미리 돌려 보고 고른 지도만 쓴다. 새 지도와 날마다 나오는 지도는 서로 겹치지 않는다
const DAYS = 97, fresh = lv => { const n = MAPS[lv].length - DAYS; return MAPS[lv][DAYS + save.seed++ % n]; }, daySeed = (lv, d) => MAPS[lv][Math.round(day2t(d) / 864e5) % DAYS];
const nth = r => { const t = createSea(r.lv, r.seed); for (const x of r.a) Array.isArray(x) ? depart(t, x) : move(t, x); return `${Math.min(3, t.at === 'sea' ? t.voyage : t.voyage + 1)}번째 항해`; };
const start = lv => { begin(lv, save.best[lv] ? fresh(lv) : FIRST[lv]); keep(); };
function title() { clear(); state = 'title'; run = null; $('#seas').textContent = ''; const R = latest(); if (R) cell('이어서 하기', `${R.day ? '오늘의 바다' : SEAS[R.lv].name}, ${nth(R)}`, 'wide new', () => resume(R));
  SEAS.forEach((o, i) => { if (i > save.open) return; const best = save.best[i], r = going(String(i)); cell(o.name, r ? `${nth(r)} 중` : best ? mark(best) : '새 지도', i === save.open && !best && !R ? 'new' : '', () => r ? resume(r) : start(i)); });
  if (save.open) { const d = today(), r = going('d' + d), lv = r ? r.lv : d % (save.best[3] ? 4 : save.open), b = save.day?.d === d ? save.day : null; cell('오늘의 바다', r ? `${nth(r)} 중` : b ? mark(b) : `${SEAS[lv].name}, 하루에 한 장`, 'wide', () => r ? resume(r) : begin(b?.lv ?? lv, b?.seed ?? daySeed(lv, d), d)); }
  $('#seas').classList.toggle('two', save.open > 0 || !!R); $('#batlas').hidden = !save.atlas.length; const a = save.atlas[save.atlas.length - 1]; if (a) load(a); else { s = createSea(0, 77); s.isl.forEach(I => I.state = 'found'); for (const c of s.cells) if (gap(c, [0, 0]) < 3 || s.isl.some(I => I.cells.some(p => gap(p, c) <= 2))) s.known.add(key(...c)); s.leaf.clear(); view.begin(s); } pads(); view.mode('title'); view.snap(); snd.mood('title'); show('title'); }
// 그려 둔 지도 꺼내 보기
function load(a) { s = createSea(a.lv, a.seed); s.known = unpack(a); s.isl.forEach(I => { if (a.f.includes(I.id)) I.state = 'found'; }); s.leaf.clear(); view.begin(s); }
let page = 0; function atlas(i) { page = Math.max(0, Math.min(save.atlas.length - 1, i)); const a = save.atlas[page]; clear(); state = 'atlas';  $('#atlas h2').textContent = SEAS[a.lv].name; $('#atlas p').textContent = `${mark(a)} · ${String(a.d).slice(4, 6) * 1}월 ${String(a.d).slice(6) * 1}일에 그림`; $('#ap').disabled = page === 0; $('#an').disabled = page === save.atlas.length - 1; load(a); pads(); view.reveal(.8); view.mode('end'); view.snap(); show('atlas'); }
const FIRST = [44, 73, 29, 21];                              // 처음 만나는 바다는 고른 지도: 큰 땅이 마지막 항해에 나온다
function setup(lv, sd, day) { clear(); level = lv; seed = sd; daily = day || null; s = createSea(lv, sd); s.isl.forEach(I => { if (I.type === 'forest') { I.leafs = new Set(); let p = I.at; for (let i = 0; i < 7; i++) { const d = s.cur.get(key(...p)); p = [p[0] + [1, 1, 0, -1, -1, 0][d], p[1] + [0, -1, -1, 0, 1, 1][d]]; const h = key(...p); if (!s.leaf.has(h) || I.leafs.has(h)) break; I.leafs.add(h); } } }); $('#sname').textContent = day ? '오늘의 바다' : SEAS[lv].name; }
function begin(lv, sd, day) { setup(lv, sd, day); run = { v: RULE, lv, seed: sd, day: day || 0, a: [] }; view.begin(s); view.reveal(0); state = 'sea'; pads(); view.mode('sail'); view.snap(); sea(true); }
function resume(r) { run = { ...r, a: [...r.a] }; setup(r.lv, r.seed, r.day); let docked = false; for (const x of r.a) { if (Array.isArray(x)) { depart(s, x); docked = false; } else { const ev = move(s, x); if (!ev) break; docked = ev.some(e => e.e === 'home' || e.e === 'dry'); } } view.begin(s); view.reveal(0); jot();
  if (s.over) { end(); view.snap(); } else if (docked) { picked = advise(s); view.place(s.pos); port('다시 바다 앞입니다', '그린 바다는 그대로 있습니다'); view.snap(); } else { state = 'sea'; pads(); view.mode('sail'); view.snap(); sea(); } }
function sea(first) { state = 'sea'; peek = false; pads(); show(null); view.mode('sail'); hud(); snd.mood('sail'); feel(); if (first && level === 0 && !save.told.move) hint('옆 칸을 누르면 그리로 갑니다. 숫자는 드는 물입니다'); else if (first) { hint(SEAS[level].line); after(5, () => s.at === 'port' && hint('')); } }
function feel() { const n = s.hold.length; snd.heat(Math.min(1, .15 + n * .28 + (birds(s, s.pos)?.n || 0) * .08), s.at === 'sea' && s.water - s.back < 0 ? 1 : 0); }
function hud() { view.refresh(); const n = s.o.voyages, back = s.at === 'sea' ? s.back : 0, free = s.water - back, low = free < 0; const d = $('#dots'); d.textContent = ''; const cur = s.at === 'sea' ? s.voyage : s.voyage + 1; for (let i = 1; i <= n; i++) { const e = document.createElement('i'); e.className = i < cur ? 'x' : i === cur ? 'now' : ''; d.append(e); } d.setAttribute('aria-label', `항해 ${Math.min(cur, n)}번째, 모두 ${n}번`);
  $('#wb').textContent = back; $('#wf').textContent = low ? `${-free} 모자람` : free; $('#wt').classList.toggle('red', low); const G = $('#g'); G.classList.toggle('red', low); G.style.setProperty('--n', s.cap); G.querySelector('.w').style.width = s.water / s.cap * 100 + '%'; G.querySelector('.b').style.width = Math.min(back, s.water) / s.cap * 100 + '%'; $('#back').disabled = s.at !== 'sea' || low; }

function step(d) {
  if (state !== 'sea' || busy > T) return false; const auto = returning || !!plan?.go; look(false); const o = view.opt[d]; if (!o) return false; if (!o.can) { hint('그쪽으로 갈 물이 없습니다', 1); snd.warn(); return false; }
  const from = s.pos, before = new Set(s.known), wasLeft = s.at === 'sea' ? s.water - s.back : 99, ev = move(s, d); if (!ev) return false; jot(d); save.told.move = 1; view.go(from, d, o.cost, auto); snd.step(o.cost); busy = T + (.26 + o.cost * .075) * (auto ? .5 : 1); if (!auto) hint('');
  let ended = false, talk = false;
  for (const e of ev) {
    if (e.e === 'reveal') view.bloom(e.cells, e.far);
    if (e.e === 'land') { const I = e.isl; after(.3, () => { view.land(I); snd.land(I.type === 'great'); if (I.type === 'great') { snd.mood('gold'); after(16, () => state === 'sea' && snd.mood('sail')); } }); busy += I.type === 'great' ? 1.1 : .35; talk = true;
      const w = { spring: '샘물로 물통을 가득 채웠습니다', forest: `물 ${e.water}. 무사히 돌아가면 물통이 커집니다`, mount: `물 ${e.water}. 산에 올라 멀리까지 봤습니다`, great: '큰 땅입니다! 이제 돌아가야 지도에 남습니다' }[I.type], back = wasLeft < 0; after(.5, () => { const ok = s.at === 'sea' && s.water - s.back >= 0; hint(back && ok ? `${I.name}. 살았습니다. 돌아갈 물이 다시 생겼습니다` : I.type === 'great' ? w : `${I.name}. ${TALE[I.name]}\n${w}`); if (back && ok) snd.saved(); }); }
    if (e.e === 'sight') { const I = e.isl; after(.35, () => { view.sight(I); snd.sight(); }); if (!talk && !returning) talk = once('sight', `섬이 보입니다. 내리면 물을 ${s.o.gain} 채웁니다`); }
    if (e.e === 'cloud' && !talk && !returning) talk = once('cloud', '산에 걸렸던 구름입니다. 꼬리 끝에 산이 있습니다');
    if (e.e === 'home') { ended = true; const got = e.got; after(.45, () => home(got)); }
    if (e.e === 'dry') { ended = true; const lost = e.lost, gone = s.cells.filter(c => (before.has(key(...c)) || gap(c, view.last) < 2) && !s.known.has(key(...c))); after(.6, () => dry(lost, gone)); }
  }
  if (ended) { state = 'done'; hud2(); return true; }
  hud(); feel(); const b = birds(s, s.pos); if (b && !returning) after(.35, () => snd.bird(b.n)); const free = s.water - s.back; if (plan?.go && (talk || (free < 0 && wasLeft >= 0) || (b && !save.told.bird))) plan = null;
  if (!talk && !auto || free < 0 && wasLeft >= 0) {
    if (free < 0 && wasLeft >= 0) { hint('이제 섬을 찾지 못하면 돌아갈 수 없습니다', 1); snd.warn(); }
    else if (free >= 0 && free <= 2 && wasLeft > 2) { save.told.edge ? hint('돌아갈 물만 남았습니다', 1) : (once('edge', ''), hint('돌아갈 물만 남았습니다. 돌아가거나, 더 가거나', 1)); snd.warn(); }
    else if (b && !save.told.bird) once('bird', `새는 땅 쪽으로 납니다. ${['', '한 마리면 네 칸', '두 마리면 세 칸', '세 마리면 두 칸'][b.n]} 앞입니다`);
    else if (o.cost >= 3 && !save.told.up) once('up', `물살을 거스르면 ${o.cost}, 타고 가면 1이 듭니다`);
    else if ([...s.leaf].some(h => gap(s.pos, [Math.floor(h / 100) - 40, h % 100 - 40]) <= 1) && !save.told.leaf) once('leaf', '나뭇잎은 숲에서 떠내려옵니다. 물살을 거슬러 가면 숲이 있습니다');
    else if (s.trail.length === 4) once('back', '붉은 점선이 돌아갈 길입니다. 아래에서 남는 물을 보세요');
  }
  return true;
}
function hud2() { view.refresh(); $('#back').disabled = true; }
function goBack() { if (state !== 'sea' || s.at !== 'sea') return; plan = null; view.route(null); returning = true; hint(''); const tick = () => { if (!returning || state !== 'sea') return; const d = nextHome(); if (d === undefined || !step(d)) { returning = false; return; } after(Math.max(.01, busy - T + .02), tick); }; tick(); }
// 아는 바다를 멀리 누르면 길과 드는 물을 먼저 보여 주고, 한 번 더 누르면 그대로 간다
function propose(r) { plan = r; plan.bad = r.cost > s.water; view.route(plan); snd.tap(); hint(plan.bad ? `거기까지 물 ${r.cost}이 듭니다. 모자랍니다` : `거기까지 물 ${r.cost}. 한 번 더 누르면 갑니다`, plan.bad); }
function follow() { if (!plan || plan.bad) return; plan.go = true; view.route(null); hint(''); const tick = () => { if (!plan?.go || state !== 'sea') return; if (!plan.dirs.length) { plan = null; hud(); return; } if (!step(plan.dirs.shift())) { plan = null; return; } after(Math.max(.01, busy - T + .02), tick); }; tick(); }
function drop() { if (plan) { plan = null; view.route(null); hint(''); } }
function look(v) { if (peek === v) return; peek = v; $('#bmap').setAttribute('aria-pressed', v); view.mode(v ? 'map' : 'sail'); if (v) { drop(); hint(''); } }
const nextHome = () => returns(s).nx.get(key(...s.pos));

function home(got) { plan = null; returning = false; view.home(s.pos); snd.home(got.length); snd.stamp(); snd.heat(.5); const n = got.length, big = got.some(I => I.type === 'great'), f = got.filter(I => I.type === 'forest').length;
  picked = advise(s); const msg = n ? big ? '큰 땅을 지도에 올렸습니다' : `섬 ${n}개를 지도에 올렸습니다` : '무사히 돌아왔습니다', sub = f ? `물통이 ${s.cap}으로 커졌습니다` : n ? '새 섬에서도 떠날 수 있습니다' : '그린 바다는 그대로 남습니다'; after(.7, () => s.over ? end() : port(msg, sub)); }
function dry(lost, gone) { returning = false; plan = null; snd.parched(); view.repaint(); view.drain(gone); hint('물이 떨어졌습니다', 1); after(1.3, () => { view.place(s.pos); picked = advise(s); view.refresh(); }); after(1.5, () => s.over ? end() : port('겨우 살아 돌아왔습니다', lost.length ? `이번에 찾은 섬 ${lost.length}개는 지도에 남지 않았습니다` : '이번에 본 바다는 지도에 남지 않았습니다', lost.length)); }
let heard = 0; function port(t, sub, n = 0) { state = 'port'; const c = s.clues.slice(heard); heard = s.clues.length; if (c.length) { const G = c.some(q => q.of.type === 'great'); sub = (n ? `찾은 섬 ${n}개는 지도에 남지 않았습니다. ` : '') + (G ? '큰 땅이 있다는 자리를 들었습니다. 붉은 동그라미 안입니다' : `${n ? '대신 어부가 다른' : '어부가'} 섬 자리를 일러 줬습니다. 붉은 동그라미 안입니다`); if (state) snd.sight(); } $('#port h2').textContent = t; const left = s.o.voyages - s.voyage; $('#port p').textContent = `${sub}. ${s.ports.length > 1 ? '떠날 섬을 고르세요. ' : ''}${left === 1 ? '마지막 항해입니다' : `남은 항해 ${left}번`}`; pads(); view.pick(picked); view.mode('port'); show('port'); hud(); snd.mood('port'); }
function sail() { if (state !== 'port') return; const before = new Set(s.known); depart(s, picked); jot(picked); const add = s.cells.filter(c => s.known.has(key(...c)) && !before.has(key(...c))); view.bloom(add); view.place(s.pos); snd.tap(); sea(); }
function end() { state = 'end'; forget(); const f = found(s), n = f.filter(I => I.type !== 'great').length, of = s.isl.length - 1, great = s.isl[0].state === 'found', r = { n, of, great: great ? 1 : 0 };
  let opened = false, record = false;
  if (daily) { if (!save.day || daily > save.day.d || daily === save.day.d && better(r, save.day)) save.day = { d: daily, lv: level, seed, ...r }; } else { const b = save.best[level]; record = !!b && worth(r) > worth(b); if (!b || record) save.best[level] = r; opened = !b && level < SEAS.length - 1; if (opened) save.open = Math.max(save.open, level + 1); }
  save.atlas.push({ lv: level, seed, d: today(), ...r, f: f.map(I => I.id), b: pack(level, s.known), t: Date.now() }); if (save.atlas.length > CAP) save.atlas.shift(); keep();
  $('#end h2').textContent = great && n === of ? '빠짐없이 그린 지도' : great ? '큰 땅까지 그린 지도' : `${SEAS[level].name} 지도`; $('#end p').textContent = `섬 ${n}/${of}${great ? ' · 큰 땅' : ''}${record ? ' · 새 기록' : ''}${n < of || !great ? '\n점선은 못 찾은 땅입니다' : ''}`;
  pads(); view.mode('end'); show('end'); snd.mood(great ? 'gold' : 'port'); const t0 = T; (function fade() { view.reveal(Math.min(1, Math.max(0, (T - t0 - 1.4) / 1.5))); if (T - t0 < 3 && state === 'end') after(.03, fade); })();
  const nx = $('#next'); nx.textContent = opened ? `다음: ${SEAS[level + 1].name}` : daily ? '첫 화면으로' : '새 지도 그리기'; nx.onclick = () => { snd.tap(); opened ? begin(level + 1, FIRST[level + 1]) : daily ? title() : start(level); }; $('#list').hidden = !!daily; }

// 누르기
function tap(x, y) { const [wx, wy] = view.toWorld(x, y);
  if (state === 'port') { let b = null, bd = 90 / view.cam.z * .8; for (const p of s.ports) { const X = 40 * 1.7320508 * (p[0] + p[1] / 2), Y = 60 * p[1], d = Math.hypot(X - wx, Y - wy); if (d < bd) { bd = d; b = p; } } if (b) { picked = b; view.pick(b); snd.tap(); } return; }
  const hex = cellOf(wx, wy); if (state === 'end' || state === 'atlas') { let b = null, bd = 34 / view.cam.z; for (const I of s.isl) if (I.state === 'found') { const [X, Y] = px(...I.at), d = Math.hypot(X - wx, Y - wy); if (d < bd) { bd = d; b = I; } } if (b) { hint(`${b.name}. ${TALE[b.name]}`); snd.tap(); clearTimeout(tapT); tapT = setTimeout(() => (state === 'end' || state === 'atlas') && hint(''), 3200); } return; }
  if (returning || plan?.go) { returning = false; plan = null; return; } if (state !== 'sea') return;
  if (peek) { const r = s.known.has(key(...hex)) && gap(hex, s.pos) > 0 ? route(s, hex) : null; look(false); if (r) propose(r); return; }
  if (plan) { const to = plan.path[plan.path.length - 1]; if (gap(to, hex) === 0 && !plan.bad) { follow(); return; } drop(); if (gap(hex, s.pos) > 1) { const r = route(s, hex); if (r) propose(r); } if (gap(hex, s.pos) !== 1) return; }
  const far = gap(hex, s.pos); if (far === 0) return; if (far > 1) { const r = route(s, hex); if (r) { propose(r); return; } }
  const dx = wx - view.ship.x, dy = wy - view.ship.y, a = Math.atan2(dy, dx); let d = 0, m = 9; ANG.forEach((e, i) => { const w = Math.abs(Math.atan2(Math.sin(a - e), Math.cos(a - e))); if (w < m) { m = w; d = i; } }); step(d); }
let tapT; const cellOf = (x, y) => { const r = y / 60, q = x / (40 * 1.7320508) - r / 2; let a = Math.round(q), b = Math.round(r), c = Math.round(-q - r); const A = Math.abs(a - q), B = Math.abs(b - r), C2 = Math.abs(c + q + r); if (A > B && A > C2) a = -b - c; else if (B > C2) b = -a - c; return [a, b]; };
cv.addEventListener('pointerdown', e => { snd.start(); tap(e.clientX, e.clientY); }); $('#port').addEventListener('pointerdown', e => { if (!e.target.closest('button')) tap(e.clientX, e.clientY); });
addEventListener('keydown', e => { const k = { d: 0, e: 1, w: 2, a: 3, s: 4, x: 5, ArrowRight: 0, ArrowLeft: 3 }[e.key]; if (k !== undefined && state === 'sea') { snd.start(); step(k); } if (e.key === 'r') goBack(); if (e.key === 'm') $('#bmap').click(); });
$('#bmap').onclick = () => { if (state !== 'sea' || busy > T || returning || plan?.go) return; snd.tap(); look(!peek); }; $('#batlas').onclick = () => { snd.start(); snd.tap(); atlas(save.atlas.length - 1); }; $('#ap').onclick = () => { snd.tap(); atlas(page - 1); }; $('#an').onclick = () => { snd.tap(); atlas(page + 1); }; $('#ac').onclick = () => { snd.tap(); title(); };
$('#back').onclick = () => { returning ? returning = false : goBack(); }; $('#sail').onclick = sail; $('#list').onclick = () => { snd.tap(); title(); };
let prev; $('#bmenu').onclick = () => { if (state === 'done') return; if (state === 'menu') return; prev = state; returning = false; if (prev === 'sea') look(false); drop(); state = 'menu'; sync(); $('#anew').textContent = daily || !save.best[level] ? '이 바다 처음부터' : '새 지도로 시작'; show('menu'); snd.tap(); }; $('#anew').onclick = () => { snd.tap(); daily ? begin(level, seed, daily) : start(level); }; $('#resume').onclick = () => { state = prev; show(prev === 'sea' ? null : prev); }; $('#quit').onclick = () => { snd.tap(); title(); };
$('#mute').onclick = () => { save.mute = !save.mute; keep(); mute(); }; function mute() { snd.mute(save.mute); $('#mute .w').style.display = save.mute ? 'none' : ''; } mute();
document.addEventListener('visibilitychange', () => snd.suspend(document.hidden));

let last = 0;
function pads() { const P = view.pad, wide = innerHeight < 560, card = state === 'title' || state === 'end' || state === 'atlas' || state === 'port'; P.l = 0;
  if (wide) { P.t = card ? 8 : 44; P.b = card ? 8 : 70; if (card) P.l = innerWidth * .44; return; } P.t = card ? $(`#${state} p`).getBoundingClientRect().bottom + 6 : 60; P.b = card ? innerHeight - $(`#${state} .foot`).getBoundingClientRect().top + 6 : 110; }
pads(); addEventListener('resize', () => { pads(); view.size(); });
function update(dt) { T += dt; for (let i = 0; i < wait.length; i++) if (wait[i].t <= T) { const w = wait.splice(i--, 1)[0]; w.f(); i = -1; } }
function loop(t) { requestAnimationFrame(loop); if (view.quiet && t - last < 30) return; const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; if (state !== 'menu') update(dt); view.frame(dt); }
document.fonts.load('700 16px "Game Sans KR"').finally(() => { title(); requestAnimationFrame(loop); snd.warm(); });
window.game = { get s() { return s; }, get state() { return state; }, get plan() { return plan; }, get T() { return T; }, step, tap, title, view, update, begin, save, goBack, snd, cloud, get runs() { return runs; } };
