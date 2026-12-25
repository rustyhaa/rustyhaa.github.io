// 모든 소리를 그 자리에서 만든다. 녹음 파일은 없다.
let C, master, dry, wet, music, sea, wind, hum, timer, nextT = 0, beat = 0, muted = false;
const st = { mood: 'title', heat: 0, danger: 0 }, queue = [];
const hz = m => 440 * 2 ** ((m - 69) / 12), rnd = (a, b) => a + Math.random() * (b - a);
const SR = 32000, raw = {}, bufs = {};
const LEVEL = 1.55;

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
export function warm() { const L = []; for (let m = 28; m <= 92; m += 4) L.push(['piano', m]); for (let m = 72; m <= 104; m += 4) L.push(['bell', m]); const go = () => { const q = L.shift(); if (!q) return; raw[q[0] + q[1]] ??= render(...q); setTimeout(go, 45); }; go(); }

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

// ---- 곡. 여섯 박이 한 마디(3박자). 화음 = [베이스, 가운데 네 음]
const A = [[43, 59, 62, 67, 71], [42, 57, 62, 66, 69], [40, 59, 64, 67, 71], [48, 60, 64, 67, 71], [43, 59, 62, 67, 71], [45, 60, 64, 67, 69], [38, 57, 62, 66, 72], [43, 59, 62, 67, 71]];
const B = [[40, 59, 64, 67, 71], [47, 59, 62, 66, 69], [48, 60, 64, 67, 72], [43, 59, 62, 67, 71], [45, 60, 64, 67, 72], [47, 59, 62, 67, 74], [48, 60, 64, 67, 72], [38, 57, 62, 66, 69]];
const D = [[40, 59, 64, 67, 71], [48, 60, 64, 67, 71], [45, 60, 64, 69, 72], [47, 59, 62, 66, 69]];
// 선율: 한 칸이 반 박
const MA = [74, 0, 0, 0, 71, 0, 69, 0, 0, 0, 66, 0, 67, 0, 0, 0, 71, 0, 76, 0, 0, 0, 0, 0, 74, 0, 0, 0, 71, 0, 72, 0, 0, 0, 69, 0, 66, 0, 0, 69, 0, 0, 67, 0, 0, 0, 0, 0];
const MB = [79, 0, 0, 0, 76, 0, 78, 0, 0, 0, 74, 0, 76, 0, 0, 0, 72, 0, 74, 0, 0, 0, 0, 0, 72, 0, 0, 0, 76, 0, 74, 0, 0, 0, 79, 0, 76, 0, 79, 0, 84, 0, 81, 0, 0, 0, 0, 0];
let chord = [59, 62, 67, 71];
export function schedule(until) {
  if (nextT < now() - .5) nextT = now() + .1;
  while (nextT < until) {
    if (st.mood === 'silent') { nextT += .2; continue; }
    const gold = st.mood === 'gold', port = st.mood === 'port' || st.mood === 'title', low3 = st.danger && !gold, half = (beat / 48 | 0) % 2, S = low3 ? D : half ? B : A, M = half ? MB : MA;
    const i = beat % 6, ph = beat % 48, bar = (ph / 6 | 0) % S.length, [bass, ...up] = S[bar], e = 60 / (gold ? 104 : port ? 88 : 94) / 2, t = nextT + rnd(0, .012), h = gold ? 1 : port ? .5 : st.heat, sw = .82 + .18 * Math.sin(beat / 24 * Math.PI);
    if (i === 0) { chord = up; note(bass, .17 * sw, t); strings([bass + 12, up[0], up[2]], nextT, e * 6, gold ? .11 : .035 + h * .04, { cut: gold ? 1500 : 560 + h * 400 }); if (gold) low(bass, nextT, e * 5, .05); if (low3) low(bass, nextT, e * 3, .06); }
    if (i === 2 || i === 4) { const v = (.075 + h * .03) * sw; note(up[i === 2 ? 1 : 0], v, t, { pan: -.2 }); note(up[i === 2 ? 2 : 3], v * .85, t + .012, { pan: .22 }); }
    if ((gold || h > .45) && i % 2) note(up[(beat >> 1) % 4] + 12, .035 + h * .025, t, { pan: .35 });
    // 섬을 찾을수록 선율이 채워진다
    const m = M[ph]; if (m && !low3) { const on = gold || port || (h > .2 ? true : ph % 24 < 12); if (on) { note(m, (gold ? .33 : port ? .24 : .17 + h * .1), t, { pan: .06 }); if (gold) { let L = 1; while (ph + L < 48 && !M[ph + L]) L++; note(m - 12, .13, t); strings([m], nextT, e * Math.min(L, 5), .08, { cut: 2200, lead: true }); } else if (h > .7) note(m + 12, .04, t, { v: 'bell' }); } }
    if (low3 && (i === 0 || i === 3)) note(up[3 - (bar % 2)] + 12, .09, t, { pan: .1 });
    while (queue.length) queue.shift()(nextT, e); nextT += e; beat++;
  }
}
const onBeat = f => { if (!C || muted) return; st.mood === 'silent' ? f(now(), .22) : queue.push(f); };
function tone(f, dur, vol, type = 'sine', slide = 1, at = .12) { if (!C || muted) return; const o = C.createOscillator(), g = C.createGain(), t = now(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * slide, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(at, dur * .2)); g.gain.setTargetAtTime(0, t + dur * .6, dur * .16); o.connect(g); g.connect(wet); g.connect(dry); o.start(t); o.stop(t + dur * 1.7); }
function tick(f, dur, vol) { tone(f, dur, vol, 'triangle', .7, .002); }
function burst(freq, dur, vol, type = 'lowpass') { if (!C || muted) return; const s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(), t = now(), n = C.sampleRate * dur | 0, b = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = rnd(-1, 1) * (1 - i / n) ** 2.4 * Math.min(1, i / 60); s.buffer = b; f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * .25), t + dur); g.gain.value = vol; s.connect(f).connect(g); g.connect(dry); g.connect(wet); s.start(); }
function duck(v, d) { if (!C) return; for (const g of [music.g, music.h]) { g.gain.cancelScheduledValues(now()); g.gain.setTargetAtTime(.9 * v, now(), .03); g.gain.setTargetAtTime(.9, now() + d * .4, d * .4); } }
const tones = () => [...chord, ...chord.map(m => m + 12), ...chord.map(m => m + 24)].filter(m => m >= 67).sort((a, b) => a - b).filter((m, i, q) => !i || m - q[i - 1] > 1);
// ---- 사건 소리
export function step(cost) { burst(cost > 2 ? 900 : 1500, cost > 2 ? .5 : .3, cost > 2 ? .22 : .13); note(tones()[Math.max(0, 3 - cost)], .06, 0, { bus }); }
export function bird(n) { for (let i = 0; i < n; i++) setTimeout(() => tone(1500 + i * 180, .13, .035, 'sine', 1.35, .02), i * 130); }
export function sight() { const T = tones(); note(T[3], .16, 0, { bus }); note(T[5] || T[4], .13, now() + .13, { bus }); }
export function land(big) { const T = tones(); (big ? [0, 1, 2, 3, 4, 5, 6] : [0, 2, 4]).forEach((k, i) => { note(T[Math.min(k, T.length - 1)], .25 - i * .015, now() + i * .1, { bus }); if (i > 1) note(T[Math.min(k, T.length - 1)] + 12, .05, now() + i * .1, { v: 'bell', bus }); }); burst(700, .6, .18); }
export function home(n) { onBeat((t, e) => { const T = tones(); for (let i = 0; i < Math.min(7, n + 3); i++) note(T[Math.min(T.length - 1, i)], .24, t + i * e * .5, { bus, pan: -.2 + i * .07 }); }); }
export function saved() { const T = tones(); [0, 2, 4, 6].forEach((k, i) => note(T[Math.min(k, T.length - 1)], .24, now() + i * .07, { bus })); }
export function stamp() { burst(500, .12, .4); tone(210, .12, .14, 'triangle', .6, .003); }
export function parched() { duck(.2, 3); [67, 64, 60, 55].forEach((m, i) => note(m, .2 - i * .02, now() + i * .28, { bus })); burst(380, 1.6, .3); }
export function tap() { note(tones()[1], .09, 0, { bus }); }
export function warn() { tone(330, .3, .06, 'triangle', .9, .01); }
