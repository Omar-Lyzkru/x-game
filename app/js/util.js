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
export function hAt(x, z) {
  const f = flat(x, z); if (f <= 0) return 0;
  let h = wild(x, z); const k = lane(z), d = abs(z - roadZ(x, k)), R = 8 + 22 * nearStop(x);
  if (d < R + 30) h = mix(roadY(x, k), h, smooth(R, R + 30, d));
  return h * f;
}
export const setSeed = s => { seed = s; roadCache.clear() };
export const topOf = (b, x, z) => { if (!b.w) return b.y1; let t = b.w.ax ? (clamp(z, b.z0, b.z1) - b.z0) / (b.z1 - b.z0) : (clamp(x, b.x0, b.x1) - b.x0) / (b.x1 - b.x0); if (b.w.dir < 0) t = 1 - t; return mix(b.y0, b.y1, t) };

// texture layers
export const L = { plain: 0, grass: 1, rock: 2, brick: 3, concrete: 4, window: 5, road: 6, bark: 7, leaf: 8, plank: 9, snow: 10, metal: 11, glass: 12, roof: 13, tuft: 14, glow: 15, sign: 16, tile: 17, cash: 18, paper: 19, straw: 20, twig: 21, crown: 22, fir: 23, books: 24, graff: 25 };
export const SHOPS = ['smokes', 'threads', 'arms', 'bank'];
/* what cars get painted in: the plain colours of a real car park */
export const CARS = [0xbab6aa, 0x8a9294, 0x66705e, 0x26282a, 0x2a3c52, 0x688092, 0x7c2e28, 0x3c5040, 0xa4926e, 0x5a4232];
