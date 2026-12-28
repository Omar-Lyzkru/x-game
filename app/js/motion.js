// The small motion on top of every pose: breathing, stride, the weight of a jump, follow-through, fingers that settle.
// Everything goes through springs, so the hands start late, overshoot a little and come to rest. Kept small: aim is never touched.
import { V } from './world.js'; import { sin, cos, clamp, damp, min, max } from './util.js';
const spring = (k, z) => { const x = V(), v = V(), c = 2 * z * Math.sqrt(k); return { x, v, to(a, b, d, dt) { for (let n = Math.ceil(dt / .012), h = dt / n; n--;) { v.x += ((a - x.x) * k - v.x * c) * h; v.y += ((b - x.y) * k - v.y * c) * h; v.z += ((d - x.z) * k - v.z * c) * h; x.addScaledVector(v, h) } return x } } };
export { spring };
const side = () => ({ p: spring(130, .62), r: spring(110, .5), e: spring(60, .55), last: V(), vel: V(), curl: [0, 0, 0, 0, 0] });
export const M = { R: side(), L: side(), regrip: -1, rest: 0 };
const lag = V(), d = V(), lim = (v, m) => clamp(v, -m, m);
/* o: ph stride phase, w walking 0..1, run 0..1, vel in view directions, air, amt overall strength, free: nothing in the right hand, heavy 0..1, busy */
export function motion(dt, t, o) {
  if (dt <= 0) return; lag.x = damp(lag.x, o.vel.x, 7, dt); lag.y = damp(lag.y, o.vel.y, 7, dt); lag.z = damp(lag.z, o.vel.z, 7, dt); d.copy(o.vel).sub(lag); if (d.length() > 25) lag.copy(o.vel);
  const a = o.amt, s = sin(o.ph), c = cos(o.ph), s2 = cos(o.ph * 2), light = 1 - o.heavy * .5;
  for (const [h, q, free] of [[M.R, 1, o.free], [M.L, -1, true]]) {
    const w = o.w * a * light * (free ? 1.9 : 1), r = o.run * a, st = s * q, T = t + (q < 0 ? 1.3 : 0), breath = sin(T * 1.55) + .25 * sin(T * 3.1 + .7), sway = sin(T * .61 + q);
    // stride: the arm swings from the shoulder, in and up as it comes forward. A run carries the hands a little lower and turns them in
    h.p.to((lim(-d.x * .0026, .03) + (c * .005 + st * .006 * q) * w - q * r * .008) + sway * .0018 * a, lim(-d.y * .0032, .04) * a + (s2 * .0055 - max(-st, 0) * -.004) * w - r * .008 + breath * .0026 * a, lim(-d.z * .0022, .03) * a + st * (free ? .02 : .013) * w, dt);
    h.r.to((lim(d.y * .012, .16) + st * .05 * w + s2 * .022 * w - r * .05 * (free ? -1 : 1)) + breath * .008 * a - lim(h.vel.y * .055, .14), (c * .022 * w + lim(d.x * .008, .1)) + sway * .01 * a + lim(h.vel.x * .05, .13), (st * .045 * w * q + r * .05 * q) + sway * .012 * a + lim(-h.vel.x * .07, .16), dt);
    h.e.to(lim(-h.vel.x * .05, .07) - st * .02 * w * q, lim(-h.vel.y * .05, .06) - s2 * .012 * w - breath * .004 * a, lim(-h.vel.z * .05, .06) - st * .035 * w, dt);
  }
  // fingers: they follow the breath one after another, tighten when things get rough, and re-settle on the handle after a few quiet seconds
  M.rest = o.busy || o.w > .15 || o.air ? 0 : M.rest + dt; if (M.regrip < 0 && M.rest > 5.5) M.regrip = 0; if (M.regrip >= 0) { M.regrip += dt; if (M.regrip > 1.1 || o.busy) { M.regrip = -1; M.rest = 0 } }
  const tight = min(d.length() * .012, .12); for (let f = 0; f < 5; f++) { const u = clamp((M.regrip - (f < 4 ? 3 - f : 4) * .11) / .5, 0, 1), lift = sin(u * Math.PI) * .2, b = sin(t * 1.55 - f * .5); M.R.curl[f] = (o.free ? b * .03 + tight * 1.6 : b * .007 + tight * .12) * a - lift * (f < 4 ? 1 : .5); M.L.curl[f] = (sin(t * 1.55 - f * .55 + 1.6) * .035 + (o.air ? -.1 : tight * 1.5) + sin(o.ph + f * .35) * .05 * o.w) * a }
}
/* how fast the hand itself travels, so wrist and elbow can trail behind it */
export function track(h, p, dt) { if (dt > 0) { d.copy(p).sub(h.last).divideScalar(dt); if (d.length() > 14) d.setLength(14); h.vel.lerp(d, 1 - Math.exp(-22 * dt)) } h.last.copy(p) }
