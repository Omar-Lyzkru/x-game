// Music. Four stations that the game writes and plays itself, note by note, so nobody else owns a second of it, and a fifth with your own files.
// It plays from your phone, from the car radio, or out of a jukebox or a radio in a room. One song sounds at a time.
import { opt, ui } from './state.js'; import { snd } from './audio.js'; import { rng, clamp, floor, min, max, hypot } from './util.js'; import { P } from './player.js';
export const MU = { ear: 0, car: 1, boxes: [], now: null, files: [], on: 0 }; // ear, car: the station in your phone and in cars, 0 is off. boxes: functions that give a box playing near you, {x, z, st, r: how far it carries, out: heard through a wall}. now: what is on
const HZ = n => 440 * 2 ** ((n - 69) / 12), MINOR = [0, 2, 3, 5, 7, 8, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10], PHRYG = [0, 1, 3, 5, 7, 8, 10];
const NAMES = { a: ['Grey', 'Last', 'Cold', 'Second', 'Empty', 'Slow', 'Wet', 'Borrowed', 'Quiet', 'Rusted', 'Late', 'Paper', 'Hollow', 'Northern', 'Unpaid', 'Yellow'], b: ['Tram', 'Balcony', 'Winter', 'Kitchen', 'Antenna', 'Stairwell', 'Factory', 'Window', 'Bridge', 'Lamp', 'Courtyard', 'Garage', 'Platform', 'Field', 'Radio', 'Smoke'], c: ['Plant 9', 'The Night Shift', 'Osk', 'Mila Verin', 'Concrete Choir', 'Dva', 'No Return Ticket', 'Sable St.', 'Kettle', 'Low Ceiling', 'Third Floor', 'Tin Roof'] };

/* ---------- instruments. c: an audio context, to: where the sound goes. The same code plays live and into a file for the tests ---------- */
export function band(c, to) {
  const gain = v => { const g = c.createGain(); g.gain.value = v; return g }, bus = gain(1), hall = gain(1), echo = gain(1), noiseB = c.createBuffer(1, c.sampleRate, c.sampleRate), N = noiseB.getChannelData(0), R0 = rng(77); for (let i = 0; i < N.length; i++) N[i] = R0() * 2 - 1;
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .16; bus.connect(comp).connect(to);
  { const L = floor(c.sampleRate * 1.7), b = c.createBuffer(2, L, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let lp = 0; for (let i = 0; i < L; i++) { lp += ((R0() * 2 - 1) - lp) * .32; d[i] = lp * (1 - i / L) ** 3.2 } } const v = c.createConvolver(); v.buffer = b; hall.connect(v).connect(bus) }
  const tape = c.createDelay(1.5), back = gain(.38), dull = c.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = 2300; echo.connect(tape).connect(dull).connect(back).connect(tape); dull.connect(bus);
  const env = (g, t, v, a, d, s, len, r) => { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(v * s, t + a, d); g.gain.setTargetAtTime(.0001, t + max(a, len), r) };
  /* one note. type, f: pitch, len: seconds. o: v loud, a attack, d decay, s sustain, r release, cut and to: the filter and where it goes, q, det: detune of a second and third voice, sub, hall, echo, pan, slide: comes from this pitch, vib */
  const note = (type, t, f, len, o) => { const g = gain(0), end = t + len + (o.r || .08) * 6, fl = c.createBiquadFilter(); fl.type = o.ft || 'lowpass'; fl.Q.value = o.q ?? .7; fl.frequency.setValueAtTime(o.cut || 9000, t); if (o.to) fl.frequency.setTargetAtTime(o.to, t + (o.a || .004), o.fd || .12); env(g, t, o.v, o.a || .004, o.d || .2, o.s ?? .6, len, o.r || .08);
    for (const d of o.det ? [-o.det, o.det] : [0]) { const s = c.createOscillator(); s.type = type; s.detune.value = d; if (o.slide) { s.frequency.setValueAtTime(o.slide, t); s.frequency.exponentialRampToValueAtTime(f, t + (o.st || .07)) } else s.frequency.setValueAtTime(f, t); if (o.vib) { const l = c.createOscillator(), k = gain(0); l.frequency.value = 5.2; k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(o.vib, t + .35); l.connect(k).connect(s.detune); l.start(t); l.stop(end) } s.connect(fl); s.start(t); s.stop(end) }
    fl.connect(g); let w = g; if (o.pan) { w = c.createStereoPanner(); w.pan.value = o.pan; g.connect(w) } w.connect(bus); if (o.hall) { const h = gain(o.hall); w.connect(h).connect(hall) } if (o.echo) { const h = gain(o.echo); w.connect(h).connect(echo) } };
  const hiss = (t, len, v, type, f, q = .8, o = {}) => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = gain(0); s.buffer = noiseB; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(fl).connect(g); g.connect(bus); if (o.hall) { const h = gain(o.hall); g.connect(h).connect(hall) } s.start(t, (t * 7.13) % .8); s.stop(t + len + .02) };
  return { c, bus, comp, tape, note, hiss,
    kick(t, v = .9, lo = 44, len = .3) { const s = c.createOscillator(), g = gain(0); s.frequency.setValueAtTime(lo * 3.6, t); s.frequency.exponentialRampToValueAtTime(lo, t + .075); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(g).connect(bus); s.start(t); s.stop(t + len + .02); hiss(t, .012, v * .25, 'highpass', 2500) },
    snare(t, v = .5, tune = 185, len = .17, h = .12) { note('triangle', t, tune, .03, { v: v * .7, d: .03, s: .01, r: .03, slide: tune * 1.7, st: .03 }); hiss(t, len, v, 'highpass', 1500, .6, { hall: h }) },
    hat(t, v = .16, len = .035) { hiss(t, len, v, 'highpass', 7600, 1) }, clap(t, v = .4) { for (const o of [0, .011, .023]) hiss(t + o, o > .02 ? .16 : .02, v, 'bandpass', 1500, 1.1, { hall: .18 }) },
    bell(t, f, v = .16, len = .16) { for (const [r, k] of [[1, 1], [1.483, .8]]) note('square', t, f * r, .03, { v: v * k, a: .001, d: .035, s: .25, r: len * .5, ft: 'bandpass', cut: f * 1.7, q: 1.1, echo: .22, hall: .12 }) },
    crackle(t, len, r) { for (let i = 0; i < len * 7; i++) hiss(t + r() * len, .004 + r() * .006, .02 + r() * .05, 'bandpass', 1500 + r() * 3500, 2) } } }

/* ---------- songs ---------- */
const pick = (r, l) => l[floor(r() * l.length)];
/* a tune of two bars: when notes come (in sixteenths) and which step of the scale */
const tune = (r, busy, hi = 7) => { const l = []; let d = pick(r, [0, 2, 4]); for (let i = 0; i < 32;) { const len = pick(r, busy ? [2, 2, 3, 3, 4] : [3, 4, 4, 6, 8]); if (r() < (i ? .8 : 1)) l.push([i, d, min(len, 32 - i)]); d = clamp(d + pick(r, [-2, -1, -1, 0, 1, 1, 2, 3]), -2, hi); i += len } return l };
const deg = (scale, d) => scale[((d % 7) + 7) % 7] + 12 * floor(d / 7);
/* layers for each part of a song: d drums, b bass, c chords, l lead */
const PARTS = { long: [[4, 'c'], [4, 'cb'], [8, 'cbd'], [8, 'cbdl'], [4, 'cl'], [8, 'cbdl'], [4, 'cb']], drive: [[4, 'db'], [8, 'dbc'], [8, 'dbcl'], [4, 'dc'], [8, 'dbcl'], [4, 'db']] };
/* every station: how fast, the scale, the chords it likes, how loud it comes out, and step(b, t, s, x), which plays the sixteenth s of a bar */
export const STATIONS = [
  { id: 'rust', name: 'Rust FM', at: '88.1', info: '88.1 cold guitars', bpm: [144, 158], scale: MINOR, keys: [40, 42, 45], prog: [[0, 0, 5, 6], [0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 5]], parts: PARTS.drive, vol: .92,
    step(b, t, s, x) { const { r, on, root, S, q, bar } = x, n = d => HZ(root + deg(S, d)); if (on.d) { if (s === 0 || s === 8 || s === 10 && x.k) b.kick(t, .8, 48, .22); if (s === 4 || s === 12) b.snare(t, .34, 200, .15, .2); if (s % 2 === 0) b.hat(t, s % 4 ? .07 : .11, s === 14 && bar % 4 === 3 ? .16 : .03); if (bar % 8 === 7 && s > 11) b.snare(t, .22, 160 - s * 4, .1) }
      if (on.b && s % 2 === 0) { const o = x.walk[s / 2], f = n(q + o); b.note('sawtooth', t, f, q4(x) * .42, { v: .3, cut: 1000, to: 380, fd: .08, d: .12, s: .7, r: .03, q: 1.6 }); b.note('sine', t, f, q4(x) * .42, { v: .2, r: .03 }) }
      if (on.c && s % 2 === 0) { const o = [0, 4, 7, 4, 9, 7, 4, 2][s / 2], f = n(q + o) * 4; b.note('sawtooth', t, f, .1, { v: .058, det: 9, cut: 3600, to: 1500, d: .14, s: .3, r: .16, pan: s % 4 ? .35 : -.35, echo: .28, hall: .25, q: .9 }) }
      if (on.l) for (const [i, d, l] of x.tune) if (i === s + bar % 2 * 16) b.note('sawtooth', t, n(d + 7) * 2, l * q4(x) / 4 * .9, { v: .075, det: 6, cut: 1900, a: .03, d: .3, s: .75, r: .12, vib: 9, echo: .3, hall: .35 }); void r } },
  { id: 'bus', name: 'Night Bus', at: '94.0', info: '94.0 slow lights', bpm: [82, 94], scale: MINOR, keys: [41, 43, 45, 38], prog: [[0, 5, 2, 6], [0, 0, 5, 3], [5, 6, 0, 0], [0, 2, 6, 5]], parts: PARTS.long, vol: .95,
    step(b, t, s, x) { const { on, root, S, q, bar } = x, n = d => HZ(root + deg(S, d)), Q = q4(x); if (on.d) { if (s === 0 || s === 10 && x.k || s === 8 && !x.k) b.kick(t, .85, 42, .34); if (s === 4 || s === 12) { b.snare(t, .4, 150, .26, .5) } if (s % 2 === 0) b.hat(t, s % 4 === 2 ? .1 : .05, s % 4 === 2 ? .07 : .03) }
      if (s === 0 && on.c) for (const [i, d] of [0, 2, 4, 6].entries()) b.note('sawtooth', t, n(q + d) * 2, Q * 3.7, { v: .042, det: 11, cut: 500, to: 1300, fd: Q * 1.6, a: Q * .5, d: 1, s: .9, r: .35, pan: [-.5, .4, -.2, .5][i], hall: .3 });
      if (on.b && (s % 4 === 0 || s % 4 === 3)) b.note('sawtooth', t, n(q) * (s % 8 === 6 ? 2 : 1), Q * .2, { v: .27, cut: 700, to: 190, fd: .1, d: .1, s: .5, r: .05, q: 3 }), s % 4 || b.note('sine', t, n(q), Q * .4, { v: .22 });
      if (on.c && on.b) b.note('square', t, n(q + [0, 4, 7, 9, 11, 9, 7, 4][(s * x.arp) % 8]) * 4, .05, { v: .025, cut: 1500 + 1100 * Math.sin((bar * 16 + s) * .05), d: .07, s: .1, r: .06, pan: s % 2 ? .5 : -.5, echo: .35, q: 3 });
      if (on.l) for (const [i, d, l] of x.tune) if (i === s + bar % 2 * 16) b.note('triangle', t, n(d + 7) * 2, l * Q / 4, { v: .12, det: 4, cut: 3200, a: .02, d: .5, s: .7, r: .22, vib: 14, echo: .45, hall: .5, slide: x.last }), x.last = n(d + 7) * 2 } },
  { id: 'tape', name: 'Low Tape', at: '101.5', info: '101.5 dust and keys', bpm: [72, 82], scale: DORIAN, keys: [45, 43, 48, 41], prog: [[0, 3, 0, 4], [1, 4, 0, 5], [0, 5, 1, 4], [3, 2, 1, 0]], parts: PARTS.long, vol: 1.15, swing: .17, cut: 4800,
    step(b, t, s, x) { const { r, on, root, S, q } = x, n = d => HZ(root + deg(S, d)), Q = q4(x); if (s === 0) b.crackle(t, Q * 4, r);
      if (on.d) { if (s === 0 || s === 7 && x.k || s === 10) b.kick(t, .7, 46, .26); if (s === 4 || s === 12) { b.hiss(t, .13, .2, 'bandpass', 1700, .7, { hall: .15 }); b.note('triangle', t, 210, .02, { v: .16, d: .03, s: .01, r: .03 }) } if (s % 2 === 0) b.hat(t, (s % 4 ? .035 : .06) * (.7 + r() * .5), .03) }
      if (on.c && (s === 0 || s === 6 && x.push || s === 11 && r() < .35)) [0, 2, 4, 6, 8].forEach((d, i) => { if (s && i % 2) return; const f = n(q + d) * 2, at = t + i * .012; b.note('sine', at, f, Q * (s ? .7 : 2.3), { v: .085, d: 1.1, s: .22, r: .3, pan: (i - 2) * .15, hall: .22, vib: 5 }); b.note('triangle', at, f * 2, .05, { v: .022, d: .12, s: .05, r: .1 }) });
      if (on.b && (s === 0 || s === 7 || s === 10 && x.k)) b.note('triangle', t, n(q + (s === 10 ? 4 : 0)), Q * (s ? .6 : 1.3), { v: .42, cut: 600, d: .3, s: .55, r: .08 });
      if (on.l) for (const [i, d, l] of x.tune) if (i === s + x.bar % 2 * 16) { const f = n([0, 2, 4, 7, 9, 11, 14][clamp(d + 2, 0, 6)]) * 4; b.note('sine', t, f, l * Q / 4 * .8, { v: .075, d: .35, s: .3, r: .25, echo: .4, hall: .4, vib: 8 }); b.note('triangle', t, f, .04, { v: .035, d: .06, s: .1, r: .06 }) } } },
  { id: 'base', name: 'Basement', at: '107.7', info: '107.7 cowbells', bpm: [128, 138], scale: PHRYG, keys: [37, 39, 41, 36], prog: [[0, 0, 5, 1], [0, 0, 0, 6], [0, 5, 1, 0], [0, 0, 3, 1]], parts: [[4, 'l'], [8, 'dbl'], [8, 'dbcl'], [4, 'cl'], [8, 'dbcl'], [4, 'db']], vol: .8,
    step(b, t, s, x) { const { r, on, root, S, q, bar } = x, n = d => HZ(root + deg(S, d)), Q = q4(x); if (on.d) { if (x.kicks[s]) b.kick(t, .95, 46, .3); if (s === 8) b.clap(t, .42); if (s % 2 === 0) b.hat(t, .1 + (s % 4 ? 0 : .04), .028); if (s > 11 && bar % 2 && x.roll) { b.hat(t + Q / 8, .07, .02); if (s % 2) b.hat(t, .08, .02) } }
      if (on.b && x.kicks[s]) { const f = n(q); b.note('sine', t, f, Q * 1.1, { v: .5, d: .5, s: .6, r: .12, slide: r() < .25 ? f * 1.5 : f * 1.06, st: .05 }); b.note('sawtooth', t, f, Q * .8, { v: .1, cut: 420, to: 160, d: .3, s: .4, r: .1, q: 2 }) }
      if (on.c && s === 0) for (const d of [0, 2, 4]) b.note('sawtooth', t, n(q + d) * 2, Q * 3.8, { v: .035, det: 16, cut: 420, to: 720, fd: 1, a: .3, d: 1, s: .9, r: .3, hall: .4, pan: (d - 2) * .3 });
      if (on.l) for (const [i, d] of x.tune) if (i === s + bar % 2 * 16) b.bell(t, n(d + 7) * 2, .15, .2) } }
];
const q4 = x => 60 / x.bpm; // length of a beat
/* writes a song: everything about it follows from one number */
export function song(st, seed) {
  const r = rng(seed * 7919 + st.id.length * 31 + st.id.charCodeAt(0)), x = { st, seed, r, title: `${pick(r, NAMES.a)} ${pick(r, NAMES.b)}`, by: pick(r, NAMES.c), bpm: Math.round(st.bpm[0] + r() * (st.bpm[1] - st.bpm[0])), root: pick(r, st.keys), S: st.scale, on: {}, k: r() < .5, push: r() < .6, roll: r() < .7, arp: pick(r, [1, 3, 5]), walk: Array.from({ length: 8 }, (_, i) => i < 5 ? 0 : pick(r, [0, 0, 2, 4, 7])), kicks: Array.from({ length: 16 }, (_, i) => i === 0 || i !== 8 && r() < (i % 2 ? .06 : .3)) };
  const A = pick(r, st.prog), B = pick(r, st.prog), t0 = tune(r, st.id === 'base' || st.id === 'rust'), t1 = tune(r, st.id === 'base'); x.bars = st.parts.flatMap(([n, l], p) => Array.from({ length: n }, (_, i) => ({ l, q: (p % 3 === 2 && st.id !== 'base' ? B : A)[i % 4], t: floor(i / 2) % 4 === 3 ? t1 : t0 }))); x.len = x.bars.length * 4 * 60 / x.bpm; return x }
/* plays sixteenth number i of a song at time t. False when it is over */
export function play16(b, x, i, t) { const bar = floor(i / 16), B = x.bars[bar], s = i % 16; if (!B) return false; x.bar = bar; x.q = B.q; x.tune = B.t; for (const k of 'dbcl') x.on[k] = B.l.includes(k); if (!i) b.tape.delayTime.value = min(1.4, q4(x) * .75); x.st.step(b, t + (s % 2 ? (x.st.swing || 0) * q4(x) / 2 : 0), s, x); return true }

/* ---------- playing it ---------- */
let b = null, wet = null, lo = null, hi = null, cur = 0, sg = null, i16 = 0, next = 0, tag = null, src = null, fileAt = 0, n = {}, quiet = true, shown = 0;
export const OWN = STATIONS.length + 1, count = () => STATIONS.length + (MU.files.length ? 1 : 0), nameOf = i => !i ? 'Off' : i === OWN ? 'Your music' : `${STATIONS[i - 1].name} ${STATIONS[i - 1].at}`;
function rig() { const q = snd.ctx(); if (!q) return false; if (b) return true; const { A, out } = q; wet = A.createGain(); wet.gain.value = 0; lo = A.createBiquadFilter(); lo.type = 'lowpass'; lo.frequency.value = 16000; hi = A.createBiquadFilter(); hi.type = 'highpass'; hi.frequency.value = 20; hi.connect(lo).connect(wet).connect(out); b = band(A, hi); return true }
/* what should be on now, how loud, and through which speaker */
const DEAF = new Set(['cycle', 'bike', 'boat']), motor = v => !!v && !DEAF.has(v.type) && !v.row; // these have no radio
function wanted() {
  if (MU.ear) return { st: MU.ear, v: 1, lo: 16000, hi: 20 }; if (motor(P.ride) && MU.car) return { st: MU.car, v: .85, lo: 6800, hi: 130 };
  let b = null; for (const f of MU.boxes) { const s = f(); if (!s?.st) continue; const d = hypot(s.x - P.p.x, s.z - P.p.z), k = clamp(1.15 - d / s.r, 0, 1) * (s.out ? .5 : .8); if (k > .01 && k > (b?.v || 0)) b = { st: s.st, v: k, lo: s.out ? 520 : max(900, 5200 - d * 160), hi: 90 } } return b }
function begin(st) { cur = st; i16 = 0; sg = null; next = 0; stopFile(); if (st && st < OWN) { const S = STATIONS[st - 1]; n[S.id] = (n[S.id] ?? floor(Math.random() * 900)) + 1; sg = song(S, n[S.id]); MU.now = { st, title: sg.title, by: sg.by } } else if (st === OWN) file(0); else MU.now = null }
function stopFile() { if (tag && !tag.paused) tag.pause() }
function file(d) { if (!MU.files.length) { MU.now = null; return } fileAt = (fileAt + d + MU.files.length) % MU.files.length; const f = MU.files[fileAt]; if (!tag) { tag = new Audio(); tag.onended = () => { if (cur === OWN) file(1) }; src = snd.ctx().A.createMediaElementSource(tag); src.connect(hi) } if (tag.url) URL.revokeObjectURL(tag.url); tag.url = tag.src = URL.createObjectURL(f.blob); tag.play().catch(() => { }); MU.now = { st: OWN, title: f.name.replace(/\.\w+$/, ''), by: 'Your music' } }
/* the next song on the same station */
export const skip = () => { if (cur === OWN) file(1); else if (cur) begin(cur) };
/* key N: the next station, in the car or in your ears */
export function dial(d = 1) { const car = motor(P.ride) && !MU.ear, m = count() + 1, k = car ? 'car' : 'ear', v = ((MU[k] > count() ? 0 : MU[k]) + d + m) % m; MU[k] = v; snd.play('click'); shown = v ? 2 : 0; if (!v) ui.toast(car ? 'Radio off' : 'Music off'); return v }
export function set(k, v) { MU[k] = v; snd.play('click') }
export function updateMusic() {
  if (!opt.music || !rig()) return; const { A } = snd.ctx(); if (A.state !== 'running') return; const w = wanted(), st = w?.st || 0; if (st !== cur) begin(st); if (quiet && cur === OWN && tag) tag.play().catch(() => { }); quiet = false; const t = A.currentTime; wet.gain.setTargetAtTime(w ? w.v * opt.music * .62 * (cur === OWN ? 1 : STATIONS[cur - 1].vol) : 0, t, .12); if (!cur) return;
  lo.frequency.setTargetAtTime(min(w.lo, STATIONS[cur - 1]?.cut || 16000), t, .15); hi.frequency.setTargetAtTime(w.hi, t, .15); if (shown > 0 && MU.now && (shown -= 1) <= 0) ui.toast(`${nameOf(cur)}: ${MU.now.title}, ${MU.now.by}`);
  if (!sg) return; if (next < t - .05) next = t + .06; for (let k = 0; next < t + .32 && k < 40; k++) { if (!play16(b, sg, i16++, next)) { begin(cur); next = t + 1.2; break } next += 15 / sg.bpm } }
/* the menu is open, or the game is not running */
export function hush() { if (quiet) return; quiet = true; if (wet) wet.gain.setTargetAtTime(0, snd.ctx().A.currentTime, .05); stopFile() }

/* ---------- your own files. They stay on this computer, in the game's own storage ---------- */
const db = () => new Promise((y, no) => { const r = indexedDB.open('x-music', 1); r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id', autoIncrement: true }); r.onsuccess = () => y(r.result); r.onerror = () => no(r.error) });
const tx = async (mode, f) => { const d = await db(); return new Promise((y, no) => { const t = d.transaction('files', mode), r = f(t.objectStore('files')); t.oncomplete = () => { d.close(); y(r?.result) }; t.onerror = t.onabort = () => { d.close(); no(t.error) } }) };
export async function loadFiles() { try { MU.files = await tx('readonly', s => s.getAll()) } catch { MU.files = [] } return MU.files.length }
export async function addFiles(list) { const l = [...list].filter(f => /^audio\//.test(f.type) || /\.(mp3|ogg|wav|m4a|flac|opus)$/i.test(f.name)); try { await tx('readwrite', s => { for (const f of l) s.add({ name: f.name, blob: f }) }) } catch { return -1 } await loadFiles(); return l.length }
export async function dropFiles() { try { await tx('readwrite', s => s.clear()) } catch { } MU.files = []; if (MU.ear === OWN) MU.ear = 0; if (MU.car === OWN) MU.car = 1; if (cur === OWN) begin(0) }
/* Settings: add songs, or take them all out again */
export async function initMusic() { const $ = i => document.getElementById(i), show = () => { $('songs').textContent = MU.files.length ? `${MU.files.length} on your phone` : 'None yet'; $('songdel').hidden = !MU.files.length }; await loadFiles(); show(); $('songadd').onclick = () => $('songpick').click(); $('songpick').onchange = async e => { const n = await addFiles(e.target.files); e.target.value = ''; show(); if (n < 0) $('songs').textContent = 'No room to keep them'; else if (!n) $('songs').textContent = 'No music in there' }; $('songdel').onclick = async () => { await dropFiles(); show() } }
export const recordMusic = () => ({ ear: MU.ear, car: MU.car }); export function restoreMusic(s) { const ok = v => Number.isInteger(v) && v >= 0 && v <= OWN; if (s) { if (ok(s.ear)) MU.ear = s.ear; if (ok(s.car)) MU.car = s.car } }
