// The cartel's cars: they hunt a loaded truck through the woods, shoot at it and get rammed off the road, or bring people to a raid. raids.js says when.
import { V, dyn, chunks, key, terrain, gatherBoxes, ray, uNight } from './world.js'; import { T, PI, sin, cos, abs, min, max, floor, hypot, clamp, rnd, isCity, CS } from './util.js';
import { G } from './state.js'; import { P, feel } from './player.js'; import { vehicles, setBox, clash, dismount } from './vehicles.js'; import { more, knock } from './traffic.js'; import { room, clearAt, hidden, units } from './police.js'; import { events } from './viewmodel.js'; import { hurt } from './health.js'; import { snd } from './audio.js'; import { part, sparks, tracer, puff } from './fx.js';
export const RV = { speed: 33, wild: 32, range: 26, cool: [1.1, 2.1], dmg: 2.4, tired: 7, chase: 45 }; // wild: top speed off the streets. dmg: what a shot does to the truck, of 100. tired: seconds out of reach until they give up. chase: seconds they keep at it in any case
export const cars = [], wrecks = []; const wrap = a => ((a + PI) % T + T) % T - PI, tp = V(), a0 = V(), a1 = V(), UP = V(0, 1, 0); let made = 0;
const drop = v => { vehicles.delete(v.id); const i = dyn.indexOf(v.box); if (i >= 0) dyn.splice(i, 1) };
export const clearRivals = () => { cars.length = wrecks.length = 0 };
/* somewhere dry, clear and loaded between r0 and r1 metres from a point, roughly in direction a */
export function place(x, z, r0, r1, a, wide, unseen) { for (let i = 0; i < 40; i++) { const b = a + rnd(-wide, wide), r = rnd(r0, r1), X = x + cos(b) * r, Z = z + sin(b) * r; if (!chunks.has(key(floor(X / CS), floor(Z / CS))) || !clearAt(X, Z) || unseen && !hidden(X, Z)) continue; let ok = true; for (const v of vehicles.values()) if (abs(v.x - X) < 5 && abs(v.z - Z) < 5) ok = false; if (ok) return [X, Z] } return null }
export function bring(x, z, yaw, o) { const v = { id: 'rv' + made++, type: 'suv', x, y: terrain(x, z), z, yaw, col: 0x1c1a22, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, s: 0, ground: true, rest: false, full: true, ai: { f: 0, r: 0, hand: false, hold: false }, ...o.car }; setBox(v); vehicles.set(v.id, v); dyn.push(v.box); const u = { v, job: 'hunt', hp: 100, crew: 2, near: [], bias: 0, stuck: 0, back: 0, look: 0, side: cars.length % 2 ? 1 : -1, cool: rnd(1.5, 3), away: 0, t: 0, ...o, car: undefined }; cars.push(u); return u }
export function harm(u, n) { if (u.hp <= 0) return; u.hp -= n; const v = u.v; if (u.hp > 0) return; snd.play('crash', .7); puff(v, 12); v.ai = null; v.full = false; v.smoke = 16; cars.splice(cars.indexOf(u), 1); wrecks.push(v) }
export const initRivals = () => { const a = events.veh; events.veh = (v, n) => { a?.(v, n); const u = cars.find(u => u.v === v); if (u) harm(u, n) } };

/* the wheel: head for g, round whatever is in the way, and back out when stuck */
function steer(u, g, dt) {
  const v = u.v, A = v.ai, s = v.s || 0, sp = hypot(v.vx, v.vz), to = Math.atan2(v.x - g.x, v.z - g.z), d = hypot(v.x - g.x, v.z - g.z); let want = g.want; A.hand = A.hold = false; A.f = A.r = 0;
  if ((u.look -= dt) < 0) { u.look = .1; gatherBoxes(u.near, tp.set(v.x, v.y, v.z), 10 + sp * .7); const len = clamp(min(d - 3, 11 + sp * .6), 5, 28); let best = 0, score = -1e9; for (const a of [0, .16, -.16, .34, -.34, .58, -.58, .95, -.95, 1.4, -1.4]) { const r = room(u, to + a, len), q = r - abs(a) * len * .24 - abs(a - u.bias) * .9; if (q > score) { score = q; best = a; u.free = r } } u.bias = best }
  const e = wrap(to + u.bias - v.yaw); A.r = clamp(-e * 2.6, -1, 1); if (abs(e) > .5) want = min(want, abs(e) > 1.3 ? 7 : 12); if (abs(e) > .75 && s > 9) A.hand = true; if (u.free < 24) want = min(want, 4 + u.free * 1.1);
  if (u.back > 0) { u.back -= dt; A.f = -1; A.r = s > 1 ? 0 : clamp(e * 2, -1, 1); return } if (want < 1) { if (s > 1) A.f = -1; else A.hold = true } else A.f = s < want - .4 ? 1 : s > want + 2.5 ? -1 : 0;
  if (want > 3 && abs(s) < 1.3) { if ((u.stuck += dt) > .9) { u.stuck = 0; u.jam = (u.jam || 0) + 1; u.back = rnd(.8, 1.5); u.bias = 0 } } else if (sp > 6) { u.stuck = 0; u.jam = max(0, (u.jam || 0) - dt * .3) } }

/* one shot from the window at a car, or at you when you are on foot. Returns whether it hit */
function fire(u, t, d) { const v = u.v; a0.set(v.x + cos(v.yaw) * u.side * .9, v.y + 1.3, v.z - sin(v.yaw) * u.side * .9); a1.set(t.x, t.y + 1, t.z); tp.copy(a1).sub(a0).normalize(); const h = ray(a0, tp, d - 2); if (h && !h.kind.veh) return false; const on = rnd() < clamp(.72 - d * .013, .2, .62); if (!on) a1.add(tp.set(rnd(-1, 1), rnd(0, 1), rnd(-1, 1)).setLength(rnd(1.6, 3))); tracer(a0, a1); snd.play('shot', clamp(1.1 - d / 60, .2, 1)); part(a0.x, a0.y, a0.z, 0, .5, 0, 0xffc860, .2, .08, { add: 1 }); if (on) sparks(a1, UP, 6); return on }

/* goal(u) gives { x, y, z, vx, vz, veh } to hunt, or null to go home. onHit(u) when a shot lands, arrive(u) when a car has brought its people. A car may have its own goal, onHit and arrive (jobs.js); 'wait' stands still, 'run' drives where u.way(u) says */
export function updateRivals(dt, goal, onHit, arrive) {
  for (const u of [...cars]) {
    const v = u.v; if (!vehicles.has(v.id)) { cars.splice(cars.indexOf(u), 1); continue } v.rest = false; u.t += dt; if (uNight.value > .2) more.push(v); const far = hypot(v.x - P.p.x, v.z - P.p.z);
    if (v.deep > 1.3) { events.splash?.(v.x, v.z, 1.2); harm(u, 999); continue } /* drove into the river */ if (u.job === 'bring') { const d = hypot(u.to.x - v.x, u.to.z - v.z); steer(u, { ...u.to, want: d < 5 ? 0 : min(17, 3 + d * .6) }, dt); if (d < 6 && abs(v.s) < 1.5 || u.t > 15 || (u.jam || 0) > 3) { cars.splice(cars.indexOf(u), 1); v.ai = null; v.full = false; v.vx *= .3; v.vz *= .3; snd.play('door'); (u.arrive || arrive)(u) } continue }
    if (u.job === 'wait') { v.ai.f = v.ai.r = 0; v.ai.hold = true; continue } if (u.job === 'run') { steer(u, u.way(u), dt); continue }
    const g = u.job === 'hunt' ? (u.goal || goal)(u) : null; if (!g) u.job = 'leave'; if (u.job === 'leave') { steer(u, { x: v.x * 2 - P.p.x, z: v.z * 2 - P.p.z, want: 20 }, dt); if (far > 150 || far > 45 && hidden(v.x, v.z)) { cars.splice(cars.indexOf(u), 1); drop(v) } continue }
    const d = hypot(g.x - v.x, g.z - v.z), sp = hypot(v.vx, v.vz), gs = hypot(g.vx, g.vz), k = clamp(d / max(sp, 9), 0, 1), gx = gs > 1 ? g.vx / gs : 0, gz = gs > 1 ? g.vz / gs : 0; // alongside, not up the back
    steer(u, { x: g.x + g.vx * k - gz * 2.7 * u.side, z: g.z + g.vz * k + gx * 2.7 * u.side, want: gs < 3 ? max(0, (d - 9) * 1.4) : d < 16 ? min(RV.speed, gs + 5) : isCity(floor(v.x / CS), floor(v.z / CS)) ? RV.speed : RV.wild }, dt);
    if (d < 40) u.on = (u.on || 0) + dt; if (u.on > RV.chase) u.job = 'leave'; if (d > 75 || (u.jam || 0) > 3) { if ((u.away += dt) > RV.tired) u.job = 'leave' } else u.away = 0; if ((u.cool -= dt) < 0 && d < RV.range) { u.cool = rnd(...RV.cool); if (fire(u, g, d)) (u.onHit || onHit)(u) } }
  for (let i = wrecks.length - 1; i >= 0; i--) { const v = wrecks[i]; if (v.smoke > 0) { v.smoke -= dt; if (rnd() < dt * 12) part(v.x - sin(v.yaw) * 1.6, v.y + 1, v.z - cos(v.yaw) * 1.6, rnd(-.4, .4), rnd(1, 2.4), rnd(-.4, .4), 0x50505a, .3, 1.6, { al: .5, grow: 1.1 }) } if (v !== P.ride && hypot(v.x - P.p.x, v.z - P.p.z) > 215) { wrecks.splice(i, 1); drop(v) } } }

/* after everything has moved: who touches whom. onRam(hit) when it was the car you drive */
export function touchRivals(onRam) {
  const pc = P.ride; for (let i = 0; i < cars.length; i++) { const u = cars[i], v = u.v; for (let j = i + 1; j < cars.length; j++) clash(v, cars[j].v); for (const q of units) clash(v, q.v);
    if (!pc) { const s = hypot(v.vx, v.vz); if (s > 5 && knock(v, s, .8, 13)) { v.vx *= .4; v.vz *= .4 } continue }
    const hit = clash(v, pc); if (hit > 3 && G.time > (u.hit || 0)) { u.hit = G.time + .45; snd.play('crash', clamp(hit / 18, .25, 1)); tp.set((v.x + pc.x) / 2, v.y + .7, (v.z + pc.z) / 2); sparks(tp, UP, 10); feel.kick(-.03 * min(hit / 8, 2), rnd(-.05, .05)); const two = pc.type === 'bike' || pc.type === 'cycle'; if (two && hit > 7) { const x = pc.vx, z = pc.vz; dismount(true); P.v.set(x * .7, 7, z * .7); hurt(10) } else if (hit > 12) hurt(min((hit - 10) * .7, 10)); onRam(hit); harm(u, hit * (pc.type === 'truck' || pc.type === 'van' ? 5 : 3)) }
    if (P.ride) { P.p.set(pc.x, pc.y, pc.z); P.v.set(pc.vx, pc.vy, pc.vz) } } }
