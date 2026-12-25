// 모든 소리를 그 자리에서 만든다. 녹음 파일은 없다.
let C, master, dry, wet, music, sea, wind, hum, timer, nextT = 0, beat = 0, muted = false;
const st = { mood: 'title', heat: 0, danger: 0 }, queue = [];
const hz = m => 440 * 2 ** ((m - 69) / 12), rnd = (a, b) => a + Math.random() * (b - a);
const SR = 32000, raw = {}, bufs = {};
const LEVEL = 1.2;

// ---- 악기: 배음을 쌓아 한 음씩 미리 만든다
const VOICES = {
  piano: { len: 4.6, parts: f => Math.min(12, Math.floor(7000 / f)), ratio: k => k * Math.sqrt(1 + .0004 * k * k), amp: k => k ** -1.4 * (k === 1 ? 1 : .8) * (k % 7 ? 1 : .3), dec: (k, m) => (.85 + k * .5) * (m / 62) ** 1.4, thump: .16, twin: .5 },
  bell: { len: 3.4, parts: () => 4, ratio: k => [0, 1, 3.01, 6.2, 9.4][k], amp: k => [0, 1, .22, .09, .03][k], dec: (k, m) => [0, 1.5, 3.2, 6, 9][k] * (m / 80), thump: .02, twin: .25 },
};
function render(v, m) {
  const V = VOICES[v], n = SR * V.len | 0, d = new Float32Array(n), f = hz(m), P = V.parts(f);
  for (let k = 1; k <= P; k++) { if (f * V.ratio(k) > SR * .45) break;
    const w = 2 * Math.PI * f * V.ratio(k) / SR, dec = Math.exp(-V.dec(k, m) / SR);
    for (const [ww, a, ph] of [[w, V.amp(k), k * 1.7], [w * 1.0005, V.amp(k) * V.twin, .4]]) {
      let y1 = a * Math.sin(ph - ww) / dec, y0 = a * Math.sin(ph); const c = 2 * Math.cos(ww) * dec, e = dec * dec;
      for (let i = 0; i < n; i++) { d[i] += y0; const y = c * y0 - e * y1; y1 = y0; y0 = y; }
    }
  }
  let lp = 0; for (let i = 0; i < n; i++) { const t = i / SR; lp += (rnd(-1, 1) - lp) * .14; d[i] = (d[i] * .3 + lp * V.thump * Math.exp(-t * 60)) * Math.min(1, t * 260) * Math.min(1, (V.len - t) * 2.5); }
  return d;
}
const buf = (v, m) => { const k = v + m; if (!bufs[k]) { const d = raw[k] ??= render(v, m); bufs[k] = C.createBuffer(1, d.length, SR); bufs[k].copyToChannel(d, 0); } return bufs[k]; };
export function warm() { const L = [];  for (let m = 40; m <= 96; m += 4) L.push(['pluck', m]); const go = () => { const q = L.shift(); if (!q) return; raw[q[0] + q[1]] ??= render(...q); setTimeout(go, 45); }; go(); }

export function note(m, vol = .3, when = 0, { pan = 0, v = 'piano', wetOnly = 0, bus = music, bright = 1 } = {}) {
  if (!C) return; const base = Math.round(m / 4) * 4, s = C.createBufferSource(), g = C.createGain(), p = C.createStereoPanner(), f = C.createBiquadFilter();
  s.buffer = buf(v, base); s.playbackRate.value = 2 ** ((m - base) / 12); g.gain.value = vol; p.pan.value = pan;
  f.type = 'lowpass'; f.frequency.value = (m < 50 ? 900 + vol * 3000 : 1900 + vol * 9500) * bright * (v === 'bell' ? 3 : 1); s.connect(f).connect(g).connect(p); p.connect(bus.wet); if (!wetOnly) p.connect(bus.dry); s.start(Math.max(C.currentTime, when));
}
// 현악: 살짝 어긋난 톱니파 셋을 부드럽게 깎고, 느린 떨림을 준다
function strings(ms, t, dur, vol, { cut = 700, lead = false } = {}) {
  const f = C.createBiquadFilter(), out = C.createGain(); f.type = 'lowpass'; f.Q.value = .3; f.frequency.setValueAtTime(cut * .6, t); f.frequency.linearRampToValueAtTime(cut, t + dur * .5); f.frequency.linearRampToValueAtTime(cut * .55, t + dur * 1.1);
  const at = lead ? Math.min(.16, dur * .3) : dur * .38, rel = lead ? .28 : dur * .5; out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(vol, t + at); out.gain.setValueAtTime(vol, t + Math.max(at, dur - .05)); out.gain.linearRampToValueAtTime(0, t + dur + rel);
  const vib = C.createOscillator(), vg = C.createGain(); vib.frequency.value = lead ? 5.2 : 4.1; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(lead ? 11 : 5, t + dur * .7); vib.connect(vg); vib.start(t); vib.stop(t + dur + rel + .1);
  ms.forEach((m, i) => [-6, 0, 6].forEach((c, j) => { const o = C.createOscillator(), p = C.createStereoPanner(), g = C.createGain(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = c; vg.connect(o.detune); g.gain.value = .33 * (m > 70 ? .7 : 1); p.pan.value = (j - 1) * .5 + (i - 1) * .12; o.connect(g).connect(p).connect(f); o.start(t); o.stop(t + dur + rel + .1); }));
  f.connect(out); out.connect(music.wet); out.connect(music.dry);
}
function low(m, t, dur, vol) { const o = C.createOscillator(), g = C.createGain(); o.type = 'triangle'; o.frequency.value = hz(m); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .05); g.gain.setTargetAtTime(0, t + dur * .55, dur * .22); o.connect(g).connect(music.dry); o.start(t); o.stop(t + dur * 1.8); }

function noise(sec) { const n = C.sampleRate * sec | 0, b = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0), x = C.sampleRate * .5 | 0; let l = 0; for (let i = 0; i < n; i++) { l = (l + .02 * rnd(-1, 1)) / 1.02; d[i] = l * 3.5; } for (let i = 0; i < x; i++) d[i] = d[i] * (i / x) + d[n - x + i] * (1 - i / x); return b; }
function loop(b, type, freq, gain, q = .7) { const s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(); s.buffer = b; s.loop = true; s.loopEnd = b.duration - .5; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain; const h = C.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = 190; s.connect(f).connect(h).connect(g).connect(master); s.start(); return { f, g }; }
function lfo(freq, amt, target) { const o = C.createOscillator(), g = C.createGain(); o.frequency.value = freq; g.gain.value = amt; o.connect(g).connect(target); o.start(); }

export function start(ctx) {
  if (C && !ctx) { if (C.state === 'suspended') C.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!ctx && !AC) return;
  C = ctx || new AC({ latencyHint: 'interactive' }); for (const k in bufs) delete bufs[k];
  master = C.createGain(); master.gain.value = muted ? 0 : LEVEL; const comp = C.createDynamicsCompressor(); comp.threshold.value = -13; comp.ratio.value = 3.5; comp.attack.value = .012; comp.release.value = .3; master.connect(comp).connect(C.destination);
  const conv = C.createConvolver(), n = C.sampleRate * 3.6 | 0, ir = C.createBuffer(2, n, C.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += (rnd(-1, 1) - l) * (.6 - .52 * t); d[i] = i < C.sampleRate * .018 ? 0 : l * (1 - t) ** 3.4; } }
  conv.buffer = ir; const cg = C.createGain(), hp = C.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 170; cg.gain.value = .5; conv.connect(hp).connect(cg).connect(master);
  const mk = lv => { const d = C.createGain(), w = C.createGain(), g = C.createGain(), h = C.createGain(); g.gain.value = h.gain.value = lv; d.connect(g).connect(master); w.connect(h).connect(conv); return { dry: d, wet: w, g, h }; };
  music = mk(.9); const fx = mk(1); dry = fx.dry; wet = fx.wet; bus = fx;
  const nb = noise(9); sea = loop(nb, 'lowpass', 900, .20); wind = loop(nb, 'bandpass', 700, 0, 1.6); hum = loop(nb, 'bandpass', 330, 0, 2.2); lfo(.11, .06, sea.g.gain); lfo(.043, .035, sea.g.gain); lfo(.19, 260, wind.f.frequency);
  nextT = C.currentTime + .2; if (!ctx) timer = setInterval(() => C.state === 'running' && schedule(C.currentTime + .28), 80);
}
let bus;
const now = () => C ? C.currentTime : 0;
export function mute(v) { muted = v; if (C) master.gain.setTargetAtTime(v ? 0 : LEVEL, now(), .05); }
export function suspend(v) { if (C) v ? C.suspend() : C.resume(); }
export function mood(m) { if (st.mood === m) return; st.mood = m; beat = 0; queue.length = 0; if (C) nextT = Math.max(nextT, now() + (m === 'silent' ? 0 : .35)); }
export function heat(v, danger = 0) { st.heat = v; st.danger = danger; }

// ---- 악기 둘 더: 뜯는 현과 대금 소리, 그리고 북
VOICES.pluck = { len: 1.9, parts: f => Math.min(14, Math.floor(8000 / f)), ratio: k => k * Math.sqrt(1 + .00025 * k * k), amp: k => k ** -1.05 * Math.abs(Math.sin(k * .62)) * 1.5, dec: (k, m) => (2.1 + k * .75) * (m / 62) ** 1.3, thump: .3, twin: .35 };
function flute(m, t, dur, vol) { const o = C.createOscillator(), o2 = C.createOscillator(), g = C.createGain(), g2 = C.createGain(), v = C.createOscillator(), vg = C.createGain(); o.type = 'sine'; o2.type = 'triangle'; const f = hz(m); for (const x of [o, o2]) { x.frequency.setValueAtTime(f * .965, t); x.frequency.exponentialRampToValueAtTime(f, t + .09); } g2.gain.value = .32; v.frequency.value = 5; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(16, t + Math.min(dur, .7)); v.connect(vg); vg.connect(o.detune); vg.connect(o2.detune);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .07); g.gain.setTargetAtTime(vol * .7, t + .1, .3); g.gain.setTargetAtTime(0, t + dur * .88, .07); o.connect(g); o2.connect(g2).connect(g); g.connect(music.wet); g.connect(music.dry); for (const x of [o, o2, v]) { x.start(t); x.stop(t + dur + .5); } }
let drumBuf; function drum(t, vol, hi, to = music) { if (!C) return; drumBuf ??= {}; const k = hi ? 'h' : 'l'; if (!drumBuf[k] || drumBuf.c !== C) { drumBuf.c = C; const n = SR * (hi ? .22 : .7) | 0, d = new Float32Array(n); let p = 0, lp = 0; for (let i = 0; i < n; i++) { const u = i / SR, f = hi ? 420 + 260 * Math.exp(-u * 60) : 92 + 150 * Math.exp(-u * 34); p += 6.2832 * f / SR; lp += (rnd(-1, 1) - lp) * (hi ? .6 : .22); d[i] = (Math.sin(p) * Math.exp(-u * (hi ? 26 : 7)) + Math.sin(p * 2.31) * .34 * Math.exp(-u * (hi ? 34 : 15)) + lp * (hi ? .9 : 1.5) * Math.exp(-u * (hi ? 70 : 42))) * Math.min(1, u * 1500); } drumBuf[k] = C.createBuffer(1, n, SR); drumBuf[k].copyToChannel(d, 0); }
  const s = C.createBufferSource(), g = C.createGain(); s.buffer = drumBuf[k]; s.playbackRate.value = rnd(.985, 1.015); g.gain.value = vol; s.connect(g); g.connect(to.dry); g.connect(to.wet); s.start(Math.max(C.currentTime, t)); }
// ---- 곡. 라 단조 다섯 음(라 도 레 미 솔). 한 마디 여덟 칸
const CH = [[45, 57, 60, 64, 69], [45, 57, 62, 64, 67], [43, 55, 59, 62, 67], [40, 55, 59, 64, 67], [41, 57, 60, 65, 69], [48, 55, 60, 64, 67], [43, 55, 62, 67, 71], [45, 57, 60, 64, 69]];
const ML = [76, 0, 0, 79, 81, 0, 0, 0, 79, 0, 76, 0, 74, 0, 0, 0, 74, 0, 0, 76, 79, 0, 74, 0, 71, 0, 0, 0, 0, 0, 0, 0, 72, 0, 0, 74, 72, 0, 0, 0, 79, 0, 76, 0, 74, 0, 72, 0, 74, 0, 0, 71, 67, 0, 71, 0, 69, 0, 0, 0, 0, 0, 0, 0];
const OST = [[0, 0], [2, 2], [3, 3], [4, 1], [6, 3], [7, 2]];
let chord = [57, 60, 64, 69];
export function schedule(until) {
  if (nextT < now() - .5) nextT = now() + .1;
  while (nextT < until) {
    if (st.mood === 'silent') { nextT += .2; continue; }
    const big = st.mood === 'final', win = st.mood === 'win', ti = st.mood === 'title', h = win ? 1 : ti ? .3 : st.heat, i = beat % 8, ph = beat % 64, [bass, ...up] = CH[ph >> 3], e = 60 / (big ? 116 : win ? 104 : ti ? 76 : 92) / 2, t = nextT + rnd(0, .01);
    if (i === 0) { chord = up; note(bass, .2, t, { v: 'pluck' }); strings([bass + 12, up[0], up[2]], nextT, e * 8, (big || win ? .1 : .035 + h * .035), { cut: big || win ? 1300 : 620 }); if (big || win) low(bass, nextT, e * 6, .05); }
    for (const [a, k] of OST) if (a === i && (a % 4 === 0 || h > .25 || a === 3)) note(up[k], (.12 + h * .05) * (i % 4 ? .8 : 1), t, { v: 'pluck', pan: (k - 1.5) * .28 });
    if ((big || win) && i % 2 === 0) note(up[(beat >> 1) % 4] + 12, .07, t + e * .5, { v: 'pluck', pan: .4 });
    // 북은 싸움이 급해질수록 는다
    if (!ti) { if (i === 0) drum(nextT, .15 + h * .13); if (h > .3 && (i === 3 || i === 6)) drum(nextT, .09 + h * .08); if (h > .5 && (i === 2 || i === 5 || i === 7)) drum(nextT, .05 + h * .06, 1); if (big && i % 2) drum(nextT, .06, 1); if ((beat & 63) > 60) drum(nextT, .18); }
    const rest = !(ti || big || win) && (beat / 64 | 0) % 2; const m = ML[ph]; if (m && !rest) { let L = 1; while (ph + L < 64 && !ML[ph + L]) L++; flute(m, t, e * Math.min(L, 5) * .95, big || win ? .12 : .085); if (big || win) { note(m, .16, t, { v: 'pluck' }); strings([m - 12], nextT, e * Math.min(4, L), .06, { cut: 1900, lead: true }); } }
    while (queue.length) queue.shift()(nextT, e); nextT += e; beat++;
  }
}
const onBeat = f => { if (!C || muted) return; st.mood === 'silent' ? f(now(), .22) : queue.push(f); };
function tone(f, dur, vol, type = 'sine', slide = 1, at = .12) { if (!C || muted) return; const o = C.createOscillator(), g = C.createGain(), t = now(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * slide, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(at, dur * .2)); g.gain.setTargetAtTime(0, t + dur * .6, dur * .16); o.connect(g); g.connect(wet); g.connect(dry); o.start(t); o.stop(t + dur * 1.7); }
function tick(f, dur, vol) { tone(f, dur, vol, 'triangle', .7, .002); }
function burst(freq, dur, vol, type = 'lowpass') { if (!C || muted) return; const s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(), t = now(), n = C.sampleRate * dur | 0, b = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = rnd(-1, 1) * (1 - i / n) ** 2.4 * Math.min(1, i / 60); s.buffer = b; f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * .25), t + dur); g.gain.value = vol; s.connect(f).connect(g); g.connect(dry); g.connect(wet); s.start(); }
function duck(v, d) { if (!C) return; for (const g of [music.g, music.h]) { g.gain.cancelScheduledValues(now()); g.gain.setTargetAtTime(.9 * v, now(), .03); g.gain.setTargetAtTime(.9, now() + d * .4, d * .4); } }
const tones = () => [...chord, ...chord.map(m => m + 12)].sort((a, b) => a - b);
let fire; export function blaze(v) { if (!C) return; if (!fire || fire.c !== C) { fire = loop(noise(4), 'bandpass', 900, 0, .5); fire.c = C; lfo(7.3, 240, fire.f.frequency); lfo(.7, 160, fire.f.frequency); } fire.g.gain.setTargetAtTime(Math.min(.5, v * .05), now(), .25); }
export function gust(v) { if (C) wind.g.gain.setTargetAtTime(v, now(), .3); }
// ---- 사건 소리
export function tap() { note(tones()[4], .14, 0, { v: 'pluck', bus }); }
export function aim() { note(tones()[5], .13, 0, { v: 'pluck', bus }); note(tones()[7], .09, now() + .05, { v: 'pluck', bus }); }
export function go() { drum(now(), .5, 0, bus); drum(now() + .01, .2, 1, bus); }
export function ignite() { burst(2400, .5, .3); burst(700, .9, .35); }
export function kill(n) { const T = tones(); note(T[Math.min(T.length - 1, 1 + n)], .26, 0, { v: 'pluck', bus, pan: Math.sin(n) * .4 }); note(T[Math.min(T.length - 1, 1 + n)] + 12, .12, now() + .02, { v: 'pluck', bus }); drum(now(), .16 + Math.min(.2, n * .03), 1, bus); }
export function chain(n) { drum(now(), .6, 0, bus); drum(now() + .13, .6, 0, bus); drum(now() + .26, .75, 0, bus); [0, 2, 4, 5, 6, 7].slice(0, Math.min(6, n)).forEach((k, i) => note(tones()[k], .2, now() + .26 + i * .05, { v: 'pluck', bus })); }
export function rock() { burst(520, .5, .8); drum(now(), .6, 0, bus); burst(260, 1.2, .5); }
export function flood() { burst(1500, 1.8, .5); burst(480, 2.4, .7); }
export function stall() { [69, 74, 76].forEach((m, i) => flute(m, now() + i * .16, .5, .1)); }
export function bait() { drum(now(), .25, 1, bus); drum(now() + .1, .25, 1, bus); flute(81, now() + .12, .5, .1); }
export function turnWind() { gust(.7); setTimeout(() => gust(.12), 1100); burst(900, 1.4, .3); }
export function hurt() { duck(.4, 1.5); drum(now(), .7, 0, bus); tone(150, .7, .2, 'triangle', .6, .004); }
export function march() { for (let i = 0; i < 3; i++) burst(480, .07, .12); }
export function undo() { note(tones()[3], .12, 0, { v: 'pluck', bus }); note(tones()[1], .12, now() + .07, { v: 'pluck', bus }); }
export function lose() { duck(.15, 4); [69, 67, 64, 57].forEach((m, i) => note(m, .24, now() + i * .3, { v: 'pluck', bus })); }
export function win() { for (let i = 0; i < 5; i++) drum(now() + [0, .16, .32, .44, .56][i], .45 + i * .06, 0, bus); }
