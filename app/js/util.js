// Maths, seeded randomness and the height field. Shared by the game and the world worker, so no three.js here.
export const T = Math.PI * 2, PI = Math.PI;
export const { sin, cos, abs, min, max, floor, ceil, sqrt, hypot, sign, round, exp } = Math;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) };
export const damp = (a, b, k, dt) => mix(b, a, exp(-k * dt));
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = (R, a) => a[floor(R() * a.length)];
export const rng = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
export const strSeed = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 };

let seed = 1;
export const hash = (x, y, s = 0) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul((s + seed) | 0, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 16, 2246822519); return ((h ^ h >>> 15) >>> 0) / 4294967296 };
export const noise = (x, y, s = 0) => { const i = floor(x), j = floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return mix(mix(hash(i, j, s), hash(i + 1, j, s), u), mix(hash(i, j + 1, s), hash(i + 1, j + 1, s), u), v) };
export const fbm = (x, y, s, o = 4) => { let a = .5, t = 0; for (let i = 0; i < o; i++) { t += a * noise(x, y, s + i * 17); x *= 2.03; y *= 2.03; a *= .5 } return t };

/* ---------- the endless map ----------
   A slow "city" field decides where towns are and flattens the land under them.
   A second field blends rolling forest into mountains. Winding roads cross it all. */
export const CS = 64, CN = 16, CC = CS / CN;           // chunk size, cells per chunk, cell size
export const cityField = (x, z) => fbm(x / 420, z / 420, 401, 2) / .75;
export const peakField = (x, z) => fbm(x / 620, z / 620, 733, 2) / .75;
export const isCity = (cx, cz) => { const x = cx * CS, z = cz * CS; return min(cityField(x, z), cityField(x + CS, z), cityField(x, z + CS), cityField(x + CS, z + CS)) > .6 };
const flat = (x, z) => 1 - smooth(.38, .59, cityField(x, z));
const wild = (x, z) => {
  const t = smooth(.4, .6, peakField(x, z)); let a = 0, b = 0;
  if (t < 1) a = fbm(x * .012, z * .012, 1) * 26 + fbm(x * .05, z * .05, 9, 2) * 3 - 13;
  if (t > 0) { const r = 1 - abs(fbm(x * .0065, z * .0065, 3, 4) * 2.1 - 1), m = clamp(fbm(x * .004, z * .004, 7, 2) * 2.2 - .3, .25, 1); b = r ** 3 * 112 * m + fbm(x * .03, z * .03, 5, 3) * 9 - 8 }
  return mix(a, b, t);
};
export const LANE = 768, STOP = 448;
export const roadZ = (x, k) => k * LANE + 330 + (noise(x / 260, k, 55) - .5) * 230 + (noise(x / 90, k, 56) - .5) * 40;
export const stopX = i => i * STOP + 60 + hash(i, 3, 77) * 200;
const roadCache = new Map();
function roadY(x, k) {
  const q = i => { const id = i + k * 1e6; let v = roadCache.get(id); if (v === undefined) { v = 0; for (let j = -3; j <= 3; j++) { const X = i * 8 + j * 16; v += wild(X, roadZ(X, k)) } v /= 7; if (roadCache.size > 20000) roadCache.clear(); roadCache.set(id, v) } return v };
  const i = floor(x / 8); return mix(q(i), q(i + 1), x / 8 - i);
}
export const lane = z => Math.round((z - 330) / LANE);
export const nearStop = x => { const i = floor(x / STOP); return 1 - smooth(15, 34, abs(x - stopX(i))) };
/* the land without its rivers */
export function dryAt(x, z) {
  const f = flat(x, z); if (f <= 0) return 0;
  let h = wild(x, z); const k = lane(z), d = abs(z - roadZ(x, k)), R = 8 + 22 * nearStop(x);
  if (d < R + 30) h = mix(roadY(x, k), h, smooth(R, R + 30, d));
  return h * f;
}

/* ---------- rivers ----------
   One every 620 m, running north to south at one level through the woods. They end before towns and mountains, bend round
   stores and hidden places, and run straight where a road goes over them. */
export const WL = -3.5, RIVER = 620; const rivCache = new Map(), crossCache = new Map(), rivOff = () => hash(9, 9, 61) * RIVER;
export const avoid = { near: null }; // sites.js: the hidden places round a spot
const mild = (x, z) => (1 - smooth(.5, .57, cityField(x, z))) * (1 - smooth(.46, .53, peakField(x, z))), roadMid = k => k * LANE + 330;
const wander = (z, k) => k * RIVER + rivOff() + (noise(z / 420, k, 57) - .5) * 260;
/* where river r goes under road k: x, z, the level of the road there, and whether there is a river at all */
export function crossing(r, k) {
  const id = r + k * 1e5; let c = crossCache.get(id); if (c) return c; const zc = roadMid(k); let x = wander(zc, r); for (let i = floor(x / STOP) - 1, e = i + 3; i < e; i++) { const s = stopX(i); if (abs(x - s) < 78) x = s + (x < s ? -78 : 78) }
  c = { bx: x, on: mild(x, zc) > .5 && mild(x, roadZ(x, k)) > .5, x, z: 0, y: 0 }; crossCache.set(id, c); for (let i = 0; i < 5; i++) c.x = x = rivX(roadZ(x, k), r); c.z = roadZ(x, k); c.y = max(roadY(x, k) * flat(x, c.z), WL + 3.4); return c }
const inBand = z => 1 - smooth(150, 255, abs(z - roadMid(lane(z))));
const rivX = (z, r) => { const t = inBand(z), a = wander(z, r) + (noise(z / 120, r, 58) - .5) * 70; if (t <= 0) return a; return mix(a, crossing(r, lane(z)).bx + (noise(z / 70, r, 58) - .5) * 12, t) };
function rivStep(i, r) {
  const id = i + r * 1e6; let q = rivCache.get(id); if (q) return q; const z = i * 8, t = inBand(z); let x = rivX(z, r), w = 7.5 + 7 * smooth(.35, .75, noise(z / 150, r, 59)), e;
  if (t < 1 && avoid.near) for (const s of avoid.near(x, z)) { const a = 1 - smooth(48, 135, abs(z - s.z)), side = rivX(s.z, r) < s.x ? -1 : 1, need = 64 - side * (x - s.x); if (a > 0 && need > 0) x += side * need * a }
  e = mild(x, z); if (t > 0) { const c = crossing(r, lane(z)); e = mix(e, c.on ? 1 : 0, t); w = mix(w, 8.5, t) } q = [x, w, e]; if (rivCache.size > 20000) rivCache.clear(); rivCache.set(id, q); return q }
const RV = { d: 0, w: 0, e: 0, x: 0, s: 0, r: 0 };
/* the river near a spot, or null: d metres from its middle, w half as wide, e how much of a river it is here (0 to 1), s how it slants */
export function river(x, z) {
  const r = Math.round((x - rivOff()) / RIVER); if (abs(x - r * RIVER - rivOff()) > 310) return null; const i = floor(z / 8), t = z / 8 - i, a = rivStep(i, r), b = rivStep(i + 1, r), e = mix(a[2], b[2], t); if (e <= 0) return null;
  const s = (b[0] - a[0]) / 8, X = mix(a[0], b[0], t), d = abs(x - X) / hypot(1, s); if (d > 76) return null; RV.d = d; RV.w = mix(a[1], b[1], t); RV.e = e; RV.x = X; RV.s = s; RV.r = r; return RV }
export const DRY = -1e9, waterAt = (x, z) => { const r = river(x, z); return r && r.e > .22 && r.d < r.w + 4 ? WL : DRY };
export const wet = (x, z, m = 5) => { const r = river(x, z); return !!r && r.e > .1 && r.d < r.w + m };
export const SPAN = 11.5; // how far past the water a bridge reaches
/* the bridge over x near the road, or null */
export function bridgeAt(x, z) { const r = river(x, z); if (!r || r.d > r.w + SPAN + 6) return null; const k = lane(z), c = crossing(r.r, k); return c.on && abs(z - roadZ(x, k)) < 40 && abs(x - c.x) < 8.5 + SPAN ? c : null }
/* the way from a to b when there is a river in between: the near end of the best bridge, and once you are there its far end. Null when nothing is in the way */
export function detour(ax, az, bx, bz) {
  const n = Math.ceil(hypot(bx - ax, bz - az) / 7); for (let i = 1; i < n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, v = river(x, z); if (!v || v.e < .22 || v.d > v.w) continue; const r = v.r, on = (x, z) => x < rivStep(floor(z / 8), r)[0] ? -1 : 1, s = on(ax, az); if (s === on(bx, bz)) continue;
    let best = null, bd = 1e9; const k0 = lane(az); for (let k = k0 - 3; k <= k0 + 3; k++) { const c = crossing(r, k); if (!c.on) continue; const d = hypot(c.x - ax, c.z - az) + hypot(c.x - bx, c.z - bz); if (d < bd) { bd = d; best = [c, k] } } if (!best) return null;
    const [c, k] = best, e = 12 + SPAN, x1 = c.x + s * e, z1 = roadZ(x1, k), x2 = c.x - s * e, near = hypot(ax - x1, az - z1) < 13 || abs(ax - c.x) < e && abs(az - roadZ(ax, k)) < 9; return near ? { x: x2, z: roadZ(x2, k) } : { x: x1, z: z1 } }
  return null }
export function hAt(x, z) {
  const v = river(x, z); if (!v) return dryAt(x, z); const { d, w, e, r } = v, f = flat(x, z), k = lane(z), q = abs(z - roadZ(x, k)), R = 8 + 22 * nearStop(x); let h = wild(x, z) * f;
  if (q < R + 30) { const c = crossing(r, k); let y = roadY(x, k) * f; if (c.on) y = mix(c.y, y, smooth(24, 74, d)); h = mix(y, h, smooth(R, R + 30, q)) }
  const V = mix(4, 46, smooth(9, 34, q)), a = d - w - 3; h += max(0, WL + 1.4 - h) * (1 - smooth(V * .5, V, a)) * smooth(0, .25, e);
  return mix(h, a < 0 ? WL + 1 - 3.9 * (1 - smooth(w - 4, w + 3, d)) : mix(WL + 1, h, smooth(0, V, a)), e);
}
export const setSeed = s => { seed = s; roadCache.clear(); rivCache.clear(); crossCache.clear() };
export const topOf = (b, x, z) => { if (!b.w) return b.y1; let t = b.w.ax ? (clamp(z, b.z0, b.z1) - b.z0) / (b.z1 - b.z0) : (clamp(x, b.x0, b.x1) - b.x0) / (b.x1 - b.x0); if (b.w.dir < 0) t = 1 - t; return mix(b.y0, b.y1, t) };

// texture layers
export const L = { plain: 0, grass: 1, rock: 2, brick: 3, concrete: 4, window: 5, road: 6, bark: 7, leaf: 8, plank: 9, snow: 10, metal: 11, glass: 12, roof: 13, tuft: 14, glow: 15, sign: 16, tile: 17, cash: 18, paper: 19, straw: 20, twig: 21, crown: 22, fir: 23, books: 24, graff: 25 };
export const SHOPS = ['smokes', 'threads', 'arms', 'bank'];
/* what cars get painted in: the plain colours of a real car park */
export const CARS = [0xbab6aa, 0x8a9294, 0x66705e, 0x26282a, 0x2a3c52, 0x688092, 0x7c2e28, 0x3c5040, 0xa4926e, 0x5a4232];
