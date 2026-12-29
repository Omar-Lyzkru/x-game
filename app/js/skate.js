// Skateboards: the ones left around the city, the one you ride, its tricks, grinds, and the score for a line.
import { THREE, V, scene, lens, chunks, onChunk, terrain } from './world.js'; import { lit } from './lamps.js';
import { T, PI, sin, cos, abs, min, max, hypot, sign, clamp, damp, exp, rnd } from './util.js';
import { G, ui } from './state.js'; import { P, feel, near, blocked } from './player.js'; import { snd } from './audio.js'; import { sparks, puff, drop } from './fx.js'; import { hurt } from './health.js';
export const SK = { max: 11.5, push: 17, pop: 7.7, charge: 2.3, turn: 2.7, grip: 10, roll: .09, brake: 15, spin: 5.2, grind: 4 };
/* n name, d seconds, r turns round the board's side, upright and long axis, p points */
export const TRICKS = { kick: { n: 'Kickflip', d: .42, r: [0, 0, -1], p: 100 }, heel: { n: 'Heelflip', d: .42, r: [0, 0, 1], p: 100 }, shuv: { n: 'Pop shove-it', d: .38, r: [0, .5, 0], p: 80 }, tre: { n: '360 flip', d: .5, r: [0, 1, -1], p: 200 }, imp: { n: 'Impossible', d: .48, r: [1, 0, 0], p: 180 } };
const DECK = [0xe84a5a, 0x38a8c8, 0xf0b838, 0x7a58b8, 0x4aa868, 0xe8e0d0, 0xf08038], WHEEL = [0xf0ece0, 0xf0c040, 0x50c8d0, 0xe86a80];
const B = { yaw: 0, vis: 0, push: 0, flip: null, next: null, spin: 0, spinV: 0, grind: null, cd: 0, crouch: 0, lean: 0, pitch: 0, tilt: 0, tuck: 0, pushed: 0, slideOut: 0, line: [], pts: 0, bank: 0, best: 0, look: { c: DECK[1], w: WHEEL[0], long: 0 } };
export const board = B; const K = G.K, wrap = a => ((a + PI) % T + T) % T - PI, duck = () => K.ShiftLeft || K.ShiftRight || K.KeyC;

/* ---------- models ---------- */
const col = new THREE.Color(), paint = (g, c) => { g = g.index ? g.toNonIndexed() : g; col.set(c); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++)a.set([col.r, col.g, col.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g };
const merge = l => { const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const a = []; for (const g of l) a.push(...g.attributes[k].array); o.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)) } return o };
const bx = (x0, y0, z0, x1, y1, z1, c) => paint(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), c);
const PROF = [[-.41, .05, .148], [-.375, .085, .13], [-.27, .1, .098], [-.09, .1, .096], [.09, .1, .096], [.27, .1, .098], [.375, .085, .13], [.41, .05, .148]], skin = (f, c) => { const p = [], k = []; col.set(c); const q = (a, b, d, e, m = 1) => { for (const v of [a, b, d, a, d, e]) { p.push(...v); k.push(col.r * m, col.g * m, col.b * m) } }; for (let i = 0; i < 7; i++)f(q, PROF[i], PROF[i + 1], i); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(k, 3)); g.computeVertexNormals(); return g };
const deckG = () => skin((q, [a, w, p], [b, v, r], i) => q([-w, p, a], [w, p, a], [v, r, b], [-v, r, b], i === 3 ? 1.5 : i % 2 ? 1 : .45), 0xffffff);
const trimG = () => { const t = .014, l = [skin((q, [a, w, p], [b, v, r], i) => { q([-v, r + t, b], [v, r + t, b], [w, p + t, a], [-w, p + t, a], i === 1 || i === 5 ? 1.7 : 1) }, 0x26262c), skin((q, [a, w, p], [b, v, r]) => { q([v, r, b], [w, p, a], [w, p + t, a], [v, r + t, b]); q([-w, p, a], [-v, r, b], [-v, r + t, b], [-w, p + t, a]) }, 0xc89a68), bx(-.05, .148, -.415, .05, .163, -.41, 0xc89a68), bx(-.05, .148, .41, .05, .163, .415, 0xc89a68)]; for (const a of [-.21, .21]) l.push(bx(-.075, .045, a - .014, .075, .068, a + .014, 0xb8bcc4), bx(-.03, .066, a - .03, .03, .097, a + .03, 0x8a8e96)); return merge(l) };
const wheelG = () => merge([-.21, .21].flatMap(a => [-1, 1].map(s => paint(new THREE.CylinderGeometry(.034, .034, .038, 10).rotateZ(PI / 2).translate(s * .088, .034, a), 0xffffff))));
const M = [], N = 200, me = new THREE.Object3D(); me.rotation.order = 'YXZ'; const ride = new THREE.Group(), body = new THREE.Group(), mine = [], limbs = [], shoes = [], knees = [];
export function initSkate() {
  const mat = s => lit(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: s, specular: 0x333333 })), gs = [deckG(), trimG(), wheelG()];
  for (const g of gs) { const e = new THREE.InstancedMesh(g, mat(20), N); e.count = 0; e.frustumCulled = false; e.receiveShadow = true; scene.add(e); M.push(e); const o = new THREE.Mesh(g, lit(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 30, specular: 0x444444 }))); o.castShadow = true; mine.push(o); ride.add(o) }
  const cloth = lit(new THREE.MeshPhongMaterial({ color: 0x39415a, shininess: 3, specular: 0x080808 })), leg = [new THREE.CylinderGeometry(1.25, .9, 1, 10), new THREE.CylinderGeometry(1.35, 1, 1, 10)]; const cap = new THREE.SphereGeometry(1, 10, 7);
  const shoe = merge([paint(new THREE.SphereGeometry(1, 10, 7).scale(.047, .05, .125).translate(0, .048, -.045), 0xc4bfb4), paint(new THREE.SphereGeometry(1, 9, 6).scale(.044, .055, .06).translate(0, .066, .035), 0xc4bfb4), bx(-.05, 0, -.165, .05, .026, .085, 0xf0ece0), bx(-.026, .075, -.115, .026, .096, -.02, 0xf0ece0)]);
  for (let i = 0; i < 2; i++) { const s = new THREE.Mesh(shoe, mat(12)); s.castShadow = true; shoes.push(s); body.add(s); for (let j = 0; j < 2; j++) { const l = new THREE.Mesh(leg[j], cloth); l.castShadow = true; limbs.push(l); body.add(l) } const c = new THREE.Mesh(cap, cloth); knees.push(c); body.add(c) } ride.visible = body.visible = false; scene.add(ride, body); wear();
}
const wear = () => { if (!mine.length) return; mine[0].material.color.set(B.look.c); mine[2].material.color.set(B.look.w); ride.scale.set(1.12, 1.12, B.look.long ? 1.42 : 1.12) };
/* a board to look at, for the studio */
export function boardModel() { const g = new THREE.Group(); mine.forEach((m, i) => { const e = new THREE.Mesh(m.geometry, new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 30, specular: 0x444444, color: i === 0 ? B.look.c : i === 2 ? B.look.w : 0xffffff })); e.userData.keep = 1; g.add(e) }); g.scale.set(1.5, 1.5, B.look.long ? 1.9 : 1.5); return g }
export const setBoard = l => { if (l) B.look = { ...B.look, ...l }; wear() };
/* boards lying around: [x, y, z, how, yaw, h]. how: 0 on its wheels, 1 upside down, 2 leaning on whatever is behind it */
const looks = h => ({ c: DECK[(h * 97 | 0) % 7], w: WHEEL[(h * 53 | 0) % 4], long: (h * 31 % 1) < .22 ? 1 : 0 }), taken = new Set(), idOf = d => d[0].toFixed(2) + d[2].toFixed(2); let dirty = true;
onChunk(() => dirty = true, () => dirty = true); export const clearBoards = () => { taken.clear(); dirty = true };
function lay() { dirty = false; let n = 0; for (const k of chunks.values()) for (const d of k.decks) { if (n >= N || taken.has(idOf(d))) continue; const [x, y, z, how, yaw, h] = d, L = looks(h); me.position.set(x, y + (how === 2 ? .45 : how === 1 ? .155 : 0), z); me.rotation.set(how === 2 ? 1.92 : how === 1 ? PI : 0, yaw, 0); me.scale.set(1.12, 1.12, L.long ? 1.42 : 1.12); me.updateMatrix(); M.forEach((e, i) => { e.setMatrixAt(n, me.matrix); e.setColorAt(n, col.set(i === 0 ? L.c : i === 1 ? 0xffffff : L.w)) }); n++ } for (const e of M) { e.count = n; e.instanceMatrix.needsUpdate = true; if (e.instanceColor) e.instanceColor.needsUpdate = true } }
export function nearBoard() { let b = null, m = 1.9; for (const k of chunks.values()) if (abs(k.cx * 64 + 32 - P.p.x) < 40 && abs(k.cz * 64 + 32 - P.p.z) < 40) for (const d of k.decks) { const q = hypot(d[0] - P.p.x, d[2] - P.p.z); if (q < m && abs(d[1] - P.p.y) < 1.6 && !taken.has(idOf(d))) { m = q; b = d } } return b }
export function takeBoard(d) { taken.add(idOf(d)); dirty = true; B.look = looks(d[5]); wear(); hopOn() }

/* ---------- riding ---------- */
export function hopOn() { if (P.ride || P.seat || P.swim) return; P.board = B; Object.assign(B, { yaw: P.yaw, vis: P.yaw, push: 0, flip: null, next: null, spin: 0, spinV: 0, grind: null, cd: 0, crouch: 0, line: [], pts: 0, bank: 0 }); P.slide = false; P.running = false; P.wall = null; snd.play('deck'); if (!B.told) { B.told = true; ui.toast('W pushes, Space ollies, F flips') } }
export function hopOff() { if (!P.board) return; cash(); P.board = null; snd.play('deck') }
export const boardKey = () => P.board ? hopOff() : hopOn();
function bail() { const s = hypot(P.v.x, P.v.z), m = ride.clone(); drop(m, P.p.clone().add(V(0, .3, 0)), P.v.clone().multiplyScalar(1.1).add(V(rnd(-1, 1), 3, rnd(-1, 1))), { snd: 1, life: 6 }); P.board = null; B.line = []; B.pts = B.bank = 0; ui.trick('Bail', '', 2); P.v.multiplyScalar(.35); feel.kick(-.22, rnd(-.12, .12)); snd.play('punch'); if (s > 5) hurt(min(3 + s * .5, 12)) }
function score(n, p) { B.line.push(n); B.pts += p; B.bank = 0; say() }
const say = (done = 0) => ui.trick(B.line.slice(-5).join(' + '), B.line.length ? `${Math.round(B.pts)}${B.line.length > 1 ? ' x ' + B.line.length : ''}` : '', done);
function cash() { if (!B.line.length) return; const p = Math.round(B.pts * B.line.length); const rec = p > B.best && B.best > 0; B.best = max(B.best, p); ui.trick(B.line.slice(-5).join(' + '), p + (rec ? ', your best line' : ''), 1); if (B.line.length > 1) snd.play('pickup'); B.line = []; B.pts = 0 }
function start(k) { B.flip = { k: TRICKS[k], t: 0 }; snd.play('flip') }
/* F: a kickflip, or another flip with a direction held. From the ground or a rail it pops first */
export function flipKey() { const k = duck() ? 'imp' : K.KeyA ? 'heel' : K.KeyD ? 'tre' : K.KeyS ? 'shuv' : 'kick'; if (B.flip) { B.next = k; return } if (P.ground || B.grind || P.coyote > 0) { P.buf = 0; pop() } start(k) }
export function pop(side = 0) { const v = P.v; if (B.grind) { endGrind(); if (side) { v.x += cos(P.yaw) * side * 3.2; v.z -= sin(P.yaw) * side * 3.2 } } v.y = max(v.y, 0) * .6 + SK.pop + B.crouch * SK.charge; P.ground = false; P.coyote = 0; P.buf = 0; P.air = .001; B.crouch *= .3; B.spin = 0; snd.play('ollie'); feel.kick(.012, 0) }
/* on the ground, before the shared collision code moves you */
export function rollStep(dt, f, r) {
  const v = P.v, dk = duck(); let sp = hypot(v.x, v.z); const w = -r * SK.turn / (1 + sp * .045); B.lean = damp(B.lean, r * min(sp / 6, 1), 7, dt); P.yaw += w * dt; B.yaw += w * dt;
  if (cos(P.yaw - B.yaw) < -.1) B.yaw += PI; if (f > 0) B.yaw += clamp(wrap(P.yaw - B.yaw) * 6, -3.2, 3.2) * dt; // the board turns to where you look while you push
  const hx = -sin(B.yaw), hz = -cos(B.yaw), rx = cos(B.yaw), rz = -sin(B.yaw); let s = v.x * hx + v.z * hz, l = v.x * rx + v.z * rz; const l0 = l; l *= exp(-(dk && abs(l) > 1 ? 3 : SK.grip) * dt); if (!dk) s = (s < 0 ? -1 : 1) * Math.sqrt(s * s + (l0 * l0 - l * l) * .85); // carving bends your path and keeps your speed
  s += (P.n.x * hx + P.n.z * hz) * 25 * dt; B.crouch = damp(B.crouch, dk ? 1 : 0, dk ? 5 : 9, dt); B.push -= dt; if (f > 0 && !dk && abs(s) < SK.max) { if (B.push <= 0) { B.push = .72; B.pushed = .34; snd.play('push') } } if (B.pushed > 0) { B.pushed -= dt; s += (s < -1 ? -1 : 1) * SK.push * sin(clamp(1 - B.pushed / .34, 0, 1) * PI) * dt * max(0, 1 - abs(s) / (SK.max + 1.5)) * 1.5 }
  if (f < 0) s = sign(s) * max(0, abs(s) - SK.brake * dt); s *= exp(-SK.roll * dt); if (!f && abs(s) < .12) s = 0; v.x = hx * s + rx * l; v.z = hz * s + rz * l; B.slideOut = abs(l); B.spin = B.spinV = 0;
  if (B.line.length && (B.bank += dt) > .7) cash();
}
export function airStep(dt, r) { B.spinV = damp(B.spinV, -r * SK.spin, 9, dt); P.yaw += B.spinV * dt; B.crouch = damp(B.crouch, duck() ? 1 : 0, 6, dt); B.cd -= dt; if (P.v.y < 1.5 && B.cd <= 0) findEdge() }
/* how far the view has turned since the last step turns the board with it: that is your spin */
let lastYaw = 0; export function turned() { const d = P.yaw - lastYaw; lastYaw = P.yaw; if (!P.board || P.ground || B.grind || abs(d) > 1) return; B.yaw += d; B.spin += d }
export function landed(fall) {
  if (B.flip) { if (B.flip.t / B.flip.k.d < .6) { bail(); return } done() } const n = Math.round(abs(B.spin) / PI) * 180; if (abs(B.spin) > 2.5) score(String(n), n * .6); B.spin = 0; B.next = null; B.crouch = max(B.crouch, min(fall * .05, .9)); if (fall > 3) { snd.play('landb', min(1, fall / 14)); if (fall > 9) puff(P.p, 5) }
  const d = Math.atan2(-P.v.x, -P.v.z), e = wrap(d - B.yaw), h = abs(e) > PI / 2 ? wrap(e + PI) : e; if (hypot(P.v.x, P.v.z) > 2) B.yaw += h; // the wheels take the way you are going
}
function done() { score(B.flip.k.n, B.flip.k.p); B.flip = null }
/* ---------- grinds: any straight edge you come down on ---------- */
function findEdge() {
  const p = P.p, v = P.v, dk = duck(); let best = .8, g = null; for (const b of near) {
    if (b.w || b.veh && !b.veh.rest || p.y < b.y1 - .5 || p.y > b.y1 + .28) continue; if (!dk && b.y1 - terrain(p.x, p.z) < .5) continue; // kerbs only when you crouch
    for (const ax of ['x', 'z']) { const o = ax === 'x' ? 'z' : 'x', va = v[ax], vo = v[o]; if (abs(va) < SK.grind || abs(vo) > abs(va) * .95 || p[ax] < b[ax + '0'] - .2 || p[ax] > b[ax + '1'] + .2) continue; const w = b[o + '1'] - b[o + '0'], L = w < .5 ? [(b[o + '0'] + b[o + '1']) / 2] : [b[o + '0'] + .04, b[o + '1'] - .04]; for (const e of L) { const d = abs(p[o] - e) + (w < .5 ? -.1 : 0); if (d < best) { best = d; g = { ax, o, e, b, y: b.y1, s: 0 } } } }
  } if (!g || blocked(g.ax === 'x' ? p.x : g.e, g.y + .02, g.ax === 'x' ? g.e : p.z, 1.6)) return;
  if (B.flip) { if (B.flip.t / B.flip.k.d < .6) return; done() } const sp = hypot(v.x, v.z), d = sign(v[g.ax]); P.step -= g.y - p.y; p.y = g.y; v[g.ax] = d * sp; v[g.o] = 0; v.y = 0; const a = Math.atan2(g.ax === 'x' ? -d : 0, g.ax === 'z' ? -d : 0), q = abs(sin(B.yaw - a)); g.n = q > .7 ? 'Boardslide' : q > .3 ? 'Crooked grind' : '50-50'; g.turn = q > .7 ? PI / 2 : q > .3 ? .5 : 0; g.a = a; B.grind = g; const n = Math.round(abs(B.spin) / PI) * 180; if (abs(B.spin) > 2.5) score(String(n), n * .6); B.spin = 0; score(g.n, 60); snd.play('grindon'); feel.land += .12;
}
function endGrind() { B.grind = null; B.cd = .3; P.air = .01 }
/* true while you are on an edge: it replaces the whole step */
export function grindStep(dt, r) {
  const g = B.grind; if (!g) return false; const p = P.p, v = P.v; P.ground = false; P.air = .01; P.running = false; P.jumps = 1; B.lean = damp(B.lean, r, 7, dt); if (P.buf > 0) { pop(r); return false }
  v[g.ax] *= exp(-.1 * dt); p[g.ax] += v[g.ax] * dt; p[g.o] = damp(p[g.o], g.e, 13, dt); p.y = g.y; v.y = 0; g.s += abs(v[g.ax]) * dt; B.pts += abs(v[g.ax]) * dt * 14; B.yaw = damp(B.yaw, B.yaw + wrap(g.a + g.turn - B.yaw + (abs(wrap(g.a + g.turn - B.yaw)) > PI / 2 ? PI : 0)), 12, dt); if (Math.random() < abs(v[g.ax]) * dt * 1.6) sparks(p, V(0, 1, 0), 2);
  if (p[g.ax] < g.b[g.ax + '0'] - .12 || p[g.ax] > g.b[g.ax + '1'] + .12) { endGrind(); v.y = 1.6; P.coyote = .16; return false } if (abs(v[g.ax]) < 2.2 || blocked(p.x, g.y + .02, p.z, 1.6)) { endGrind(); v[g.ax] *= .3; v.y = 1; return false } say(); return true;
}

/* ---------- what you see, once a frame ---------- */
const q = new THREE.Quaternion(), qy = new THREE.Quaternion(), qf = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), UP = V(0, 1, 0), a = V(), b = V(), hip = V(), kn = V();
const limb = (m, A, C, r0) => { m.position.copy(A).lerp(C, .5); kn.copy(C).sub(A); const l = kn.length(); m.quaternion.setFromUnitVectors(UP, kn.divideScalar(l || 1)); m.scale.set(r0, l, r0) };
export const skateView = { tilt: 0, eye: 0, shake: 0 };
export function updateSkate(dt) {
  if (dirty) lay(); const on = !!P.board, S = skateView; ride.visible = on; body.visible = on && !lens.third; if (on && B.flip) { const f = B.flip; f.t += dt; if (f.t >= f.k.d) { done(); if (B.next) { start(B.next); B.next = null } } } const flip = on && B.flip; S.tilt = damp(S.tilt, !on ? 0 : flip ? -.5 : P.ground ? -.2 : -.32, flip ? 11 : 5, dt); S.eye = damp(S.eye, on ? -.16 - B.crouch * .26 - B.tuck * .1 : 0, 11, dt); snd.board(on && P.ground ? hypot(P.v.x, P.v.z) : 0, on && B.grind ? 1 : 0, on ? B.slideOut : 0); if (!on) return;
  let d = wrap(B.yaw - B.vis); if (abs(d) > PI / 2) d = wrap(d + PI); B.vis += d * (1 - exp(-(P.ground || B.grind ? 16 : 60) * dt)); const fx = -sin(B.vis), fz = -cos(B.vis); // either end can lead, so it takes the shorter way round
  const slope = Math.atan2(-(P.n.x * fx + P.n.z * fz), P.n.y), up = P.ground || B.grind ? 0 : P.air < .17 ? .62 : clamp(P.v.y * .035, -.2, .2); B.pitch = damp(B.pitch, P.ground ? slope : up, P.air < .17 && !P.ground ? 26 : 15, dt); B.tuck = damp(B.tuck, P.ground || B.grind ? 0 : flip ? 1 : .45, 14, dt);
  const u = flip ? clamp(B.flip.t / B.flip.k.d, 0, 1) : 0, w = u < 1 ? u * u * (3 - 2 * u) * .6 + (1 - (1 - u) ** 2) * .4 : 1, R = flip ? B.flip.k.r : [0, 0, 0], arc = flip ? sin(u * PI) : 0, y = P.p.y + P.step + (P.ground || B.grind ? 0 : B.tuck * .2), ahead = lens.third ? 0 : (.7 + B.tuck * .2) * clamp(1.15 + P.pitch, .12, 1); // set a little forward so the nose stays in view, and under you when you look down
  q.setFromEuler(e.set(B.pitch * (1 - arc), B.vis, -B.lean * .16)); qf.setFromEuler(e.set(R[0] * T * w, R[1] * T * w, R[2] * T * w)); ride.quaternion.copy(q).multiply(qf); a.set(0, .1, 0).applyQuaternion(ride.quaternion); b.set(0, .1, 0).applyQuaternion(q); const lx = -sin(P.yaw) * ahead, lz = -cos(P.yaw) * ahead, bob = sin(G.time * 61) * .0012 * (P.ground ? min(hypot(P.v.x, P.v.z) / 8, 1) : 0); ride.position.set(P.p.x + lx + b.x - a.x, y + b.y - a.y + bob - arc * .1 + (R[0] ? arc * .22 : 0), P.p.z + lz + b.z - a.z);
  // feet across the deck, knees bent, hips low
  const kick = B.pushed > 0 ? sin((1 - B.pushed / .34) * PI) : 0; hip.set(P.p.x - lx * .45 - cos(B.vis) * .05, y + .72 - B.crouch * .2, P.p.z - lz * .45 + sin(B.vis) * .05);
  for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, o = shoes[i]; a.set((i ? -kick * .34 : 0) + (flip ? (i ? -.06 : .1) * arc * sign(R[2] || 1) : 0), .118 + arc * (.2 + i * .05) + B.tuck * .05 - (i ? kick * .12 : 0), s * .245 + (i ? kick * .3 : 0)).applyQuaternion(q); o.position.set(P.p.x + lx + a.x, y + a.y, P.p.z + lz + a.z); qy.setFromEuler(e.set(0, -PI / 2 + s * -.18, 0)); o.quaternion.copy(q).multiply(qy); a.copy(o.position).y += .07; b.copy(a).lerp(hip, .45); b.x += cos(B.vis) * (.2 + B.crouch * .08); b.z -= sin(B.vis) * (.2 + B.crouch * .08); b.y += .06; b.x += fx * s * -.05; b.z += fz * s * -.05; limb(limbs[i * 2], a, b, .043); knees[i].position.copy(b); knees[i].scale.setScalar(.056); a.copy(hip); a.x -= fx * s * .1; a.z -= fz * s * .1; limb(limbs[i * 2 + 1], b, a, .056) }
}
