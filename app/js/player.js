// On-foot movement. MV holds every number that decides how it feels.
import { V, terrain, chunks, key, gatherBoxes } from './world.js';
import { T, sin, cos, abs, min, max, floor, hypot, sign, clamp, mix, exp, rnd, topOf, CS } from './util.js';
import { G } from './state.js'; import { snd } from './audio.js'; import { fell } from './health.js'; import { part, puff } from './fx.js'; import * as skate from './skate.js';
export const MV = { run: 10, knife: 11.5, accel: 85, friction: 8, gravity: 26, jump: 9.4, air: 9, steer: 3.6, airAccel: 26, hop: .45, soft: 34, slideBoost: 5, slideFric: .55, wallGrav: .16, wallRun: 13, kick: 9.5, step: .65, mantle: 1.35 };
const R0 = .4, HT = 1.8, HS = 1, K = G.K;
export const P = { p: V(), v: V(), yaw: 0, pitch: 0, ground: false, n: V(0, 1, 0), h: HT, slide: false, slideCD: 0, coyote: 0, buf: 0, jumps: 1, wall: null, wallT: 0, wallCD: 0, climb: 0, running: false, step: 0, air: 0, ride: null, board: null, boost: 0, light: 1, spawn: V(), speed: MV.knife };
export const feel = { land: 0, landV: 0, vault: 0, rp: 0, ry: 0, kick(p, y) { this.rp += p; this.ry += y } };
export const near = [];
export function respawn() { P.ride = null; P.board = null; P.p.copy(P.spawn); P.v.set(0, 0, 0); P.pitch = 0; P.wall = null }
export const gather = () => gatherBoxes(near, P.p, 2 + P.v.length() * .06);
const over = (b, x, z) => x + R0 > b.x0 && x - R0 < b.x1 && z + R0 > b.z0 && z - R0 < b.z1;
export const blocked = (x, y, z, h) => { for (const b of near) if (over(b, x, z) && y + h > b.y0 + .01 && y < topOf(b, x, z) - .01) return true; return false };
function axis(ax, dt) {
  const p = P.p, v = P.v, d = v[ax] * dt; if (!d) return; p[ax] += d;
  for (const b of near) {
    if (!over(b, p.x, p.z)) continue; const top = topOf(b, p.x, p.z); if (p.y >= top - .005 || p.y + P.h <= b.y0 + .005) continue; const up = top - p.y, lim = P.ground ? MV.step : K.KeyW ? MV.mantle : MV.step * .6;
    if (up <= lim && !blocked(p.x, top + .01, p.z, P.h)) { P.step -= up; if (!P.ground && up > .4) { snd.play('vault'); feel.vault = .35; v.y = max(v.y, 1) } p.y = top + .002; continue }
    const s = ax === 'x' ? [b.x0 - R0, b.x1 + R0] : [b.z0 - R0, b.z1 + R0], pre = p[ax] - d; p[ax] = (d > 0 ? abs(pre - s[0]) <= abs(pre - s[1]) : abs(pre - s[0]) < abs(pre - s[1])) ? s[0] - .001 : s[1] + .001; v[ax] = 0;
  }
}
function wallNear() {
  const p = P.p; let best = .42, w = null; for (const b of near) {
    if (p.y + P.h * .75 < b.y0 || p.y + .5 > topOf(b, p.x, p.z)) continue;
    if (p.z > b.z0 - .2 && p.z < b.z1 + .2) { let g = b.x0 - R0 - p.x; if (g > -.05 && g < best) { best = g; w = V(-1, 0, 0) } g = p.x - b.x1 - R0; if (g > -.05 && g < best) { best = g; w = V(1, 0, 0) } }
    if (p.x > b.x0 - .2 && p.x < b.x1 + .2) { let g = b.z0 - R0 - p.z; if (g > -.05 && g < best) { best = g; w = V(0, 0, -1) } g = p.z - b.z1 - R0; if (g > -.05 && g < best) { best = g; w = V(0, 0, 1) } }
  } return w;
}
const wish = V(), fw = V(), tn = V();
function accel(dir, cap, a, dt) { const add = cap - (P.v.x * dir.x + P.v.z * dir.z); if (add <= 0) return; const s = min(add, a * dt); P.v.x += dir.x * s; P.v.z += dir.z * s }
/* turn existing speed toward the keys without losing it */
function steer(rate, dt) { if (!wish.lengthSq()) return; const v = P.v, s = hypot(v.x, v.z); if (s < .1) return; const x = v.x / s + wish.x * rate * dt, z = v.z / s + wish.z * rate * dt, m = hypot(x, z) || 1; v.x = x / m * s; v.z = z / m * s }
function doJump(kind) {
  const v = P.v; if (P.board && kind === 'ground') { skate.pop(); return } P.ground = false; P.coyote = 0; P.buf = 0; P.air = 0;
  if (kind === 'wall') { const w = P.wall, o = v.x * w.x + v.z * w.z; if (o < MV.kick) { v.x += w.x * (MV.kick - o); v.z += w.z * (MV.kick - o) } v.x += wish.x * 2; v.z += wish.z * 2; v.y = max(v.y * .3, 0) + MV.jump * 1.05; P.jumps = 1; P.wallCD = .22; P.climb = .55; P.wallT = 0; snd.play('kick'); puff(P.p, 6); feel.kick(.04, rnd(-.03, .03)) }
  else if (kind === 'air') { P.jumps--; v.y = MV.jump; const s = hypot(v.x, v.z); if (wish.lengthSq()) { const t = max(s, 8); v.x = mix(v.x, wish.x * t, .6); v.z = mix(v.z, wish.z * t, .6) } snd.play('djump'); puff(P.p, 9) }
  else { v.y = max(v.y, 0) * .6 + MV.jump; const s = hypot(v.x, v.z); if (s > 6 && s < MV.soft && wish.lengthSq()) { const k = (s + MV.hop * (P.slide ? 3 : 1)) / s; v.x *= k; v.z *= k } snd.play('jump') }
}
export function jumpKey() {
  if (P.board && skate.board.grind) { P.buf = .12; return }
  if (P.ground || P.coyote > 0) { P.buf = .12; return } if (P.wall) { doJump('wall'); return }
  let g = terrain(P.p.x, P.p.z); for (const b of near) if (over(b, P.p.x, P.p.z)) { const t = topOf(b, P.p.x, P.p.z); if (t <= P.p.y + .1) g = max(g, t) }
  if (P.v.y < -2 && P.p.y - g < .9) { P.buf = .2; return } if (P.jumps > 0) doJump('air'); else P.buf = .15;
}
export function sim(dt) {
  const p = P.p, v = P.v, f = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0), r = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0); fw.set(-sin(P.yaw), 0, -cos(P.yaw)); wish.set(fw.x * f - fw.z * r, 0, fw.z * f + fw.x * r); if (f || r) wish.normalize(); const bd = P.board; if (bd) wish.set(0, 0, 0); skate.turned();
  P.buf -= dt; P.coyote -= dt; P.wallCD -= dt; P.slideCD -= dt; P.boost -= dt; if (bd && skate.grindStep(dt, r)) return; const duck = !bd && (K.ShiftLeft || K.ShiftRight || K.KeyC); let sp = hypot(v.x, v.z);
  if (duck) { P.h = HS; if (P.ground && !P.slide && sp > 5) { P.slide = true; if (P.slideCD <= 0 && sp < 24) { const k = (sp + MV.slideBoost) / sp; v.x *= k; v.z *= k; P.slideCD = .9 } snd.play('slide') } }
  else { if (P.h < HT && !blocked(p.x, p.y + .02, p.z, HT)) P.h = HT; P.slide = false }
  if (P.slide && sp < 3.5) P.slide = false; const top = P.speed * (P.boost > 0 ? 1.35 : 1);
  if (P.ground) {
    P.jumps = 1; P.climb = .8; P.wallT = 0; P.coyote = .11; P.air = 0;
    if (P.buf > 0 || K.Space && !bd) doJump('ground'); else if (bd) skate.rollStep(dt, f, r);
    else if (P.slide) { v.x += P.n.x * MV.gravity * .95 * dt; v.z += P.n.z * MV.gravity * .95 * dt; const k = exp(-MV.slideFric * dt); v.x *= k; v.z *= k; steer(1.6, dt) }
    else { const m = P.h < HT - .1 ? 4.5 : top, dec = sp > m * 1.05 && wish.lengthSq() ? 2.2 : MV.friction, ns = max(0, sp - max(sp, 3) * dec * dt); if (sp > 0) { v.x *= ns / sp; v.z *= ns / sp } if (wish.lengthSq()) accel(wish, m, MV.accel, dt) }
    if (P.ground) v.y = -(P.n.x * v.x + P.n.z * v.z) / P.n.y;
  }
  if (!P.ground) {
    if (P.coyote > 0 && P.buf > 0) doJump('ground'); P.air += dt; // a jump pressed just after the edge still counts
    P.wall = P.wallCD <= 0 ? wallNear() : null; P.running = false; let g = MV.gravity * P.light;
    if (P.wall && f > 0) {
      const w = P.wall, into = -(fw.x * w.x + fw.z * w.z), d = v.x * w.x + v.z * w.z, along = hypot(v.x - w.x * d, v.z - w.z * d);
      if (into > .8 && P.climb > 0 && !bd) { P.climb -= dt; v.y = max(v.y, 8.2); v.x -= w.x * dt * 20; v.z -= w.z * dt * 20; P.running = 'up'; g = 0 }
      else if (into > -.25 && into <= .8 && along > 4 && P.wallT < 2) { if (!P.wallT) v.y = clamp(v.y, 1.5, 7); P.wallT += dt; P.running = (fw.x * w.z - fw.z * w.x) > 0 ? 'left' : 'right'; g *= MV.wallGrav + P.wallT * .18; if (v.y < 0) v.y *= 1 - 3 * dt; v.x -= w.x * (d + 1.2); v.z -= w.z * (d + 1.2); tn.set(fw.x + w.x * into, 0, fw.z + w.z * into).normalize(); accel(tn, MV.wallRun, 30, dt); P.jumps = 1 }
    }
    if (bd) { skate.airStep(dt, r); if (bd.grind) return } v.y -= g * dt;
    if (!P.running && wish.lengthSq()) { sp = hypot(v.x, v.z); if (sp > MV.air && v.x * wish.x + v.z * wish.z > 0) steer(MV.steer, dt); accel(wish, sp < MV.air ? MV.air : MV.air * .6, MV.airAccel, dt); if (!f && r && sp < MV.soft) accel(wish, 1.4, 120, dt) }
    if (v.y < -60) v.y = -60;
  }
  const was = P.ground, vy0 = v.y, py = p.y; axis('x', dt); axis('z', dt); if (p.y > py + .001 && !was && !P.running) v.y = max(v.y, 0);
  const y0 = p.y; p.y += v.y * dt; let g = terrain(p.x, p.z, tn), earth = true; const n = tn.clone();
  for (const b of near) {
    if (!over(b, p.x, p.z)) continue; const t = topOf(b, p.x, p.z);
    if (y0 >= t - .3 && t > g - .001) { g = t; earth = false; n.set(0, 1, 0); if (b.w) { const m = (b.y1 - b.y0) / (b.w.ax ? b.z1 - b.z0 : b.x1 - b.x0) * b.w.dir; if (p.x >= b.x0 && p.x <= b.x1 && p.z >= b.z0 && p.z <= b.z1) n.set(b.w.ax ? 0 : -m, 1, b.w.ax ? -m : 0).normalize() } }
    else if (v.y > 0 && y0 + P.h <= b.y0 + .02 && p.y + P.h > b.y0) { p.y = b.y0 - P.h - .002; v.y = 0 }
  }
  let thud = 0; const steep = earth && n.y < .66; P.ground = false; const gap = p.y - g, rel = v.x * n.x + v.y * n.y + v.z * n.z;
  if (gap <= 0) { p.y = g; if (rel < 0) { v.x -= n.x * rel; v.y -= n.y * rel; v.z -= n.z * rel } if (steep) { P.wall = n.clone().setY(0).normalize(); P.jumps = 1 } else if (rel <= .5) { P.ground = true; if (!was) { land(-vy0); if (bd) skate.landed(-vy0); thud = min(-vy0, -rel) } } }
  else if (was && !steep && v.y <= vy0 + .01 && gap < (hypot(v.x, v.z) > 15 ? .12 : .45) && rel < 3 && P.air === 0) { p.y = g; P.ground = true }
  P.n.copy(P.ground ? n : tn.set(0, 1, 0)); if (P.ground) P.running = false;
  const c = chunks.get(key(floor(p.x / CS), floor(p.z / CS))); if (c) for (const q of c.pads) if (abs(p.y - q.y) < .7 && hypot(p.x - q.x, p.z - q.z) < q.r && v.y < q.v * .5) { v.y = q.v; P.ground = false; P.coyote = 0; P.jumps = 1; P.air = .01; thud = 0; padFx(q) }
  if (thud > 0) fell(thud, bd || P.slide || K.ShiftLeft || K.ShiftRight || K.KeyC);
  if (p.y < terrain(p.x, p.z) - 20) respawn();
}
export function padFx(q) { snd.play('pad'); feel.land -= .3; for (let i = 0; i < 14; i++)part(q.x + rnd(-1, 1), q.y, q.z + rnd(-1, 1), rnd(-1, 1), rnd(6, 16), rnd(-1, 1), q.c, rnd(.08, .2), .6, { k: 1, add: 1 }) }
function land(f) { if (f > 5) { feel.land += min(f * .03, .6); snd.play('land', min(1, f / 22)); if (f > 14) puff(P.p, min(24, f | 0)) } const d = K.ShiftLeft || K.ShiftRight || K.KeyC, s = hypot(P.v.x, P.v.z); if (d && !P.board && s > 3 && f > 8 && s < 30) { const k = (s + min(f * .22, 7)) / s; P.v.x *= k; P.v.z *= k } }
