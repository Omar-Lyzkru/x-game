// The police: a wanted level, patrol cars that hunt you through the streets, officers on foot, roadblocks, and getting away or getting caught.
import { at as areaOf } from './areas.js'; import { THREE, V, scene, dyn, cam, alarm, ray, terrain, footing, chunks, key, gatherBoxes, uNight } from './world.js';
import { caught } from './boom.js'; import { T, PI, sin, cos, abs, min, max, floor, hypot, clamp, damp, exp, rnd, sign, topOf, isCity, CS } from './util.js';
import { G, opt, ui } from './state.js'; import { P, feel } from './player.js'; import { vehicles, setBox, clash, dismount, two } from './vehicles.js'; import { D, more, release, traffic, knock } from './traffic.js';
import { hurt } from './health.js'; import { snd } from './audio.js'; import { hooks, events, meet } from './viewmodel.js'; import { shops, sirenLevel } from './places.js'; import { person, pose } from './people.js'; import { lit } from './lamps.js'; import { part, sparks } from './fx.js'; import { say } from './talk.js';

export const PO = { cars: [0, 1, 2, 3, 4, 6], speed: [0, 27, 32, 37, 41, 44], sight: 85, foot: 48, run: 7.5, arm: 1.45, back: 2.3, hide: n => 8 + 5 * n, crew: [0, 1, 1, 2, 2, 2], men: 7 };
export const W = { heat: 0, loot: 0, seen: false, eta: 0, hid: 0, grab: 0, bust: 0, took: 0, shots: 0, last: V(), car: null, block: 0 };
export const units = [], men = []; const wrecks = []; let made = 0, next = 0, off = 0; // off: seconds since the chase ended
export const stars = () => floor(W.heat + 1e-6), hideLeft = () => max(0, PO.hide(stars()) - W.hid);
const target = () => P.ride || P.p, wrap = a => ((a + PI) % T + T) % T - PI, inCity = (x, z) => [-20, 20].some(a => [-20, 20].some(b => isCity(floor((x + a) / CS), floor((z + b) / CS)))), playerSpeed = () => hypot(P.v.x, P.v.z);

/* ---------- crimes ---------- */
const CRIME = { shot: [0, .05], till: [2, .1], clerk: [2, .2], vault: [3, .1], cash: [3, .15], officer: [2, .5], wreck: [3, .4], steal: [2, .4], deal: [1, .2], haul: [2, .2] }; // at least this many stars, and this much more
export const elsewhere = []; // who else keeps the law: true from one of them means it is theirs to deal with
export function crime(kind, n = 0, f) {
  for (const e of elsewhere) if (e(kind, n, f)) return;
  if (!opt.police || W.bust > 0 || kind === 'shot' && PO.excuse?.()) return; const was = stars(); // nobody minds shots at thieves
  if (kind === 'shot') { // a few shots in town are fine, and so is shooting the ground to jump
    if (f?.y < -.5) return; if (was) { W.last.copy(P.p); W.hid = min(W.hid, 2) } else { if (!inCity(P.p.x, P.p.z) || (W.shots += 1) < areaOf(P.p.x, P.p.z).shots) return; W.heat = max(W.heat, 1) }
  }
  const [least, more] = CRIME[kind]; W.heat = clamp(max(W.heat + (kind === 'shot' && !was ? 0 : more), least), 0, 5.4); W.loot += n; W.last.copy(P.p); W.hid = 0;
  if (!was && stars()) { W.eta = units.length ? 0 : (11 - stars()) * areaOf(P.p.x, P.p.z).eta; W.car = P.ride; W.block = 12; next = 0; off = 0; snd.play('wanted'); ui.toast('The police are on their way') }
}
/* gave up, or passed out: they take back what you stole */
export function lost() { if (!stars()) return; W.took = min(G.cash, W.loot); G.cash -= W.took; if (W.took) { ui.cash(-W.took); ui.toast(`The police took back $${W.took}`) } end() }
function end() { W.heat = W.loot = W.hid = W.grab = W.eta = W.shots = 0; W.seen = false; off = 0; for (const u of units) { u.job = 'leave'; u.t = 0 } for (const m of men) m.job = 'leave' }
/* nobody knows any more which car you are in */
export const forget = () => { if (stars()) end() };
function bust() { if (P.ride) dismount(); W.took = min(G.cash, W.loot); G.cash -= W.took; W.fine = PO.fine(); W.bust = 3; snd.play('cuffs'); { let b = null, q = 9; for (const m of men) { const d = hypot(m.p.x - P.p.x, m.p.z - P.p.z); if (d < q) { q = d; b = m } } if (b) say(b.o, 'caught') } feel.kick(-.2, .1); end() }
export const bustDark = () => W.bust > 0 ? clamp(min((3 - W.bust) * .9, W.bust * 1.4), 0, .96) : 0;
export const record = () => stars() ? { heat: W.heat, loot: W.loot } : null;
export function restore(h) { if (!h || !opt.police) return; W.heat = clamp(+h.heat || 0, 0, 5.4); W.loot = max(0, h.loot | 0); W.last.copy(P.p); W.eta = 8; W.car = null }
PO.fine = () => 0; // what a night in a cell costs: bank.js fills it in
export function clearPolice() { for (const m of men) { scene.remove(m.g); pool.push(m.o) } men.length = units.length = more.length = wrecks.length = 0; end(); W.bust = 0; snd.wail(0, false, 0) }

/* ---------- finding the way: every crossing knows how many blocks it is from the goal ---------- */
/* a street leaving crossing i,j: 0 when there is none. At the edge of town only one half is paved, and lean says which side to keep to */
const sides = (i, j, d) => { const [x, z] = D[d]; if (z) { const r = z < 0 ? j - 1 : j; return [isCity(i, r), isCity(i - 1, r)] } const c = x < 0 ? i - 1 : i; return [isCity(c, j), isCity(c, j - 1)] }, road = (i, j, d) => { const [a, b] = sides(i, j, d); return a || b }, lean = (i, j, d) => { const [a, b] = sides(i, j, d); return a && b ? 0 : a ? 3 : -3 };
const far = new Map(), id = (i, j) => i + ',' + j; let goal = { x: 0, z: 0, i: 0, j: 0, k: 0 }, plan = 0;
/* the nearest street to a point: crossing i,j and the direction d (east or south) of the block it is on */
function street(x, z) {
  const i = floor(x / CS), j = floor(z / CS); let b = null, bd = 1e9; for (const [a, c, d] of [[i, j, 1], [i, j + 1, 1], [i, j, 2], [i + 1, j, 2]]) { if (!road(a, c, d)) continue; const q = d === 1 ? abs(z - c * CS) : abs(x - a * CS); if (q < bd) { bd = q; b = { i: a, j: c, d, gap: q } } } if (b) { const o = lean(b.i, b.j, b.d); b.x = b.d === 1 ? x : b.i * CS + o; b.z = b.d === 1 ? b.j * CS + o : z } return b;
}
function map(x, z) {
  far.clear(); const s = street(x, z); goal = s; if (!s) return; const [dx, dz] = D[s.d], q = [[s.i, s.j], [s.i + dx, s.j + dz]], on = s.d === 1 ? (x - s.i * CS) / CS : (z - s.j * CS) / CS; far.set(id(...q[0]), on); far.set(id(...q[1]), 1 - on);
  for (let n = 0; n < q.length && n < 500; n++) { const [i, j] = q[n], f = far.get(id(i, j)); for (let d = 0; d < 4; d++) { const a = i + D[d][0], b = j + D[d][1]; if (abs(a - s.i) > 9 || abs(b - s.j) > 9 || !road(i, j, d)) continue; const o = far.get(id(a, b)); if (o === undefined || o > f + 1.001) { far.set(id(a, b), f + 1); q.push([a, b]) } } }
}
const cost = (i, j) => far.get(id(i, j)) ?? 99;
/* where a car should aim: straight at the goal when it is on the same block, else at the next crossing */
function route(u) {
  const v = u.v, s = street(v.x, v.z); if (!s || !goal) return null; if (s.gap > 7.5) { if (hypot(goal.x - v.x, goal.z - v.z) < 14) return null; return { x: s.x, z: s.z, d: s.gap + 6, turn: 0, next: true, off: true } } const [dx, dz] = D[s.d], a = [s.i, s.j], b = [s.i + dx, s.j + dz]; if (u.job === 'hunt' && min(cost(...a), cost(...b)) > 90) return null; // no street leads there
  if (u.job !== 'hunt') { if (!u.to || hypot(u.to[0] * CS - v.x, u.to[1] * CS - v.z) < 12 || hypot(u.to[0] * CS - v.x, u.to[1] * CS - v.z) > 80) { const e = u.to || (rnd() < .5 ? a : b), l = [0, 1, 2, 3].filter(d => road(e[0], e[1], d) && (d + 2) % 4 !== u.d), at = u.job === 'leave' ? null : W.last, r = l.map(d => [d, at ? hypot((e[0] + D[d][0]) * CS - at.x, (e[1] + D[d][1]) * CS - at.z) + rnd(110) : rnd()]).sort((p, q) => p[1] - q[1])[0]; if (!r) { u.to = b; u.d = -1 } else { u.d = r[0]; u.to = [e[0] + D[r[0]][0], e[1] + D[r[0]][1]] } } return line(u, v, u.to, true) }
  const na = hypot(a[0] * CS - v.x, a[1] * CS - v.z), nb = hypot(b[0] * CS - v.x, b[1] * CS - v.z), n = na < nb ? a : b, at = min(na, nb);
  if (s.i === goal.i && s.j === goal.j && s.d === goal.d) { u.to = null; return { x: goal.x, z: goal.z, d: hypot(goal.x - v.x, goal.z - v.z), turn: 0 } }
  if (at < 11) { let m = null, mc = 1e9; for (let d = 0; d < 4; d++) { if (!road(n[0], n[1], d)) continue; const e = [n[0] + D[d][0], n[1] + D[d][1]], same = goal.d === (d & 1 ? 1 : 2) && ((goal.i === n[0] && goal.j === n[1]) || (goal.i === e[0] && goal.j === e[1])) && (d === 1 || d === 2 ? goal.i === n[0] && goal.j === n[1] : goal.i === e[0] && goal.j === e[1]), c = same ? -1 : cost(...e); if (c < mc) { mc = c; m = same ? 'goal' : e } } if (m === 'goal') { u.to = null; return { x: goal.x, z: goal.z, d: hypot(goal.x - v.x, goal.z - v.z), turn: 0, from: n } } if (m) u.to = m } // at a crossing: pick the street that leads there
  else if (!u.to || !((u.to[0] === a[0] && u.to[1] === a[1]) || (u.to[0] === b[0] && u.to[1] === b[1]))) u.to = na / CS + cost(...a) < nb / CS + cost(...b) ? a : b;
  else { const o = u.to[0] === a[0] && u.to[1] === a[1] ? b : a; if (hypot(o[0] * CS - v.x, o[1] * CS - v.z) / CS + cost(...o) + .7 < hypot(u.to[0] * CS - v.x, u.to[1] * CS - v.z) / CS + cost(...u.to)) u.to = o } return line(u, v, u.to);
}
/* a point some way ahead on the right-hand side of the street that leads to crossing n */
function line(u, v, n, slow) {
  const x = n[0] * CS, z = n[1] * CS, dx = x - v.x, dz = z - v.z, h = abs(dx) > abs(dz), sx = h ? sign(dx) : 0, sz = h ? 0 : sign(dz), d = h ? abs(dx) : abs(dz), look = min(d, 9 + abs(v.s || 0) * .4), w = lean(n[0], n[1], h ? sx > 0 ? 3 : 1 : sz > 0 ? 0 : 2), o = w ? (h ? w * sx : -w * sz) : 1.5; let mc = 1e9, m = null; if (!slow) for (let q = 0; q < 4; q++) if (road(n[0], n[1], q)) { const c = cost(n[0] + D[q][0], n[1] + D[q][1]); if (c < mc) { mc = c; m = D[q] } }
  return { x: (h ? v.x + sx * look : x) - sz * o, z: (h ? z : v.z + sz * look) + sx * o, d, turn: m ? m[0] * sx + m[1] * sz > .5 ? 0 : 1 : slow ? 1 : 0, next: true };
}

/* ---------- seeing you ---------- */
const eye = V(), dir = V();
function sees(x, y, z, range) {
  const t = P.p, dx = t.x - x, dz = t.z - z, dy = t.y + 1.1 - y, d = hypot(dx, dy, dz); if (P.ride && W.car !== P.ride && !W.seen) range *= .28; if (d > range) return false; if (d < 2) return true;
  eye.set(x, y, z); dir.set(dx / d, dy / d, dz / d); for (let i = 0, a = 0; i < 4; i++) { const h = ray(eye, dir, d - a - .4); if (!h) return true; if (!h.kind.veh) return false; a += h.t + .6; if (a > d - .5) return true; eye.addScaledVector(dir, h.t + .6) } return true; // looks past cars
}

/* ---------- patrol cars ---------- */
function newUnit(v, o = {}) { const u = { v, crew: PO.crew[max(1, stars())], out: 0, job: 'hunt', hp: 100, t: rnd(.2), see: false, stuck: 0, back: 0, jam: 0, to: null, d: -1, near: [], bias: 0, side: units.length % 2 ? 1 : -1, wait: 0, ...o }; v.ai = { f: 0, r: 0, hand: false, hold: false }; v.full = true; v.rest = false; units.push(u); return u }
const mkCar = (x, z, yaw) => { const v = { id: 'po' + made++, type: 'police', x, y: terrain(x, z), z, yaw, col: 0xe8eaf0, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, s: 0, ground: true, rest: false }; setBox(v); vehicles.set(v.id, v); dyn.push(v.box); return v };
const dropCar = v => { vehicles.delete(v.id); const i = dyn.indexOf(v.box); if (i >= 0) dyn.splice(i, 1) };
const free = (x, z, r = 5) => { for (const v of vehicles.values()) if (abs(v.x - x) < r && abs(v.z - z) < r) return false; return true };
export const hidden = (x, z) => { const dx = x - cam.position.x, dz = z - cam.position.z, d = hypot(dx, dz), f = -dx * sin(P.yaw) - dz * cos(P.yaw); if (f < d * .25) return true; eye.set(x, terrain(x, z) + 1.4, z); dir.copy(cam.position).sub(eye).normalize(); return !!ray(eye, dir, d - 1) };
function send() {
  const n = stars(), t = target(); if (units.filter(u => !u.block).length >= PO.cars[n]) return; { const c = traffic.find(c => c.v.type === 'police' && hypot(c.v.x - t.x, c.v.z - t.z) < 130); if (c) { const v = release(c); newUnit(v); return } } // a patrol that happens to be close
  for (let k = 0; k < 14; k++) { const a = rnd(T), r = rnd(85, 165), x = t.x + cos(a) * r, z = t.z + sin(a) * r, s = street(x, z); let px, pz, yaw; if (s) { px = s.x; pz = s.z; const m = s.d === 1 ? 'x' : 'z', q = s[m] - (m === 'x' ? s.i : s.j) * CS; if (q < 10 || q > 54) continue; const e = t[m] > s[m] ? 1 : -1; yaw = s.d === 1 ? -e * PI / 2 : e > 0 ? PI : 0; if (!lean(s.i, s.j, s.d)) { if (s.d === 1) pz += e * 1.6; else px -= e * 1.6 } } else { px = x; pz = z; yaw = Math.atan2(x - t.x, z - t.z); if (!clearAt(px, pz)) continue }
    const d = hypot(px - t.x, pz - t.z); if (d < 70 || d > 190 || !chunks.has(key(floor(px / CS), floor(pz / CS))) || !free(px, pz) || !hidden(px, pz)) continue; const v = mkCar(px, pz, yaw), s0 = 12; v.vx = -sin(yaw) * s0; v.vz = -cos(yaw) * s0; newUnit(v); return }
}
const tmp = [], tp = V(); export function clearAt(x, z) { gatherBoxes(tmp, tp.set(x, terrain(x, z), z), 3); return !tmp.some(b => b.x1 > x - 2.6 && b.x0 < x + 2.6 && b.z1 > z - 2.6 && b.z0 < z + 2.6) }
/* two cars across the street, a block or two ahead of you */
function blockade() {
  const t = target(), h = abs(P.v.x) > abs(P.v.z), s = street(t.x, t.z); if (!s || s.gap > 7 || (s.d === 1) !== h) return; const e = sign(h ? P.v.x : P.v.z), d = h ? e > 0 ? 1 : 3 : e > 0 ? 2 : 0, m = h ? t.x : t.z; let i = h ? (e > 0 ? Math.ceil(m / CS) : floor(m / CS)) : s.i, j = h ? s.j : e > 0 ? Math.ceil(m / CS) : floor(m / CS); if (abs((h ? i : j) * CS - m) < 34) { i += D[d][0]; j += D[d][1] } if (!road(i, j, d) || !road(i, j, (d + 2) % 4)) return;
  const x = i * CS + D[d][0] * 11, z = j * CS + D[d][1] * 11, q = hypot(x - t.x, z - t.z); if (q < 55 || q > 175 || !chunks.has(key(floor(x / CS), floor(z / CS)))) return; const l = [-2.75, 2.75].map(o => [x + (h ? 0 : o), z + (h ? o : 0)]); if (l.some(([a, b]) => !free(a, b, 4.4))) return; W.block = 16; for (const [k, [a, b]] of l.entries()) newUnit(mkCar(a, b, (h ? 0 : PI / 2) + k * PI + rnd(-.12, .12)), { block: true, crew: 1 });
}
/* is there room for a car on this heading? Returns how far */
export function room(u, a, len) { const v = u.v, fx = -sin(a), fz = -cos(a); for (let q = 3; q <= len; q += 1.6) { const x = v.x + fx * q, z = v.z + fz * q; for (const b of u.near) if (x > b.x0 - 1.15 && x < b.x1 + 1.15 && z > b.z0 - 1.15 && z < b.z1 + 1.15 && topOf(b, x, z) > v.y + .72 && b.y0 < v.y + 1.4 && b !== v.box && b.veh !== P.ride) return q } return len + 1 }
function steer(u, dt) {
  const v = u.v, A = v.ai, n = stars(), t = target(), d = hypot(t.x - v.x, t.z - v.z), sp = hypot(v.vx, v.vz), s = v.s || 0; A.hand = A.hold = false; A.f = A.r = 0; if (W.bust > 0) { A.hold = true; return } // they stop where they are while you are led away
  if (u.hp <= 0) { A.hold = true; if (Math.random() < dt * 14) part(v.x - sin(v.yaw) * 1.6, v.y + 1, v.z - cos(v.yaw) * 1.6, rnd(-.4, .4), rnd(1, 2.4), rnd(-.4, .4), 0x50505a, .3, 1.6, { al: .5, grow: 1.1 }); return }
  if (u.block) { A.hold = true; const gone = (t.x - v.x) * P.v.x + (t.z - v.z) * P.v.z > 0; if (d < 16 || (gone && d < 60)) u.near_ = true; if (u.near_ && (gone && d > 14 || playerSpeed() < 4 || u.job !== 'hunt')) u.block = false; return }
  if (u.out > 0 && u.wait < 9) { A.hold = true; if (P.ride && playerSpeed() > 6 || d > 34 || u.wait < 0) u.wait += dt; return } if (u.out > 0) u.out = 0; u.wait = 0;
  const hot = u.job === 'hunt', straight = hot && u.see && d < 75 && abs(t.y - v.y) < 9; let g = null, want = PO.speed[n] || 11;
  if (straight) { const k = clamp(d / max(sp, 8), 0, .9); g = { x: t.x + P.v.x * k, z: t.z + P.v.z * k, d, turn: 0 }; if (P.ride) { if (d < 13) want = min(want, playerSpeed() + (n > 1 ? 7 : 3)) } else { const stop = 6.5; want = min(want, max(0, Math.sqrt(max(0, 2 * 12 * (d - stop)))) + playerSpeed() * .7); if (d < stop + 1 && playerSpeed() < 9) want = 0; if (playerSpeed() > 6) { g.x += cos(v.yaw) * 2.6 * u.side; g.z -= sin(v.yaw) * 2.6 * u.side } } } // comes alongside instead of running you over
  else { g = route(u); if (!g) { const q = hot ? W.last : { x: v.x - sin(v.yaw) * 30, z: v.z - cos(v.yaw) * 30 }; g = { x: q.x, z: q.z, d: hypot(q.x - v.x, q.z - v.z), turn: 0 } } if (g.next && g.turn) want = min(want, Math.sqrt(81 + 2 * 13 * max(0, g.d - 13))); if (!hot) want = min(want, u.job === 'leave' ? 12 : 17); else if (!g.next && g.d < 26) { want = min(want, max(0, g.d - 6.5) * .8 + (g.d > 8 ? 3 : 0)); if (g.d < 9) { u.arrived = true; if (sp < 2 && u.crew && !u.looked && hypot(W.last.x - v.x, W.last.z - v.z) < 34) { u.looked = true; u.wait = -14; getOut(u, 9) } } } }
  if (!isCity(floor(v.x / CS), floor(v.z / CS))) want = min(want, 27);
  // steer round what is in the way
  const to = Math.atan2(v.x - g.x, v.z - g.z); if ((u.look = (u.look || 0) - dt) < 0) { u.look = .1; gatherBoxes(u.near, tp.set(v.x, v.y, v.z), 10 + sp * .7); const len = clamp(min(g.next ? 60 : g.d - 3, 11 + sp * .5), 5, 28); let best = 0, score = -1e9; for (const a of [0, .16, -.16, .34, -.34, .58, -.58, .95, -.95]) { const r = room(u, to + a, len), q = r - abs(a) * len * .24 - abs(a - u.bias) * .9; if (q > score) { score = q; best = a; u.free = r } } u.bias = best }
  const e = wrap(to + u.bias - v.yaw); A.r = clamp(-e * 2.6, -1, 1); if (abs(e) > .5) want = min(want, abs(e) > 1.3 ? 7 : 12); if (abs(e) > .75 && s > 9) A.hand = true; if (u.free < 24) want = min(want, 4 + u.free * 1.1);
  if (g.off && abs(e) > 1.9) { const e2 = wrap(to + PI - v.yaw); if (s > 1) { A.f = -1; return } A.f = -1; A.r = clamp(e2 * 2.6, -1, 1); if (sp > 6) A.f = 0; if ((u.stuck += sp < .8 ? dt : -dt * 3) < 1.4) return; u.stuck = 0; u.jam++ } // nose first in an alley: back out of it
  if (u.back > 0) { u.back -= dt; A.f = -1; A.r = clamp(e * 2, -1, 1); if (s > 1) A.r = 0; return }
  if (want < 1) { if (s > 1) A.f = -1; else A.hold = true } else A.f = s < want - .4 ? 1 : s > want + 2.5 ? -1 : 0;
  if (want > 3 && abs(s) < 1.3) { u.stuck += dt; if (u.stuck > .9) { u.stuck = 0; u.jam++; u.back = rnd(.8, 1.5); u.bias = 0 } } else if (sp > 6) { u.stuck = 0; u.jam = max(0, u.jam - dt * .3) }
}

/* ---------- officers on foot ---------- */
const pool = [];
export function initPolice() { // built once, so nobody has to be made in the middle of a chase
  for (let i = 0; i < PO.men; i++) { pool.push(person({ job: 'police', seed: i * 3.7 + .5 })) }
  const was = hooks.hit; hooks.hit = (f, len) => was(f, len) || hitMan(f, len); events.veh = shotCar; caught.push((p, r, o) => { for (const m of men) { const x = m.p.x - p.x, z = m.p.z - p.z, d = hypot(x, m.p.y + .9 - p.y, z); if (d < r && m.down <= 0) fall(m, x / (d || 1) * 6, z / (d || 1) * 6) } if (o.mine && !o.small && isCity(floor(p.x / CS), floor(p.z / CS))) crime('vault') });
}
export function shotCar(v, n) { const u = units.find(u => u.v === v); if (!u || u.hp <= 0) return; u.hp -= n; if (u.hp <= 0) { crime('wreck'); snd.play('crash', .6); if (u.crew) getOut(u, 9); v.full = false } }
function hitMan(f, len) { for (const m of men) { if (m.down > 0) continue; const x = m.p.x - cam.position.x, y = m.p.y + 1.05 - cam.position.y, z = m.p.z - cam.position.z, t = x * f.x + y * f.y + z * f.z; if (t < 0 || t > len || hypot(x - f.x * t, (y - f.y * t) * .38, z - f.z * t) > .36) continue; const h = ray(cam.position, f, t); if (h && h.t < t - .5) continue; fall(m, f.x * 3, f.z * 3); return true } return false }
export function fall(m, x, z) { m.down = 8; m.v.set(x, 2.5, z); snd.play('yelp'); say(m.o, 'hurt', 20); crime('officer') }
function getOut(u, max_ = 1) {
  for (let k = 0; k < max_ && u.crew > 0 && men.length < PO.men; k++) { const v = u.v; let put = null; for (const s of u.side > 0 ? [-1, 1] : [1, -1]) { const x = v.x + cos(v.yaw) * 1.55 * s - sin(v.yaw) * .3 * k, z = v.z - sin(v.yaw) * 1.55 * s - cos(v.yaw) * .3 * k; gatherBoxes(tmp, tp.set(x, v.y, z), 1.5); if (!tmp.some(b => b !== v.box && x + .3 > b.x0 && x - .3 < b.x1 && z + .3 > b.z0 && z - .3 < b.z1 && topOf(b, x, z) > v.y + .6 && b.y0 < v.y + 1.7)) { put = [x, z, s]; break } } if (!put) return; u.crew--; u.out++; const o = pool.pop(); if (!o) return; const m = { o, g: o.g, u, p: V(put[0], v.y, put[1]), v: V(), yaw: v.yaw, sp: 0, step: 0, down: 0, job: 'chase', see: true, t: 0, near: [], dodge: 0, dt: 0, lie: 0, reach: 0 }; m.g.position.copy(m.p); m.g.visible = true; scene.add(m.g); men.push(m); if (rnd() < .6) say(o, 'cop', 40); snd.play('door'); u.side *= -1 }
}
function gone(m) { scene.remove(m.g); men.splice(men.indexOf(m), 1); pool.push(m.o); if (m.u) m.u.out = max(0, m.u.out - 1) }
/* where a point is seen from a shop's door: u metres in, v metres to the side */
function inside(s, q) { const l = hypot(s.mid.x - s.door.x, s.mid.z - s.door.z), x = (s.mid.x - s.door.x) / l, z = (s.mid.z - s.door.z) / l, a = q.x - s.door.x, b = q.z - s.door.z, u = a * x + b * z, v = a * z - b * x; return { x, z, u, v, in: u > .9 && u < 2 * l - .8 && abs(v) < s.r * .81 } }
const solid = (b, q) => q.x + .28 > b.x0 && q.x - .28 < b.x1 && q.z + .28 > b.z0 && q.z - .28 < b.z1 && b.y0 < q.y + 1.75 && topOf(b, q.x, q.z) > q.y + .62;
function walk(m, dt) {
  const p = m.p, t = P.p, d = hypot(t.x - p.x, t.z - p.z), dy = t.y - p.y, first = !men.some(o => o !== m && o.down <= 0 && o.job === m.job && hypot(o.p.x - t.x, o.p.z - t.z) < d), stop = first ? PO.arm : PO.back, // the nearest one takes hold of you at arm's length, the others stand back
    car = m.u && units.includes(m.u) && m.u.hp > 0 ? m.u.v : null; m.t -= dt; m.dodge -= dt;
  if (m.t < 0) { m.t = rnd(.12, .22); gatherBoxes(m.near, p, 3); m.see = m.job === 'chase' && sees(p.x, p.y + 1.55, p.z, PO.foot) && !m.near.some(b => p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1 && b.y0 < p.y + 1.5 && topOf(b, p.x, p.z) > p.y + 1.6) }
  if (m.down > 0) { m.down -= dt; m.v.x *= exp(-4 * dt); m.v.z *= exp(-4 * dt) }
  else {
    let gx, gz, run = PO.run, home = false; const away = P.ride && playerSpeed() > 5 && d > 9 || d > 38;
    if (W.bust > 0 && d < 9) { gx = t.x; gz = t.z; run = 3 }
    else if (m.job === 'leave' || away) { if (car && hypot(car.x - p.x, car.z - p.z) < 60) { gx = car.x; gz = car.z; home = true; if (hypot(max(car.box.x0 - p.x, 0, p.x - car.box.x1), max(car.box.z0 - p.z, 0, p.z - car.box.z1)) < .75 || m.job === 'leave' && off > 20 && hidden(p.x, p.z) /* could not find the way back, and you are not looking */) { m.u.crew++; m.u.wait = 0; gone(m); snd.play('door'); return } } else { gx = p.x - sin(m.yaw) * 5; gz = p.z - cos(m.yaw) * 5; run = 2; if (d > 60 && hidden(p.x, p.z) || d > 130) { gone(m); return } } if (m.job === 'leave' && off > 14 && d > 25 && (off > 40 || hidden(p.x, p.z))) { gone(m); return } }
    else { const g = m.see ? t : W.last; gx = g.x; gz = g.z; if (!m.see && hypot(gx - p.x, gz - p.z) < 2.5) { gx = p.x - sin(m.yaw) * 4 + rnd(-3, 3); gz = p.z - cos(m.yaw) * 4 + rnd(-3, 3); run = 3 }
      if (abs(dy) > 1.6 && d < 4) run = 0 }
    for (const s of shops.values()) if (hypot(p.x - s.mid.x, p.z - s.mid.z) < 50) { // through the front door, and through the vault door
      const a = inside(s, p), b = inside(s, { x: gx, z: gz }), w = s.vault ? hypot(s.vault.x - s.door.x, s.vault.z - s.door.z) : 0; let u, v = 0;
      if (a.in !== b.in) { if (a.in && w && a.u > w) u = abs(a.v) < .9 ? w - 1.6 : w + 1.4; else u = a.in ? abs(a.v) < .8 && a.u < 3.6 ? -1.6 : 2.6 : abs(a.v) < .8 && a.u > -1.6 ? 3.2 : -.2 }
      else if (a.in && w && a.u > w !== b.u > w) { const o = a.u > w ? 1 : -1; u = abs(a.v) < .9 && abs(a.u - w) < 2.4 ? w - o * 1.8 : w + o * 1.2 } else continue;
      gx = s.door.x + a.x * u; gz = s.door.z + a.z * u; break }
    let a = Math.atan2(p.x - gx, p.z - gz); if (m.dodge > 0) a += m.turn; m.yaw += clamp(wrap(a - m.yaw), -9 * dt, 9 * dt); if (!home && (m.job === 'chase' || W.bust > 0) && !P.ride && d < stop + .3 && abs(dy) < 1.4) run *= clamp((d - stop) / .3, 0, 1); else if (!home && d < 1.1 && abs(dy) < 1.4) run = 0; m.sp += clamp(run - m.sp, -(d < 3 ? 60 : 30) * dt, 16 * dt); m.v.x = -sin(m.yaw) * m.sp; m.v.z = -cos(m.yaw) * m.sp;
  }
  // walls push out, low steps are climbed, and nobody floats
  const x0 = p.x, z0 = p.z; p.x += m.v.x * dt; p.z += m.v.z * dt; if (m.down <= 0) { if (!P.ride && d < PO.arm - .15 && d > .01 && abs(dy) < 1.5) { const k = min(PO.arm - .15 - d, 3 * dt) / d; p.x -= (t.x - p.x) * k; p.z -= (t.z - p.z) * k; if (d < .8) { P.v.x += (t.x - p.x) / d * 40 * dt; P.v.z += (t.z - p.z) / d * 40 * dt } } for (const o of men) { if (o === m || o.down > 0) continue; const x = p.x - o.p.x, z = p.z - o.p.z, q = hypot(x, z) || .01; if (q < 1 && abs(o.p.y - p.y) < 1.5) { const k = min(1 - q, 2.5 * dt) / q; p.x += (x || .01) * k; p.z += z * k } } } let g = footing(p.x, p.z), bump = false; for (const b of m.near) { const R = .3; if (p.x + R <= b.x0 || p.x - R >= b.x1 || p.z + R <= b.z0 || p.z - R >= b.z1) continue; if (d < PO.arm && !P.ride && units.some(u => u.v.box === b)) continue; /* a car rolling up behind does not push them into your face */ const top = topOf(b, p.x, p.z); if (top <= p.y + .62) { g = max(g, top); continue } if (b.y0 >= p.y + 1.75) continue; bump = true; if (b !== car?.box && top < p.y + 1.3 && m.v.y === 0 && m.sp > 2) m.v.y = 5.8; const e = [p.x + R - b.x0, b.x1 - p.x + R, p.z + R - b.z0, b.z1 - p.z + R], i = e.indexOf(min(...e)); if (i < 2) p.x += i ? e[1] : -e[0]; else p.z += i === 2 ? -e[2] : e[3] }
  if (bump && m.near.some(b => solid(b, p))) { if (!m.near.some(b => solid(b, { x: x0, y: p.y, z: z0 }))) { p.x = x0; p.z = z0 } else { m.see = false; let b = null; for (const q of m.near) if (solid(q, p) && (!b || q.y1 > b.y1)) b = q; if (b) { const e = [p.x + .31 - b.x0, b.x1 - p.x + .31, p.z + .31 - b.z0, b.z1 - p.z + .31], i = e.indexOf(min(...e)); if (i < 2) p.x += i ? e[1] : -e[0]; else p.z += i === 2 ? -e[2] : e[3] } } }
  m.v.y -= 26 * dt; p.y += m.v.y * dt; if (p.y <= g || (m.v.y <= 0 && p.y - g < .4)) { p.y = g; m.v.y = 0 } const went = hypot(p.x - x0, p.z - z0); if (bump && m.sp > 3 && went < m.sp * dt * .45) { m.reach += dt; if (m.reach > .18 && m.dodge <= 0) { m.turn = (rnd() < .5 ? -1 : 1) * rnd(1, 1.9); m.dodge = rnd(.35, .9); m.reach = 0 } } else m.reach = 0;
  if (P.ride && m.down <= 0 && playerSpeed() > 5) { const v = P.ride, fx = -sin(v.yaw), fz = -cos(v.yaw), a = p.x - v.x, b = p.z - v.z; if (abs(a * fx + b * fz) < 2.5 && abs(a * fz - b * fx) < 1.2 && abs(p.y - v.y) < 1.5) { fall(m, P.v.x * .8, P.v.z * .8); snd.play('punch') } }
  // the body
  m.step += went * (m.v.y ? .8 : 2.35); m.lie = damp(m.lie, m.down > .5 ? 1 : 0, m.down > .5 ? 9 : 5, dt); const k = clamp(went / max(dt, 1e-4) / PO.run, 0, 1), arm = first && d < 2.3 && m.down <= 0 && (m.job === 'chase' || W.bust > 0) ? 1 : 0; m.arm = damp(m.arm || 0, arm, 8, dt); if (arm || W.bust > 0) meet(p.x, p.z); m.g.position.set(p.x, p.y + m.lie * .13, p.z); m.g.rotation.set(m.lie * PI * .48, m.yaw, 0, 'YXZ'); const o = m.o; o.run = damp(o.run, k, 12, dt); o.reach = m.arm; o.lie = m.lie; o.say = o.talk ? floor(G.time * 11) % 2 ? 6 : 2 : null; if (m.down <= 0 && d < 30 && (m.word = (m.word ?? rnd(3, 9)) - dt) < 0) { m.word = rnd(7, 16); say(o, stars() && !W.seen && W.hid > 2 ? 'lost' : m.job === 'chase' ? 'cop' : '', 30) } pose(o, m.step, dt)
}

/* ---------- every frame ---------- */
export function updatePolice(dt) {
  if (W.bust > 0) { const was = W.bust; W.bust -= dt; if (was > 1.1 && W.bust <= 1.1) { P.p.copy(P.spawn); P.v.set(0, 0, 0); P.ride = P.board = null; P.pitch = 0; for (const u of [...units]) { units.splice(units.indexOf(u), 1); dropCar(u.v) } for (const m of [...men]) gone(m) } }
  if (!opt.police && W.heat) { W.loot = 0; end() } W.shots = max(0, W.shots - dt * .35); const t = target(), pc = P.ride; let n = stars();
  if (pc) { const u = units.find(u => u.v === pc); if (u) { units.splice(units.indexOf(u), 1); for (const m of men) if (m.u === u) m.u = null; wrecks.push(pc); if (u.job !== 'leave' || W.heat) crime('steal') } }
  if (n) {
    W.eta -= dt; let see = false; for (const u of units) if (u.see) see = true; for (const m of men) if (m.see && m.down <= 0) see = true;
    if (see) { if (!W.seen && W.hid > 3) snd.play('squawk'); W.last.copy(P.p); W.car = P.ride; W.hid = 0 } else if (W.eta <= 0) { const h = W.hid; if (!men.some(m => m.down <= 0 && m.job === 'chase' && hypot(m.p.x - P.p.x, m.p.z - P.p.z) < 14 && abs(m.p.y - P.p.y) < 3.5)) W.hid += dt; if (h < PO.hide(n) * .5 && floor(h / 3) !== floor(W.hid / 3) && P.p.y - terrain(P.p.x, P.p.z) < 2.5 && inCity(P.p.x, P.p.z)) { W.last.copy(P.p); for (const u of units) u.arrived = false } } W.seen = see; // for a while people in the street still tell them where you went
    if (W.hid > PO.hide(n)) { const l = W.loot; end(); snd.play('clear'); ui.toast(l ? `You got away with $${l}` : 'You lost them') }
    else if (W.eta <= 0) { if ((next -= dt) < 0) { next = units.length ? 1.6 : .3; send() } if (n >= 3 && see && playerSpeed() > 13 && (W.block -= dt) < 0) { W.block = 1.5; blockade() } }
  } else off += dt; n = stars();
  if ((plan -= dt) < 0) { plan = .4; if (n) map(W.last.x, W.last.z); else if (units.length) map(P.p.x, P.p.z) }
  more.length = 0;
  for (const u of [...units]) {
    const v = u.v, d = hypot(v.x - t.x, v.z - t.z); if (!vehicles.has(v.id)) { units.splice(units.indexOf(u), 1); continue }
    if (u.job === 'leave' ? (off > 4 && (u.out < 1 || off > 20) && (d > 130 || d > (off > 40 ? 14 : off > 20 ? 25 : 45) && hidden(v.x, v.z))) : d > 235 || (u.jam > 3 && d > 50 && hidden(v.x, v.z)) || (u.block && d > 190)) { units.splice(units.indexOf(u), 1); for (const m of men) if (m.u === u) m.u = null; dropCar(v); continue }
    if (n && u.job === 'leave') { u.job = 'hunt'; u.to = null } if ((u.t -= dt) < 0) { u.t = rnd(.12, .2); u.see = !!n && u.hp > 0 && u.crew + u.out > 0 && sees(v.x, v.y + 1.35, v.z, PO.sight) } if (n) { if (W.seen || W.hid < .5) { if (u.job !== 'hunt') { u.job = 'hunt'; u.to = null } u.arrived = false; if (W.seen) u.looked = false } else if ((u.arrived && !(u.wait < 0) && !(u.crew && !u.looked && W.hid < 9)) || W.hid > 12) { if (u.job !== 'search') { u.job = 'search'; u.to = null; u.arrived = false } } }
    if (v.deep > 1.3 && u.hp > 0) { u.hp = 0; events.splash?.(v.x, v.z, 1.2) } /* drove into the river */ if (u.hp <= 0) { units.splice(units.indexOf(u), 1); for (const m of men) if (m.u === u) m.u = null; wrecks.push(v); v.smoke = 14; v.ai = null; v.full = false; continue }
    steer(u, dt); if (v !== pc) v.rest = false; v.full = u.crew > 0; more.push(v); const slow = hypot(v.vx, v.vz) < 2.2; if (n && !u.block && u.crew && u.see && slow && d < (P.ride ? 11 : 17) && abs(P.p.y - v.y) < 4.5 && playerSpeed() < (P.ride ? 3.5 : 14) && (u.gap = (u.gap || 0) - dt) < 0) { u.gap = .5; getOut(u) }
  }
  for (let i = wrecks.length - 1; i >= 0; i--) { const v = wrecks[i]; if (v.smoke > 0 && (v.smoke -= dt) && Math.random() < dt * 12) part(v.x - sin(v.yaw) * 1.6, v.y + 1, v.z - cos(v.yaw) * 1.6, rnd(-.4, .4), rnd(1, 2.4), rnd(-.4, .4), 0x50505a, .3, 1.6, { al: .5, grow: 1.1 }); if (v !== pc && hypot(v.x - t.x, v.z - t.z) > 215) { wrecks.splice(i, 1); dropCar(v) } }
  for (const m of [...men]) walk(m, dt);
  // caught: an officer has a hand on you, and you are not getting away
  let hold = false; if (n && !(W.bust > 0)) for (const m of men) { if (m.down > 0 || m.job !== 'chase') continue; const d = hypot(m.p.x - t.x, m.p.z - t.z); if (abs(m.p.y - P.p.y) < 1.5 && (P.ride ? d < 2.9 && playerSpeed() < 3.5 : d < 1.75)) hold = true } if (hold) { W.grab += dt / (P.ride ? 1.7 : 1.15) * (PO.held?.() ?? 1); if (!P.ride && P.ground) { P.v.x *= exp(-2.5 * dt); P.v.z *= exp(-2.5 * dt) } if (W.grab >= 1) bust() } else W.grab = max(0, W.grab - dt * 1.4);
  if (W.bust > 0 || W.grab > .1) meet(P.p.x, P.p.z); lights(); sound();
}
/* after everything has moved: cars that touch, and cars that touch you */
export function contacts(dt) {
  const pc = P.ride; for (let i = 0; i < units.length; i++) { const v = units[i].v; for (let j = i + 1; j < units.length; j++) clash(v, units[j].v);
    if (pc) { const hit = clash(v, pc); if (hit > 3 && G.time > (units[i].hit || 0)) { units[i].hit = G.time + .45; snd.play('crash', clamp(hit / 18, .25, 1)); tp.set((v.x + pc.x) / 2, v.y + .7, (v.z + pc.z) / 2); sparks(tp, UP, 10); feel.kick(-.03 * min(hit / 8, 2), rnd(-.05, .05)); const bike = two(pc); if (bike && hit > 7) { const x = pc.vx, z = pc.vz; dismount(true); P.v.set(x * .7, 7, z * .7); hurt(10) } else if (hit > 10) hurt(min((hit - 8) * .8, 14)) } if (P.ride) { P.p.set(pc.x, pc.y, pc.z); P.v.set(pc.vx, pc.vy, pc.vz) } }
    else { const s = hypot(v.vx, v.vz); if (s > 5 && !(W.bust > 0) && knock(v, s, .8, 13)) { v.vx *= .4; v.vz *= .4 } } }
}
const UP = V(0, 1, 0);

/* ---------- light bars, sirens, and where they are ---------- */
let bar = null; const o3 = new THREE.Object3D(), tint = new THREE.Color();
function lights() {
  if (!bar) { const p = [], c = [], disc = (x, y, z, r, ax, k) => { for (let i = 0; i < 10; i++) { const e = a => ax === 'y' ? [x + cos(a) * r, y, z + sin(a) * r] : ax === 'z' ? [x + cos(a) * r, y + sin(a) * r, z] : [x, y + sin(a) * r, z + cos(a) * r]; p.push(x, y, z, ...e(i / 10 * T), ...e((i + 1) / 10 * T)); c.push(k, k, k, 0, 0, 0, 0, 0, 0) } }; disc(0, 1.68, .1, .62, 'z', 1.1); disc(0, 1.68, .1, .62, 'x', 1.1); disc(0, .06, .1, 5.5, 'y', .3); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); bar = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }), 24); bar.frustumCulled = false; scene.add(bar); bar.setColorAt(0, tint) }
  let i = 0, best = null, bd = 38; for (const [q, u] of units.entries()) { if (u.job === 'leave' || i > 22) continue; const v = u.v, f = (G.time * 2.6 + q * .37) % 1, d = hypot(v.x - cam.position.x, v.z - cam.position.z); if (d < bd) { bd = d; best = [v, f] } for (const s of [-1, 1]) { const on = s < 0 ? f < .5 : f >= .5, b = on ? (f * 8 % 1 < .7 ? 1 : .25) : .05; o3.position.set(v.x + cos(v.yaw) * .3 * s, v.y, v.z - sin(v.yaw) * .3 * s); o3.rotation.set(v.pitch, v.yaw, 0, 'YXZ'); o3.updateMatrix(); bar.setMatrixAt(i, o3.matrix); bar.setColorAt(i++, s < 0 ? tint.setRGB(1.5 * b, .12 * b, .16 * b) : tint.setRGB(.15 * b, .35 * b, 1.7 * b)) } }
  bar.count = i; if (i) { bar.instanceMatrix.needsUpdate = true; bar.instanceColor.needsUpdate = true } if (best && alarm.intensity < 3 && sirenLevel() <= 0) { alarm.position.set(best[0].x, best[0].y + 2.6, best[0].z); alarm.color.set(best[1] < .5 ? 0xff2030 : 0x3060ff); alarm.intensity = (8 + 14 * clamp(uNight.value, 0, 1)) * min(1, (38 - bd) / 10) }
}
let heard = 0; function sound() { let l = 0, c = 0; for (const u of units) { if (u.job === 'leave' || u.hp <= 0) continue; const x = u.v.x - cam.position.x, z = u.v.z - cam.position.z, d = hypot(x, z) || 1, k = clamp(1.05 - d / 170, 0, 1) ** 1.6; if (k > l) { l = k; c = -((u.v.vx - P.v.x) * x + (u.v.vz - P.v.z) * z) / d } } if (P.ride?.siren) l = max(l, .75); heard = l; snd.wail(l, W.seen, c) }
export const loud = () => heard;
/* for the HUD: the bearing of every car and officer near you, relative to where you look */
const near8 = []; export function chasers() { near8.length = 0; if (!stars()) return near8; const add = (x, z, on, r) => { const dx = x - P.p.x, dz = z - P.p.z, d = hypot(dx, dz); if (d < r && near8.length < 8) near8.push({ a: wrap(P.yaw - Math.atan2(-dx, -dz)), k: clamp(1.15 - d / r, .15, .95).toFixed(2), on }) }; units.forEach((u, i) => u.job === 'hunt' && add(u.v.x, u.v.z, (floor(G.time * 5.2) + i) % 2, 95)); for (const m of men) if (m.down <= 0 && m.job === 'chase') add(m.p.x, m.p.z, true, 40); return near8 }
