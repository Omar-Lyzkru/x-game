// Moving cars. They follow the street grid on the right, take turns at crossings, stop for you, and are ordinary vehicles once you touch them.
import { areaAt } from './areas.js'; import { THREE, V, scene, dyn, cam, uNight } from './world.js'; import { PI, sin, cos, abs, min, max, floor, hypot, clamp, rnd, isCity, CS, CARS } from './util.js';
import { P, feel, blocked } from './player.js'; import { vehicles, setBox, two, isPlane } from './vehicles.js'; import { hurt } from './health.js'; import { snd } from './audio.js';
export const TR = { count: 16, lane: 1.75, speed: 10.5, brake: 13, acc: 4.5, near: 60, far: 210 };
export const D = [[0, -1], [1, 0], [0, 1], [-1, 0]]; const IN = 7, cars = [], locks = new Map(), KIND = ['car', 'taxi', 'hatch', 'taxi', 'wagon', 'suv', 'coupe', 'car', 'pickup', 'van', 'truck', 'muscle', 'police'], KINDS = { plain: KIND, rich: ['car', 'coupe', 'suv', 'taxi', 'wagon', 'suv', 'coupe', 'car', 'muscle', 'van', 'truck', 'police', 'police'], rough: ['hatch', 'taxi', 'hatch', 'pickup', 'wagon', 'van', 'car', 'hatch', 'pickup', 'van', 'truck', 'muscle', 'wagon'] }, COL = CARS;
export const road = (i, j, d) => { const [x, z] = D[d]; if (z) { const r = z < 0 ? j - 1 : j; return isCity(i, r) && isCity(i - 1, r) } const c = x < 0 ? i - 1 : i; return isCity(c, j) && isCity(c, j - 1) }; // is there a street leaving crossing i,j that way
const at = (i, j, d, s, o) => { const [x, z] = D[d]; o.x = i * CS + x * s - z * TR.lane; o.z = j * CS + z * s + x * TR.lane; o.yaw = Math.atan2(-x, -z) };
const ways = (i, j, d) => [0, 0, 1, 3].map(t => (d + t) % 4).filter(q => road(i, j, q)), choose = (i, j, d) => { const l = ways(i, j, d), o = l.filter(q => ways(i + D[q][0], j + D[q][1], q).length), k = o.length ? o : l; return k.length ? k[floor(rnd(k.length))] : (d + 2) % 4 }; // at the end of the last street it turns round
export const traffic = cars, walkers = [], more = []; // more: other cars with their lights on
/* someone else takes the wheel */
export function release(c) { cars.splice(cars.indexOf(c), 1); if (c.lock) free(c); c.v.auto = null; return c.v }
/* a moving car meets you on foot */
export function knock(v, sp, k = 1.4, most = 18) { if (P.ride || P.p.y > v.box.y1 - .3 || P.p.y + 1.7 < v.y) return false; const fx = -sin(v.yaw), fz = -cos(v.yaw), a = P.p.x - v.x, b = P.p.z - v.z, f = a * fx + b * fz, l = a * fz - b * fx; if (abs(f) > 2.5 || abs(l) > 1.25) return false; const o = 1.6 * (l < 0 ? -1 : 1) - l; P.p.x += fz * o; P.p.z -= fx * o; P.board = null; P.v.set(fx * sp * .8 + fz * o * 3, 4.5, fz * sp * .8 - fx * o * 3); P.ground = false; P.air = .02; hurt(min(sp * k, most)); feel.kick(-.12, .1); snd.play('crash', .5); return true }
let n = 0, tryT = 0, now = 0;
export function clearTraffic() { cars.length = 0; locks.clear() }
function drop(c, keep) { cars.splice(cars.indexOf(c), 1); if (c.lock) free(c); c.v.auto = null; if (keep) { left.push(c.v); return } vehicles.delete(c.v.id); const i = dyn.indexOf(c.v.box); if (i >= 0) dyn.splice(i, 1) }
const left = []; // cars that stopped being traffic: tidied away once they are far behind
const free = c => { const l = locks.get(c.lock); if (l && --l.n <= 0) locks.delete(c.lock); c.lock = null };
function spawn() {
  const ci = Math.round(P.p.x / CS), cj = Math.round(P.p.z / CS), i = ci + floor(rnd(-3, 4)), j = cj + floor(rnd(-3, 4)), d = floor(rnd(4)); if (!road(i, j, d)) return; const o = {}, s = rnd(14, 44); at(i, j, d, s, o); const q = hypot(o.x - P.p.x, o.z - P.p.z); if (q > 195 || q < TR.near) return; const f = -(o.x - cam.position.x) * sin(P.yaw) - (o.z - cam.position.z) * cos(P.yaw); if (f > q * .3 && q < 130) return;
  for (const v of vehicles.values()) if (abs(v.x - o.x) < 9 && abs(v.z - o.z) < 9 && (v.auto || v.moved)) return; const type = KINDS[areaAt(o.x, o.z)][floor(rnd(KIND.length))], v = { id: 'tr' + n++, type, ...o, y: 0, col: type === 'taxi' ? 0xb98d2a : type === 'police' ? 0xcfd0cc : COL[floor(rnd(COL.length))], pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, ground: true, rest: true }; const c = { v, i, j, d, s, sp: 8, wait: 0, turn: null, lock: null, next: -1, due: 0, ask: null, want: TR.speed * rnd(.85, 1.15) }; v.auto = c; setBox(v); vehicles.set(v.id, v); dyn.push(v.box); cars.push(c);
}
/* one car more, on a free stretch of street as near as possible to x, z */
export function enter(type, col, x, z, want = 7.5) { const a = Math.round(x / CS), b = Math.round(z / CS); let m = 1e9, w = null; const o = {}; for (let i = a - 2; i <= a + 2; i++) for (let j = b - 2; j <= b + 2; j++) for (let d = 0; d < 4; d++) if (road(i, j, d)) for (const s of [16, 26, 36, 44]) { at(i, j, d, s, o); const q = hypot(o.x - x, o.z - z); if (q > m) continue; let ok = true; for (const v of vehicles.values()) if (abs(v.x - o.x) < 7 && abs(v.z - o.z) < 7 && (v.auto || v.moved || hypot(v.x - o.x, v.z - o.z) < 2.4)) { ok = false; break } if (ok) { m = q; w = [i, j, d, s] } } if (!w) return null; const [i, j, d, s] = w; at(i, j, d, s, o); const v = { id: 'tr' + n++, type, ...o, y: 0, col, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, ground: true, rest: true }, c = { v, i, j, d, s, sp: 5, wait: 0, turn: null, lock: null, next: -1, due: 0, ask: null, want }; v.auto = c; setBox(v); vehicles.set(v.id, v); dyn.push(v.box); cars.push(c); return c }
/* where the car will be after another q metres, round the corner too */
const path = (c, q, o) => { if (c.turn) { const k = c.turn, a = (k.t === undefined ? 0 : k.s) + q; if (a < k.L) return curve(k, a / k.L, o); return at(c.i, c.j, c.next, IN + a - k.L, o) } return at(c.i, c.j, c.d, c.s + q, o) };
const curve = (k, t, o) => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t, e = u * u, f = 2 * u * t, g = t * t; o.x = a * k.A.x + b * k.B.x + c * k.C.x + d * k.E.x; o.z = a * k.A.z + b * k.B.z + c * k.C.z + d * k.E.z; o.yaw = Math.atan2(-(e * (k.B.x - k.A.x) + f * (k.C.x - k.B.x) + g * (k.E.x - k.C.x)), -(e * (k.B.z - k.A.z) + f * (k.C.z - k.B.z) + g * (k.E.z - k.C.z))) };
const hits = [], pt = {}, me = { x0: 0, x1: 0, z0: 0, z1: 0 };
/* how far it can still go before something is in the way: whatever stands on its own path */
function clear(c) {
  const v = c.v; hits.length = 0; if (abs(P.p.y - v.y) < 2.2 && !on(v) && !P.ride) { const x = P.p.x + P.v.x * .25, z = P.p.z + P.v.z * .25; me.x0 = min(x, P.p.x) - .45; me.x1 = max(x, P.p.x) + .45; me.z0 = min(z, P.p.z) - .45; me.z1 = max(z, P.p.z) + .45; if (abs(x - v.x) < 30 && abs(z - v.z) < 30) hits.push(me) }
  for (const u of vehicles.values()) if (u !== v && abs(u.x - v.x) < 30 && abs(u.z - v.z) < 30 && abs(u.y - v.y) < 2) hits.push(u.box); for (const w of walkers) if (abs(w.x0 - v.x) < 30 && abs(w.z0 - v.z) < 30) hits.push(w); if (!hits.length) return 60;
  for (let q = 2.4; q < 28; q += 1.1) { path(c, q, pt); for (const b of hits) if (pt.x > b.x0 - 1.12 && pt.x < b.x1 + 1.12 && pt.z > b.z0 - 1.12 && pt.z < b.z1 + 1.12) return q - 3 } return 60;
}
/* is there space past crossing i,j in street d for one more car, behind those standing there and those already on their way. Nobody stops in the middle of a crossing */
function room(c, i, j, d) {
  const [x, z] = D[d], ahead = []; let end = 60; for (const u of vehicles.values()) { const a = u.x - i * CS, b = u.z - j * CS, s = a * x + b * z; if (u === c.v || s < 5 || s > 45 || abs(u.y - c.v.y) > 2) continue; const w = (u.box.x1 - u.box.x0) / 2, l = (u.box.z1 - u.box.z0) / 2; if (abs(b * x - a * z - TR.lane) > (x ? l : w) + 1.12) continue; if (hypot(u.vx, u.vz) < 2) end = min(end, s - (x ? w : l)); else ahead.push(s) }
  const k = i + ',' + j; let m = 0; for (const s of ahead) if (s < end) m++; for (const o of cars) if (o !== c && o.lock === k && o.next === d) m++; return end > 11 + 5.8 * m;
}
/* may it take crossing k, m metres ahead? Only the first in its queue, with a free way up to the line and space to leave again. Whoever came first goes first; cars going straight on may follow each other until somebody else has waited a while */
function claim(c, k, i, j, m, go) {
  c.ask = null; for (const o of cars) if (o !== c && !o.turn && !o.lock && o.i === c.i && o.j === c.j && o.d === c.d && o.s > c.s) return false; if (!c.due) c.due = now; if (go < m) return false;
  if (!room(c, i, j, c.next)) { if (now - c.due > 6) { c.due = now; c.next = choose(i, j, c.d) } return false } // that street stays full: try another
  c.ask = k; const l = locks.get(k), late = l ? now - 4 : c.due; if (l && !(l.d === c.d && c.next === c.d && l.s)) return false; for (const o of cars) if (o !== c && o.ask === k && o.due < min(late, c.due)) return false;
  locks.set(k, { d: c.d, n: (l?.n || 0) + 1, s: c.next === c.d }); c.lock = k; c.ask = null; c.due = 0; return true;
}
const on = v => P.ground && !P.ride && P.p.y > v.box.y1 - .25 && P.p.y < v.box.y1 + .4 && P.p.x > v.box.x0 - .3 && P.p.x < v.box.x1 + .3 && P.p.z > v.box.z0 - .3 && P.p.z < v.box.z1 + .3;
export function updateTraffic(dt) {
  now += dt;
  if ((tryT -= dt) < 0) { tryT = .12; if (cars.length < TR.count) spawn(); for (let i = left.length - 1; i >= 0; i--) { const v = left[i]; if (v === P.ride) continue; if (hypot(v.x - P.p.x, v.z - P.p.z) > TR.far) { left.splice(i, 1); vehicles.delete(v.id); const k = dyn.indexOf(v.box); if (k >= 0) dyn.splice(k, 1) } } }
  for (const c of [...cars]) {
    const v = c.v; if (!v.auto || !v.rest || P.ride === v) { drop(c, true); continue } if (hypot(v.x - P.p.x, v.z - P.p.z) > TR.far) { drop(c); continue }
    const riding = on(v), x0 = v.x, z0 = v.z; let go = clear(c), top = c.want;
    if (!c.turn) { // along a block, then wait for the crossing. One direction uses it at a time
      const rest = CS - IN - c.s, [x, z] = D[c.d], ni = c.i + x, nj = c.j + z; if (c.next < 0) c.next = choose(ni, nj, c.d); if (c.lock && c.wait > 2 && go < 1.5) { free(c); c.due = now } // held up before the crossing: let the others through
      if (rest < 9 && !c.lock && !claim(c, ni + ',' + nj, ni, nj, rest, go)) go = min(go, rest); if (c.next !== c.d) top = min(top, 4.5 + max(rest, 0) * .5)
    } else if (c.next !== c.d) top = min(top, 5.5);
    const vmax = Math.sqrt(max(0, 2 * TR.brake * .7 * max(0, go))), t = min(top, vmax); c.sp = t > c.sp ? min(t, c.sp + TR.acc * dt) : max(t, c.sp - TR.brake * dt * 1.6); if (go < .3) c.sp = 0; c.wait = go < 1.5 && c.sp < .5 ? c.wait + dt : 0; if (c.wait > 2.5 && hypot(v.x - P.p.x, v.z - P.p.z) < 14 && Math.random() < dt * .5) snd.play('horn');
    c.s += c.sp * dt;
    if (!c.turn && c.s >= CS - IN) { const [x, z] = D[c.d], A = {}, E = {}; c.i += x; c.j += z; at(c.i, c.j, c.d, -IN, A); at(c.i, c.j, c.next, IN, E); const h = c.next === c.d ? 4.6 : (c.next + 2) % 4 === c.d ? 6 : hypot(E.x - A.x, E.z - A.z) * .4, k = c.turn = { A, E, B: { x: A.x + x * h, z: A.z + z * h }, C: { x: E.x - D[c.next][0] * h, z: E.z - D[c.next][1] * h }, L: 0, s: c.s - CS + IN }; for (let n = 1, a = A; n <= 12; n++) { const b = {}; curve(k, n / 12, b); k.L += hypot(b.x - a.x, b.z - a.z); a = b } }
    if (c.turn) { const k = c.turn; k.s += c.s >= CS - IN && k.t === undefined ? 0 : c.sp * dt; const t = k.t = clamp(k.s / k.L, 0, 1); curve(k, t, v); if (t >= 1) { c.s = IN + k.s - k.L; c.d = c.next; c.next = -1; c.turn = null; if (c.lock) free(c); at(c.i, c.j, c.d, c.s, v) } } else at(c.i, c.j, c.d, c.s, v);
    v.vx = dt ? (v.x - x0) / dt : 0; v.vz = dt ? (v.z - z0) / dt : 0; v.s = c.sp; setBox(v);
    if (riding && !blocked(P.p.x + v.x - x0, P.p.y + .1, P.p.z + v.z - z0, 1.7)) { P.p.x += v.x - x0; P.p.z += v.z - z0 } // stand on the roof and it takes you along
    else if (c.sp > 1 && knock(v, c.sp)) c.sp = 0;
  }
  beams();
}
/* headlights: a warm pool on the road, two lamps in front and two behind */
let bm = null; const o = new THREE.Object3D();
function beams() {
  if (!bm) { const p = [], c = [], tri = (a, b, d, ca, cb, cd) => { p.push(...a, ...b, ...d); c.push(...ca, ...cb, ...cd) }, W = [.3, .25, .16], Z = [0, 0, 0], lamp = (x, y, z, r, k, s) => { for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 * s, b = (i + 1) / 8 * PI * 2 * s; tri([x, y, z], [x + cos(a) * r, y + sin(a) * r, z], [x + cos(b) * r, y + sin(b) * r, z], k, Z, Z) } }; for (const s of [-1, 1]) { lamp(s * .64, .7, -2.32, .34, [1.6, 1.4, 1], -1); lamp(s * .66, .78, 2.34, .26, [1.3, .12, .08], 1); for (let i = 0; i < 14; i++) { const e = a => [s * .7 + cos(a) * 1.7, .05, -6.2 + sin(a) * 3.9]; tri([s * .62, .05, -4.6], e(i / 14 * PI * 2), e((i + 1) / 14 * PI * 2), W, Z, Z) } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); bm = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }), 40); bm.frustumCulled = false; scene.add(bm) }
  const k = clamp(uNight.value - .15, 0, 1); let i = 0; if (k > .02) { const l = [...cars.map(c => c.v), ...more]; if (P.ride && !two(P.ride) && !isPlane(P.ride)) l.push(P.ride); for (const v of l) if (i < 40) { o.position.set(v.x, v.y, v.z); o.rotation.set(v.pitch, v.yaw, 0, 'YXZ'); o.updateMatrix(); bm.setMatrixAt(i++, o.matrix) } bm.material.color.setScalar(k); bm.instanceMatrix.needsUpdate = true } bm.count = i;
}
