// World worker: turns a chunk coordinate into geometry, colliders and things to interact with.
import { T, PI, sin, cos, abs, min, max, floor, hypot, clamp, mix, rng, pick, hash, noise, smooth, setSeed, hAt, isCity, peakField, roadZ, lane, stopX, STOP, CS, CN, CC, L, SHOPS } from './util.js'; import { cityDecor, shopDecor, wildDecor } from './decor.js'; import { SALE, PLAIN } from './knifelist.js';

const colC = new Map();
const lin = h => { let c = colC.get(h); if (!c) { c = [16, 8, 0].map(s => { const v = (h >> s & 255) / 255; return Math.pow(v, 1.1) }); colC.set(h, c) } return c }; // stored as sqrt(linear)
const ICO = (() => { // one icosphere, shared by leaves and boulders. few: a plain one with 20 sides for small things
  const g = (1 + Math.sqrt(5)) / 2, n = hypot(1, g); let v = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(p => p.map(q => q / n));
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const few = { v: v.slice(), f }, m = {}, mid = (a, b) => { const k = min(a, b) + '_' + max(a, b); if (m[k] === undefined) { const p = v[a].map((q, i) => q + v[b][i]), l = hypot(...p); m[k] = v.length; v.push(p.map(q => q / l)) } return m[k] };
  f = f.flatMap(([a, b, c]) => { const x = mid(a, b), y = mid(b, c), z = mid(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]] }); return { v, f, few };
})();

import { siteAt, glowAt, dealerAt, gasAt, gasStop } from './sites.js'; import * as wild from './wild.js';
class Geo {
  constructor(X, Z) { this.X = X; this.Z = Z; this.p = []; this.n = []; this.c = []; this.u = []; this.l = [] }
  v(p, n, q, k, u, lay, a = 0, b = 0) { this.p.push(p[0] - this.X, p[1], p[2] - this.Z); this.n.push(n[0] * 127, n[1] * 127, n[2] * 127, 0); const s = Math.sqrt(k); this.c.push(min(255, q[0] * s * 255), min(255, q[1] * s * 255), min(255, q[2] * s * 255), 255); this.u.push(u[0], u[1]); this.l.push(lay, a * 255, b * 255, 0) }
  tri(a, b, c, ua, ub, uc, col, lay, k0 = 1, k1 = 1, k2 = 1, N) {
    if (!N) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, m = hypot(x, y, z) || 1, n = [x / m, y / m, z / m]; N = [n, n, n] }
    const q = lin(col); this.v(a, N[0], q, k0, ua, lay); this.v(b, N[1], q, k1, ub, lay); this.v(c, N[2], q, k2, uc, lay);
  }
  quad(a, b, c, d, w, h, col, lay, lo = 1, hi = 1, s = .25, N) { w *= s; h *= s; this.tri(a, b, c, [0, 0], [w, 0], [w, h], col, lay, lo, lo, hi, N && [N[0], N[1], N[2]]); this.tri(a, c, d, [0, 0], [w, h], [0, h], col, lay, lo, hi, hi, N && [N[0], N[2], N[3]]) }
  box(x0, y0, z0, x1, y1, z1, col, lay = 0, o = {}) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, lo = o.ao ?? .72, tc = o.top ?? col, tl = o.topL ?? (lay === L.window || lay === L.glass ? L.roof : lay), s = o.s ?? .25, b = o.back; // back: the side against a wall, left out
    if (b !== 'z1') this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], w, h, col, lay, lo, 1, s); if (b !== 'z0') this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], w, h, col, lay, lo, 1, s);
    if (b !== 'x1') this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], d, h, col, lay, lo, 1, s); if (b !== 'x0') this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], d, h, col, lay, lo, 1, s);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], w, d, tc, tl, 1, 1, s); if (o.bot !== false) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], w, d, col, lay === L.window ? L.concrete : lay, .6, .6, s);
  }
  prism(x, z, r0, r1, y0, y1, n, col, lay, o = {}) { // round, smooth-shaded post or cone
    const ca = o.cap ?? col, a0 = o.a || 0, W = o.wob || (() => 1), ny = (r0 - r1) / (y1 - y0 || 1), nl = hypot(1, ny);
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * T, b = a0 + (i + 1) / n * T, wa = W(i), wb = W((i + 1) % n), A = [x + cos(a) * r0 * wa, y0, z + sin(a) * r0 * wa], B = [x + cos(b) * r0 * wb, y0, z + sin(b) * r0 * wb], C = [x + cos(b) * r1 * wb, y1, z + sin(b) * r1 * wb], D = [x + cos(a) * r1 * wa, y1, z + sin(a) * r1 * wa];
      const na = [cos(a) / nl, ny / nl, sin(a) / nl], nb = [cos(b) / nl, ny / nl, sin(b) / nl], N = o.flat ? null : [nb, na, na, nb];
      if (r1 > .02) this.quad(B, A, D, C, T * r0 / n, y1 - y0, col, lay, o.lo ?? .7, 1, .25, N); else this.tri(B, A, D, [0, 0], [1, 0], [.5, 1], col, lay, o.lo ?? .7, o.lo ?? .7, 1, N && [nb, na, na]);
      if (r1 > .02 && o.cap !== null) this.tri(D, [x, y1, z], C, [cos(a) * r1 / 4, sin(a) * r1 / 4], [0, 0], [cos(b) * r1 / 4, sin(b) * r1 / 4], ca, o.capL ?? lay);
    }
  }
  blob(x, y, z, rx, ry, col, lay, R, o = {}) { // lumpy smooth ellipsoid: foliage and boulders
    const I = o.few ? ICO.few : ICO, j = [], q = [], rz = o.rz ?? rx; for (const v of I.v) { const k = 1 - (o.j ?? .2) + R() * (o.j ?? .2) * 2; let py = v[1] * ry * k; if (o.top !== undefined) py = min(py, o.top); j.push([x + v[0] * rx * k, y + py, z + v[2] * rz * k]); const n = [v[0] / rx, v[1] / ry, v[2] / rz], m = hypot(...n); q.push(n.map(t => t / m)) }
    for (const [a, b, c] of I.f) { const s = i => .6 + .4 * (I.v[i][1] * .5 + .5), u = i => [I.v[i][0] * rx * .3 + I.v[i][1] * .2, I.v[i][2] * rz * .3 + I.v[i][1] * ry * .3], up = o.top !== undefined && j[a][1] > y + o.top - .01 && j[b][1] > y + o.top - .01 && j[c][1] > y + o.top - .01; this.tri(j[a], j[b], j[c], u(a), u(b), u(c), up && o.cap ? o.cap : col, up && o.capL !== undefined ? o.capL : lay, s(a), s(b), s(c), up ? null : [q[a], q[b], q[c]]) }
  }
  wedge(x0, y0, z0, x1, y1, z1, ax, dir, col, lay) {
    const h = (x, z) => { let t = ax ? (z - z0) / (z1 - z0) : (x - x0) / (x1 - x0); if (dir < 0) t = 1 - t; return mix(y0, y1, t) }, a = [x0, h(x0, z0), z0], b = [x1, h(x1, z0), z0], c = [x1, h(x1, z1), z1], d = [x0, h(x0, z1), z1], A = [x0, y0, z0], B = [x1, y0, z0], C = [x1, y0, z1], D = [x0, y0, z1], w = x1 - x0, q = z1 - z0, H = y1 - y0;
    this.quad(d, c, b, a, w, q, col, lay); this.quad(D, C, c, d, w, H, col, lay, .7); this.quad(B, A, a, b, w, H, col, lay, .7); this.quad(C, B, b, c, q, H, col, lay, .7); this.quad(A, D, d, a, q, H, col, lay, .7);
  }
  out() { return this.p.length ? { p: new Float32Array(this.p), n: new Int8Array(this.n), c: new Uint8Array(this.c), u: new Float32Array(this.u), l: new Uint8Array(this.l) } : null }
}

const STOCK = {
  smokes: ['cigs', 'cigs_pink', 'cigs_green', 'can', 'cigs', 'can'],
  threads: ['hoodie_red', 'hoodie_black', 'hoodie_lilac', 'hoodie_green', 'jacket', 'suit', 'tank', 'gloves_black', 'gloves_red', 'gloves_white', 'watch', 'bands'],
  arms: ['karambit_crimson', 'karambit_gold', 'karambit_void', 'butterfly_toxic', 'butterfly_gold', 'butterfly_void', 'revolver_gold', 'smg_pink', 'shotgun_void', 'revolver', 'smg', 'shotgun'],
  gas: ['camp', 'can', 'cigs', 'can', 'cigs_green', 'can'],
  bank: []
};
const PRODUCT = [0xd83848, 0xf0c040, 0x40a0d8, 0x58b860, 0xe8e4d8, 0xd070b0, 0xe88038];

function chunk(cx, cz) {
  const X = cx * CS, Z = cz * CS, g = new Geo(X, Z), dt = new Geo(X, Z), R = rng(floor(hash(cx, cz, 99) * 4294967296)), k = { cx, cz, box: [], pads: [], balls: [], cars: [], shops: [], lamps: [], halos: [], vents: [], seats: [], decks: [], cats: [], perch: [], wires: [], flock: [], shopQ: [], bare: [], plants: [], h: null, city: isCity(cx, cz) };
  const solid = (x0, y0, z0, x1, y1, z1, w) => { k.box.push({ x0, y0, z0, x1, y1, z1, w: w || null }) };
  const box = (x0, y0, z0, x1, y1, z1, c, l, o) => { g.box(x0, y0, z0, x1, y1, z1, c, l, o); solid(x0, y0, z0, x1, y1, z1) };
  const ramp = (x0, y0, z0, x1, y1, z1, ax, dir, c, l) => { g.wedge(x0, y0, z0, x1, y1, z1, ax, dir, c, l); solid(x0, y0, z0, x1, y1, z1, { ax, dir }) };
  const pad = (x, y, z, v, c = 0x4cf0d0) => { g.prism(x, z, 1.5, 1.35, y, y + .22, 14, 0x3a3a44, L.metal, { cap: c, capL: L.glow }); k.pads.push({ x, y: y + .2, z, r: 1.7, v, c }); lamp(x, y + .6, z, c, 6, 1.1, 1.6) };
  const lamp = (x, y, z, c, r, i, s = 0) => { k.lamps.push({ x, y, z, c, r, i }); if (s) k.halos.push({ x, y, z, c, s }) };
  const ball = (x, y, z) => k.balls.push({ x, y, z, c: pick(R, [0xff4b5c, 0xffc53a, 0x43c6ff, 0xff7ae0, 0x7dff6a]), o: R() * T });
  const car = (type, x, y, z, yaw) => k.cars.push({ id: cx + '_' + cz + '_' + k.cars.length, type, x, y, z, yaw, col: pick(R, [0xc8303a, 0xe8e4dc, 0x3060a0, 0xe8b030, 0x282830, 0x3a7858, 0x8a5aa8, 0xd87838]) });
  const tree = (x, y, z, s, leaf) => { const h = 3 * s + R() * 2 * s; g.prism(x, z, .3 * s, .17 * s, y - .5, y + h, 7, 0x7a5a40, L.bark, { cap: null }); solid(x - .2 * s, y - .5, z - .2 * s, x + .2 * s, y + h, z + .2 * s); const n = 2 + floor(R() * 2); for (let i = 0; i < n; i++)g.blob(x + (R() - .5) * 1.6 * s, y + h + i * .8 * s, z + (R() - .5) * 1.6 * s, (1.8 - .25 * i) * s, 1.35 * s, pick(R, leaf), L.leaf, R) };
  const pine = (x, y, z, s) => { g.prism(x, z, .3 * s, .2 * s, y - .6, y + 2 * s, 6, 0x6a4c38, L.bark, { cap: null }); solid(x - .25 * s, y - .6, z - .25 * s, x + .25 * s, y + 6 * s, z + .25 * s); for (let i = 0; i < 3; i++)g.prism(x, z, (2 - .5 * i) * s, i === 2 ? .01 : .5 * s, y + (1.4 + i * 1.6) * s, y + (3.7 + i * 1.7) * s, 9, y > 34 ? 0xc8dce0 : pick(R, [0x3f7550, 0x356848]), L.leaf, { cap: null, lo: .5, a: i, wob: j => j % 2 ? 1.12 : .86 }) };

  /* A walk-in store. at(u,v) maps depth-from-the-street and left-to-right to world x,z. */
  const shop = (type, at, by, W, back, H, wall) => {
    const D = min(back, type === 'bank' ? 21 : 14);
    const m = (f, u0, y0, v0, u1, y1, v1, c, l, o) => { const a = at(u0, v0), b = at(u1, v1); f(min(a[0], b[0]), y0, min(a[1], b[1]), max(a[0], b[0]), y1, max(a[1], b[1]), c, l, o) };
    const S = (...a) => m(box, ...a), G = (...a) => m((...q) => g.box(...q), ...a), D_ = (...a) => m((...q) => dt.box(...q), ...a), y = by + .05, c = W / 2;
    const sg = { smokes: 0xc8202f, threads: 0x2868a8, arms: 0x3c5a34, bank: 0x1c6a50, gas: 0xd8343c }[type], inn = { smokes: 0xe8dcc0, threads: 0xe4d8e4, arms: 0xb0a890, bank: 0xe0dcc8, gas: 0xe8e4d4 }[type];
    S(0, by - .3, 0, back, y, W, type === 'bank' ? 0xd8d0c0 : 0xc0b8a8, L.tile, { bot: false }); S(back - .4, y, 0, back, H, W, wall, L.brick); S(0, y, 0, back - .4, H, .4, wall, L.brick); S(0, y, W - .4, back - .4, H, W, wall, L.brick); if (back > D + .5) S(D - .4, y, .4, D, H - .25, W - .4, inn, L.brick);
    for (const [a, b] of [[.4, c - 1.7], [c + 1.7, W - .4]]) { S(0, y, a, .4, y + .85, b, sg, L.brick); for (let v = a; v < b; v += (b - a) / 3 - .01)G(.05, y + .85, v, .3, y + 2.9, v + .14, 0x2c2c34, L.metal) }
    for (const v of [c - 1.7, c + 1.5]) S(0, y, v, .4, y + 2.9, v + .2, 0x2c2c34, L.metal);
    S(0, y + 2.9, .4, .4, H, W - .4, wall, L.concrete); S(.4, H - .25, .4, back - .4, H, W - .4, 0xe8e4da, L.concrete);
    G(-.3, y + 3.0, c - 4.2, 0, y + 4.9 > H + .6 ? H + .55 : y + 4.9, c + 4.2, 0x22222a, 0);
    { const a = at(-.32, c - 4), b = at(-.32, c + 4), y0 = y + 3.1, y1 = min(H + .45, y + 4.8), r = SHOPS.indexOf(type), v0 = r / 4, v1 = v0 + .25; const q = [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], col = { smokes: 0xffb0a0, threads: 0xa0d8ff, arms: 0xd8f0a0, bank: 0xffe09a }[type]; if (r >= 0) g.tri(q[0], q[1], q[2], [0, v0], [1, v0], [1, v1], col, L.sign); if (r >= 0) g.tri(q[0], q[2], q[3], [0, v0], [1, v1], [0, v1], col, L.sign) }
    m((...q) => g.wedge(q[0], q[1], q[2], q[3], q[4], q[5], abs(at(1, 0)[1] - at(0, 0)[1]) > .5 ? 1 : 0, (at(1, 0)[0] - at(0, 0)[0]) + (at(1, 0)[1] - at(0, 0)[1]) > 0 ? 1 : -1, sg, L.plank), -1.5, y + 2.55, c - 2.6, 0, y + 2.95, c + 2.6);
    for (const u of [D * .3, D * .62]) for (const v of [W * .28, W * .72]) G(u - .15, H - .33, v - 1.3, u + .15, H - .25, v + 1.3, 0xfff2d8, L.glow);
    { const a = at(D * .4, c), b = at(-1.7, c); lamp(a[0], H - .9, a[1], type === 'arms' ? 0xf0ffd0 : type === 'threads' ? 0xffe0f0 : 0xffdca0, max(W, D) * .72, 1.15); lamp(b[0], y + 3.2, b[1], { smokes: 0xff5a48, threads: 0x58b8ff, arms: 0xb0f060, bank: 0xffc860, gas: 0xffb060 }[type], 10, 1.7) }
    const s = { id: cx + '_' + cz + '_' + k.shops.length, type, stands: [], cash: [], clerk: null, vault: null }, P2 = (u, v) => { const a = at(u, v); return { x: a[0], y, z: a[1] } }, dir = (() => { const a = at(0, 0), b = at(1, 0); return Math.atan2(-(a[0] - b[0]), -(a[1] - b[1])) })();
    s.door = P2(-1, c); s.side = P2(-1.2, c + 10); s.mid = P2(D / 2, c); s.r = max(W, D) * .62;
    if (type === 'bank') {
      const cu = D * .42, vu = D * .7; S(cu, y, 2.4, cu + .7, y + 1.1, W - 2.4, 0x7a4a30, L.plank, { top: 0xd8d0c8, topL: L.concrete });
      for (let v = 3; v < W - 3; v += 2.6) G(cu + .3, y + 1.1, v, cu + .36, y + 2.1, v + .08, 0xc8a048, L.metal);
      s.clerk = { ...P2(cu + 1.6, c), yaw: dir };
      S(vu, y, .4, vu + .5, H - .25, c - 1.3, 0x8a8c94, L.metal); S(vu, y, c + 1.3, vu + .5, H - .25, W - .4, 0x8a8c94, L.metal); S(vu, y + 2.7, c - 1.3, vu + .5, H - .25, c + 1.3, 0x8a8c94, L.metal);
      const a = at(vu + .05, c - 1.3), b = at(vu + .45, c + 1.3); s.vault = { x0: min(a[0], b[0]), y0: y, z0: min(a[1], b[1]), x1: max(a[0], b[0]), y1: y + 2.7, z1: max(a[1], b[1]), ...P2(vu, c), yaw: dir };
      for (const [u, v] of [[.35, -3], [.35, -1], [.35, 1], [.35, 3], [.72, -2.4], [.72, 0], [.72, 2.4]]) { const uu = mix(vu + .8, D - .5, u), vv = c + v * W / 14; S(uu - .4, y, vv - .55, uu + .4, y + .5, vv + .55, 0x5c5e68, L.metal); s.cash.push({ ...P2(uu, vv), y: y + .5, n: 250 + floor(R() * 8) * 50 }) }
    } else {
      const cu = D * .72; S(cu, y, W * .26, cu + .7, y + 1.05, W * .74, sg, L.plank, { top: 0xd8d0c0, topL: L.concrete }); s.clerk = { ...P2(cu + 1.5, c), yaw: dir }; s.cash.push({ ...P2(cu + .35, c + W * .16), y: y + 1.05, n: 40 + floor(R() * 7) * 10, till: 1 }); s.way = [P2(1.4, c), P2(D * .56, c), P2(cu - .75, c + W * .16)]; /* how somebody walks to the till */ G(cu + .12, y + 1.05, c + W * .16 - .25, cu + .58, y + 1.08, c + W * .16 + .25, 0x2a2a30, 0);
      if (type === 'arms') { const y1 = y + .92, a = c + 2.35, b = min(W - 2.2, c + 5.2); S(.55, y1 - .1, a, 1.4, y1, b, 0x9a7048, L.plank); for (const v of [a + .05, b - .2]) for (const u of [.6, 1.2]) G(u, y, v, u + .15, y1 - .1, v + .15, 0x6a4a34, L.plank); G(.6, y + .3, a + .2, 1.35, y + .36, b - .2, 0x7a5a40, L.plank); D_(.7, y1, a + .2, 1.05, y1 + .22, a + .55, 0xd8343c, 0); D_(.78, y1 + .22, a + .28, .97, y1 + .3, a + .47, 0x3a3a44, 0); D_(.7, y1, b - .8, 1.25, y1 + .03, b - .25, 0x2c8a90, 0); for (let i = 0; i < 4; i++) D_(.75 + i * .12, y1 + .03, b - .72, .79 + i * .12, y1 + .06, b - .35, 0xc8ccd4, L.metal); D_(.62, y1, (a + b) / 2 + .35, .7, y1 + .7, (a + b) / 2 + .43, 0x3a3a44, 0); D_(.62, y1 + .66, (a + b) / 2 - .05, .8, y1 + .74, (a + b) / 2 + .45, 0x3a3a44, 0); G(.68, y1 + .6, (a + b) / 2 - .1, .92, y1 + .66, (a + b) / 2 + .12, 0xfff0c0, L.glow); s.bench = { ...P2(.98, (a + b) / 2), y: y1 } } /* where guns are worked on */
      const st = [...STOCK[type]]; for (const [u, v] of [[.22, .2], [.22, .8], [.42, .14], [.42, .36], [.42, .64], [.42, .86]]) { const i = floor(R() * st.length), it = st.length > 6 ? st.splice(i, 1)[0] : st[s.stands.length % st.length], p = P2(D * u, W * v); g.prism(p.x, p.z, .38, .3, y, y + .85, 12, 0x3a3a42, L.metal, { cap: sg, capL: L.concrete }); solid(p.x - .28, y, p.z - .28, p.x + .28, y + .85, p.z + .28); s.stands.push({ ...p, y: y + .85, item: it }) }
      if (type === 'arms' && hash(cx, cz, 181) < .75) s.stands[2 + floor(hash(cx, cz, 182) * 4)].item = hash(cx, cz, 183) < .7 ? 'pistol' : 'pistol_gold';
      if (type === 'arms') { const a = floor(hash(cx, cz, 191) * SALE.length); for (let i = 0; i < 4; i++) { const q = s.stands[i ? i + 1 : 0]; if (q.item.startsWith('pistol')) s.stands[1].item = q.item; q.item = i ? SALE[(a + i) % SALE.length] : PLAIN[floor(hash(cx, cz, 192) * PLAIN.length)]; q.knife = 1 } s.page = a + 4 } // four stands of knives, the first one a plain and cheap one
      for (const v0 of [.4, W - 1]) for (let t = 0; t < 3; t++) { const yy = y + .3 + t * .8; G(D * .3, yy, v0, D * .68, yy + .06, v0 + .6, 0x54463c, L.plank); for (let u = D * .3 + .1; u < D * .68 - .3; u += .42) if (R() < .85) D_(u, yy + .06, v0 + .1, u + .22 + R() * .14, yy + .2 + R() * .35, v0 + .5, pick(R, PRODUCT), 0) }
      solid(...(() => { const a = at(D * .3, .4), b = at(D * .68, 1); return [min(a[0], b[0]), y, min(a[1], b[1]), max(a[0], b[0]), y + 2.2, max(a[1], b[1])] })()); solid(...(() => { const a = at(D * .3, W - 1), b = at(D * .68, W - .4); return [min(a[0], b[0]), y, min(a[1], b[1]), max(a[0], b[0]), y + 2.2, max(a[1], b[1])] })());
    }
    shopDecor(type, k, dt, solid, P2, D, W, y, H, hash(cx * 3 + k.shops.length, cz, 217)); k.shops.push(s);
  };

  /* A gas station. at(u,v) again: u in from the street, v from left to right. A roof over the pumps, a small shop, and tools for working on cars */
  const FONT = { G: ['.###', '#...', '#.##', '#..#', '.###'], A: ['.##.', '#..#', '####', '#..#', '#..#'], S: ['.###', '#...', '.##.', '...#', '###.'] };
  const gas = (at, by, W, uP, uS, back, bay) => {
    const m = (f, u0, y0, v0, u1, y1, v1, c, l, o) => { const a = at(u0, v0), b = at(u1, v1); f(min(a[0], b[0]), y0, min(a[1], b[1]), max(a[0], b[0]), y1, max(a[1], b[1]), c, l, o) }, S = (...a) => m(box, ...a), D = (...a) => m((...q) => dt.box(...q), ...a), G = (...a) => m((...q) => g.box(...q), ...a), c = W / 2, P3 = (u, v, y = by) => { const a = at(u, v); return { x: a[0], y, z: a[1] } }, RED = 0xd8343c, WHT = 0xf6f0e2, TEAL = 0x2c8a90;
    const words = (put, s, col) => [...'GAS'].forEach((ch, i) => FONT[ch].forEach((r, j) => [...r].forEach((q, x) => { if (q === '#') put((i * 5 + x - 7) * s, (4 - j) * s, s, col) })));
    G(0, by - .02, 0, uS, by + .035, W, 0x6a6870, L.road, { bot: false }); for (const v of [c - 8.6, c + 8.4]) D(uP - 4, by + .03, v, uP + 4, by + .05, v + .16, 0xf0d060, 0);
    // the roof over the pumps
    const y0 = by + 4.6, y1 = by + 5.5, a0 = uP - 4.4, a1 = uP + 4.4, b0 = c - 9.4, b1 = c + 9.4; S(a0, y0, b0, a1, y1, b1, WHT, L.concrete, { top: 0xb8b4ac, topL: L.roof }); for (const [q0, q1, q2, q3] of [[a0 - .06, b0 - .06, a1 + .06, b0], [a0 - .06, b1, a1 + .06, b1 + .06], [a0 - .06, b0, a0, b1], [a1, b0, a1 + .06, b1]]) { G(q0, y0 + .02, q1, q2, y0 + .3, q3, RED, 0); G(q0, y0 + .3, q1, q2, y0 + .4, q3, 0xfff0c8, L.glow) }
    words((v, y, s, col) => D(a0 - .2, y0 + .38 + y, c + v, a0 - .05, y0 + .38 + y + s, c + v + s, col, 0), .17, RED);
    for (const v of [c - 5, c, c + 5]) { G(uP - 2.6, y0 - .06, v - .8, uP - 2.2, y0, v + .8, 0xfff6e0, L.glow); G(uP + 2.2, y0 - .06, v - .8, uP + 2.6, y0, v + .8, 0xfff6e0, L.glow) } for (const v of [c - 5, c + 5]) { const p = P3(uP, v); lamp(p.x, by + 4.1, p.z, 0xffe8c0, 15, 2.2, 1.6) }
    // pumps, two on each island
    const pumps = []; for (const v of [c - 4.6, c + 4.6]) { S(uP - .6, by, v - 2.7, uP + .6, by + .16, v + 2.7, 0xd8d0c4, L.concrete); for (const e of [-2.45, 2.25]) { S(uP - .13, by, v + e, uP + .13, y0, v + e + .22, WHT, L.metal); G(uP - .15, by + .16, v + e - .02, uP + .15, by + 1.1, v + e + .24, RED, 0) }
      for (const e of [-1.2, 1.2]) { const y = by + .16; S(uP - .3, y, v + e - .42, uP + .3, y + 1.75, v + e + .42, WHT, L.metal); G(uP - .31, y, v + e - .43, uP + .31, y + .55, v + e + .43, TEAL, 0); G(uP - .33, y + 1.75, v + e - .46, uP + .33, y + 2, v + e + .46, RED, 0); for (const s of [-1, 1]) { D(uP + s * .3 - (s < 0 ? .03 : 0), y + 1.1, v + e - .28, uP + s * .3 + (s > 0 ? .03 : 0), y + 1.55, v + e + .28, 0x1c2a30, 0); D(uP + s * .32 - (s < 0 ? .02 : 0), y + 1.36, v + e - .2, uP + s * .32 + (s > 0 ? .02 : 0), y + 1.46, v + e + .12, 0x90f0b0, L.glow); D(uP + s * .34 - .05, y + .75, v + e + .2, uP + s * .34 + .05, y + 1, v + e + .27, 0x24242a, 0); D(uP + s * .36 - .02, y + .28, v + e + .32, uP + s * .36 + .02, y + .85, v + e + .36, 0x24242a, 0) } pumps.push(P3(uP, v + e)) } }
    // the shop
    const w = 18, vs = c - w / 2, H = by + 4.4, sh = (u, v) => at(uS + u, vs + v); shop('gas', sh, by, w, back, H, 0xece4d0); m(box, uS - .4, H, vs - .4, uS + back + .3, H + .5, vs + w + .4, RED, L.concrete, { topL: L.roof }); words((v, y, s, col) => D(uS - .42, by + 3.2 + y * .85, c + v * .9, uS - .31, by + 3.2 + (y + s) * .85, c + (v + s) * .9, col, L.glow), .36, 0xffe070);
    { const y = by + .03; S(uS - 1, y, vs + 1.2, uS - .15, y + 1.9, vs + 2.5, 0x4aa0d8, L.metal); G(uS - 1.02, y + .75, vs + 1.3, uS - 1, y + 1.7, vs + 2.4, 0xc8f0ff, L.glow); S(uS - .9, y, vs + 14.6, uS - .15, y + 1.2, vs + 16.8, 0xf4f0e8, L.metal); D(uS - .92, y + .3, vs + 14.9, uS - .9, y + .8, vs + 16.5, 0x3a90d0, 0) }
    // the tall sign
    { const v = 1.6, u = 1.4, y = by; S(u - .12, y, v - .12, u + .12, y + 9.4, v + .12, 0x5a5660, L.metal); S(u - 1.7, y + 6.2, v - .16, u + 1.7, y + 9.4, v + .16, RED, 0); G(u - 1.6, y + 4.9, v - .13, u + 1.6, y + 6.1, v + .13, WHT, 0); for (const s of [-1, 1]) { words((q, h, z, col) => D(u + s * q * 1 - (s < 0 ? z : 0), y + 7.25 + h, v + s * .16 - (s < 0 ? .06 : 0), u + s * q + (s > 0 ? z : 0), y + 7.25 + h + z, v + s * .16 + (s > 0 ? .06 : 0), col, L.glow), .2, 0xfff4d0); for (const [h, k0] of [[5.62, 0x2a2a32], [5.12, TEAL]]) for (let i = 0; i < 4; i++) D(u - 1.3 + i * .68, y + h, v + s * .13 - (s < 0 ? .03 : 0), u - .85 + i * .68, y + h + .32, v + s * .13 + (s > 0 ? .03 : 0), k0, 0) } const p = P3(u, v); lamp(p.x, y + 7.4, p.z, 0xff7a50, 13, 1.8, 3) }
    // tools: in an open garage where there is room for one, else beside the shop
    let tl; if (bay) { const v0 = vs + w + 1.2, v1 = v0 + 8.4, u1 = uS + 9.4, y = by + .03, h = by + 4.4; S(u1 - .3, y, v0, u1, h, v1, WHT, L.brick); S(uS, y, v0, u1 - .3, h, v0 + .3, WHT, L.brick); S(uS, y, v1 - .3, u1 - .3, h, v1, WHT, L.brick); S(uS - .3, h, v0 - .3, u1 + .3, h + .5, v1 + .3, TEAL, L.concrete, { topL: L.roof }); G(uS - .1, h - .75, v0, uS + .1, h, v1, TEAL, L.metal); G(uS + 3, h - .12, v0 + 2, uS + 6, h - .02, v0 + 2.3, 0xfff6e0, L.glow); G(uS + 3, h - .12, v1 - 2.3, uS + 6, h - .02, v1 - 2, 0xfff6e0, L.glow); const p = P3(uS + 4.5, (v0 + v1) / 2); lamp(p.x, h - .6, p.z, 0xe8fff4, 11, 1.8, 0); for (const q of [v0 + 2.2, v1 - 2.8]) G(uS + 1, y, q, uS + 7.2, y + .06, q + .6, 0xe8b838, L.metal); for (let i = 0; i < 3; i++) for (let j = 0; j < 4 - i; j++) { const e = P3(uS + 8.1, v0 + 1 + j * .72 + i * .36); dt.prism(e.x, e.z, .33, .33, y + i * .24, y + .22 + i * .24, 12, 0x1c1c22, 0) } tl = [uS + 8.5, v1 - 2.4, y] } else tl = [uS - 1.1, vs - 1.6, by + .03];
    { const [u, v, y] = tl; S(u - .35, y, v - .75, u + .35, y + 1.05, v + .75, RED, L.metal, { top: 0x3a3a44 }); for (let i = 0; i < 4; i++) D(u - .37, y + .14 + i * .23, v - .68, u - .35, y + .32 + i * .23, v + .68, 0xe8e0d4, 0); D(u - .2, y + 1.05, v - .5, u + .1, y + 1.16, v - .1, 0xf0c030, 0); D(u - .1, y + 1.05, v + .1, u - .04, y + 1.09, v + .6, 0xb8bcc4, L.metal); for (const e of [-.55, -.2, .2]) { const p = P3(u + .15, v + e + .35); dt.prism(p.x, p.z, .06, .05, y + 1.05, y + 1.3, 8, [0x38c0c8, 0xf078a8, 0xf0c838][floor((e + .6) * 2.4)], 0) } }
    const a = P3(uP, c); k.gas = { id: 'g' + cx + '_' + cz, x: a.x, y: by, z: a.z, r: 24, pumps, tools: P3(tl[0], tl[1], tl[2]), bay: bay ? P3(uS + 4, vs + w + 5.4) : null };
  };

  /* street life. Its own random numbers, so adding things here never changes the layout of a seed */
  const cityLife = () => {
    const Q = rng(floor(hash(cx, cz, 177) * 4294967296)), P = a => pick(Q, a), NEON = [0xff4a86, 0x38d8e8, 0xffa838, 0x9a7cff]; if (!k.life) return;
    for (let q = 0; q < 4; q++) {
      const x0 = X + 8 + (q & 1) * 26, up = q < 2, zf = up ? Z + 8 : Z + 56, h = k.life[q], O = (s, u0, d0, y0, u1, d1, y1, c, l) => { const a = up ? zf - d1 : zf + d0, b = up ? zf - d0 : zf + d1; dt.box(x0 + u0, y0, a, x0 + u1, y1, b, c, l); if (s) solid(x0 + u0, y0, a, x0 + u1, y1, b) }, zz = d => up ? zf - d : zf + d, y = .22;
      let stall = 0; for (const u of [2.2, 7.4, 12.6, 17]) {
        const r = Q(); if (r < .2) { const c = P(NEON), b = P([0x30405c, 0xb83040, 0xd8d4c8, 0x2c6a60]); O(1, u, .05, y, u + 1.15, .8, y + 2, b, L.metal); O(0, u + .1, .8, y + .75, u + .85, .84, y + 1.85, c, L.glow); for (let i = 0; i < 3; i++)for (let j = 0; j < 3; j++) O(0, u + .17 + j * .23, .84, y + .85 + i * .34, u + .29 + j * .23, .87, y + 1.04 + i * .34, P(PRODUCT), 0); O(0, u + .92, .8, y + 1, u + 1.06, .84, y + 1.5, 0x20222a, 0); lamp(x0 + u + .5, 1.5, zz(1.5), c, 6.5, 1.7, 1.9) }
        else if (r < .34 && !stall && u < 17) { // a noodle counter with stools and lanterns
          stall = 1; const c = P([0xc8303a, 0x2a7a78, 0xe08a30]); O(1, u, .15, y, u + 3.6, .75, y + 1.05, 0x6a4630, L.plank); O(0, u - .1, .1, y + 1.05, u + 3.7, .9, y + 1.12, 0xb88a58, L.plank); for (let i = 0; i < 8; i++)O(0, u - .15 + i * .49, 0, y + 2.45, u + .34 + i * .49, 1.55, y + 2.55, i & 1 ? 0xeee4cc : c, L.plain); for (let i = 0; i < 6; i++)O(0, u + .1 + i * .58, .92, y + 2.05, u + .62 + i * .58, .95, y + 2.45, i & 1 ? 0xeee4cc : c, 0);
          for (let i = 0; i < 3; i++) { const lx = x0 + u + .5 + i * 1.3; dt.prism(lx, zz(1.45), .15, .15, y + 1.95, y + 2.3, 8, 0xff8040, L.glow); k.halos.push({ x: lx, y: y + 2.1, z: zz(1.45), c: 0xff7a30, s: .95 }); dt.prism(lx, zz(1.45), .17, .17, y + .5, y + .6, 8, 0x8a3038, 0); k.seats.push({ x: lx, y: y + .6, z: zz(1.45), yaw: up ? PI : 0, in: 1 }); dt.prism(lx, zz(1.45), .05, .05, y, y + .5, 5, 0x50525c, L.metal) }
          dt.prism(x0 + u + 2.9, zz(.45), .2, .22, y + 1.12, y + 1.45, 10, 0x9aa0a8, L.metal, { cap: 0x3a2c24 }); for (let i = 0; i < 4; i++)dt.prism(x0 + u + .5 + i * .42, zz(.5), .07, .11, y + 1.12, y + 1.22, 8, P([0xf0ece0, 0x4878a0]), 0, { cap: 0xe0b060 }); k.vents.push([x0 + u + 2.9, y + 1.5, zz(.45), .5]); lamp(x0 + u + 1.8, 2.2, zz(1.1), 0xff9a50, 8.5, 2.3);
        } else if (r < .5) { O(1, u, .1, y, u + 1.7, .55, y + .45, 0x8a8078, L.concrete); for (let i = 0; i < 3; i++)dt.blob(x0 + u + .3 + i * .55, y + .7, zz(.32), .34, .36, P([0x4a7a48, 0x5c8a4a, 0x3a6a50]), L.leaf, Q); if (Q() < .5) dt.blob(x0 + u + .85, y + 1, zz(.32), .12, .12, P([0xff8aa8, 0xffd860, 0xf0f0ff]), 0, Q) }
        else if (r < .62) { for (const o of [.5, 1.3]) k.seats.push({ x: x0 + u + o, y: y + .46, z: zz(.5), yaw: up ? 0 : PI }); O(1, u, .25, y + .38, u + 1.8, .7, y + .46, 0x8a5c3c, L.plank); O(0, u, .16, y + .6, u + 1.8, .22, y + .95, 0x8a5c3c, L.plank); for (const o of [.15, 1.55]) O(0, u + o, .2, y, u + o + .1, .66, y + .38, 0x30323a, L.metal) }
        else if (r < .76) { for (let i = 0; i < 3; i++)dt.blob(x0 + u + i * .5, y + .25, zz(.4 + Q() * .2), .34, .34, P([0x2a2c36, 0x33363f, 0x1f2a30]), 0, Q); O(1, u + 1.4, .1, y, u + 2, .65, y + .5, 0x9a7048, L.plank); if (Q() < .6) O(1, u + 1.45, .15, y + .5, u + 1.95, .6, y + .9, 0xb08858, L.plank) }
        if (r > .45 && r < .95 && Q() < .7) for (let i = 0; i < 2; i++) { const a = u + .2 + i * .85, b = y + 1.25 + Q() * .2, c = P([0xe8dcc0, 0xc84050, 0x3a7a90, 0xe0a840, 0x5a4a80]); O(0, a, 0, b, a + .65, .02, b + .9, c, 0); O(0, a + .08, .02, b + .5, a + .57, .03, b + .8, P([0x20222c, 0xf0e8d8, 0xe86a50]), 0); O(0, a + .08, .02, b + .15, a + .4, .03, b + .22, 0x20222c, 0) }
      }
      for (let i = 0; i < 3; i++) { const u = 2 + Q() * 17, yy = 5.6 + 4 * floor(Q() * max(1, h / 4 - 1)); if (yy < h - 1) { O(0, u, 0, yy, u + .95, .42, yy + .65, 0xb4b8bc, L.metal); O(0, u + .12, .42, yy + .1, u + .62, .44, yy + .55, 0x4a4e56, 0) } }
    }
    for (const [o, a, b] of [[8, 0, 1], [34, 2, 3]]) { // lights and washing across the alley
      for (let i = 0; i < 2; i++) { const z = Z + o + 4 + i * 10 + Q() * 4, y = 4.3 + Q() * .8, c = P([0xffb860, 0xffb860, 0xff6a90, 0x58d8e0]); for (let j = 0; j < 7; j++) { const t = j / 6, sag = y - sin(t * PI) * .5, xx = X + 30 + t * 4; if (j < 6) { const s2 = y - sin((j + 1) / 6 * PI) * .5; dt.quad([xx, sag - .015, z], [xx + .667, s2 - .015, z], [xx + .667, s2 + .015, z], [xx, sag + .015, z], 1, 1, 0x20222a, 0) } if (j % 6) { dt.box(xx - .05, sag - .16, z - .05, xx + .05, sag - .03, z + .05, c, L.glow); k.halos.push({ x: xx, y: sag - .1, z, c, s: .42 }) } } lamp(X + 32, y - .8, z, c, 7.5, 1.5) }
      if (min(k.life[a], k.life[b]) >= 8 && Q() < .75) { const z = Z + o + 9 + Q() * 6, y = 6.6; dt.box(X + 30, y, z - .01, X + 34, y + .025, z + .01, 0x30323a, 0); for (let j = 0; j < 4; j++) if (Q() < .85) { const xx = X + 30.35 + j * .88, w = .45 + Q() * .25, t = .6 + Q() * .5; dt.box(xx, y - t, z - .015, xx + w, y, z + .015, P([0xd8d4cc, 0xb84a58, 0x4a7aa0, 0xd8b050, 0x5a8a70, 0x8a6aa0]), 0) } }
    }
    for (const [x, z] of [[1.6, 24], [40, 1.6]]) { dt.prism(X + x, Z + z, .5, .5, .02, .035, 14, 0x34363e, L.metal); if (Q() < .55) k.vents.push([X + x, .1, Z + z, 1]) }
  };

  /* bicycles, skateboards and more kinds of parked car. Decided by place (hash), never by R, so a seed keeps its layout and every older car keeps its id */
  const board = (x, y, z, yaw, how, h) => k.decks.push([x, y, z, how, yaw, h]); // how: 0 on its wheels, 1 upside down, 2 leaning on whatever is behind it. skate.js draws them, so you can take one
  const HC = (i, n) => hash(cx * 16 + i, cz, n), PAINT = [0xc8303a, 0xe8e4dc, 0x3060a0, 0x282830, 0x3a7858, 0x8a9098, 0x6a2838, 0xb8a078, 0x58a0a8, 0xd87838], CYC = [0x2a8a88, 0xd84848, 0xf0c040, 0x30343c, 0xe8e4d8, 0x5078c0, 0xe88aa0, 0x58a058];
  const put = (type, x, y, z, yaw, col) => k.cars.push({ id: cx + '_' + cz + '_' + k.cars.length, type, x, y, z, yaw, col }), cyc = (x, y, z, yaw, i) => put('cycle', x, y, z, yaw, CYC[floor(HC(i, 196) * 8)]);
  const style = (c, i) => { const r = HC(i, 191); if (c.type === 'van' && r < .38) c.type = 'truck'; if (c.type !== 'car' || r < .13) return; c.type = r < .25 ? 'hatch' : r < .35 ? 'wagon' : r < .47 ? 'pickup' : r < .57 ? 'taxi' : r < .69 ? 'coupe' : r < .82 ? 'suv' : r < .94 ? 'muscle' : 'police'; if (c.type === 'police') c.col = 0xe8eaf0; if (c.type === 'taxi') c.col = 0xf0b820; else if (HC(i, 192) < .5) c.col = PAINT[floor(HC(i, 193) * 10)] };
  const streetProps = () => {
    // more cars along the kerbs of the other three streets, between the corners. Two lanes stay open
    for (let i = 0; i < 4; i++) { const a = 14 + i * 11, f = HC(i, 187) < .5; for (const [n, p, x, z, w] of [[188, .42, X + a, Z + 4.4, PI / 2], [189, .36, X + 59.6, Z + a, 0], [190, .36, X + a, Z + 59.6, PI / 2]]) if (HC(i, n) < p) { const q = i + n; put(HC(q, 194) < .16 ? 'van' : 'car', x, 0, z, w + (f ? PI : 0), PAINT[floor(HC(q, 195) * 10)]) } }
    k.cars.forEach(style); const y = .22;
    if (k.gas) return; if (!k.life) { // skate park
      dt.quad([X + 12.5, .256, Z + 45.6], [X + 53, .256, Z + 45.6], [X + 53, .256, Z + 20.6], [X + 12.5, .256, Z + 20.6], 40, 25, 0xaaa69e, L.concrete);
      const rail = (x0, z0, x1, z1, h) => { dt.box(x0 - .035, y + h - .07, z0 - .035, x1 + .035, y + h, z1 + .035, 0xe8c030, L.metal); solid(x0 - .05, y + h - .1, z0 - .05, x1 + .05, y + h, z1 + .05); for (let t = 0; t <= 1; t += .25) { const x = mix(x0, x1, t), z = mix(z0, z1, t); dt.box(x - .03, y, z - .03, x + .03, y + h - .06, z + .03, 0x70747c, L.metal); solid(x - .04, y, z - .04, x + .04, y + h - .1, z + .04) } }, ledge = (x0, z0, x1, z1, h, c) => { box(x0, y, z0, x1, y + h, z1, c, L.concrete); dt.box(x0 - .02, y + h - .05, z0 - .02, x1 + .02, y + h + .004, z1 + .02, 0x8a8e96, L.metal) };
      rail(X + 39, Z + 34.2, X + 50, Z + 34.2, .62); rail(X + 29.4, Z + 35.5, X + 29.4, Z + 44.5, .52); ledge(X + 37.5, Z + 43.9, X + 48, Z + 44.7, .55, 0xc8c0b4); ledge(X + 28.6, Z + 23.2, X + 29.6, Z + 29.4, .5, 0xb87868);
      for (const [i, bx, bz, w] of [[0, 32.5, 27, .4], [1, 24.5, 21.8, 2.1], [2, 44, 35, 1.2], [3, 34.2, 41.5, 0]]) if (HC(i, 185) < .8) board(X + bx, y + .02, Z + bz, w + HC(i, 186) * .8, HC(i, 184) < .25 ? 1 : 0, HC(i, 197)); board(X + 44, 3 - 2.78, Z + 36.86, 0, 2, HC(5, 197)); cyc(X + 33.4, y + .02, Z + 20.4, .5, 0); if (HC(1, 185) < .6) cyc(X + 35, y + .02, Z + 20.1, .8, 1); return }
    for (let q = 0; q < 4; q++) for (let e = 0; e < 2; e++) { // along the side walls, clear of doors (z0 + 6 to 15.3), corners and lamps
      const i = q * 2 + e, r = HC(i, 185), s = q & 1 ? 1 : -1, x = X + (q & 1 ? 56 : 8), z = Z + 8 + (q >> 1) * 26 + (e ? 18.6 : 3), v = HC(i, 186), yw = v < .5 ? 0 : PI; if (r < .1) cyc(x + s * .42, y, z + v - .5, yw, i);
      else if (r < .17) { for (const o of [-1.05, 1.05]) { cyc(x + s * .5, y, z + o, yw, i + (o > 0 ? 8 : 0)); const px = x + s * .2; for (const j of [-.32, .32]) dt.prism(px, z + o + j, .025, .025, y, y + .78, 6, 0xa8acb4, L.metal); dt.box(px - .025, y + .75, z + o - .34, px + .025, y + .8, z + o + .34, 0xa8acb4, L.metal) } }
      else if (r < .27) board(x + s * .2, y, z + v - .5, s > 0 ? -PI / 2 : PI / 2, 2, HC(i, 197)); else if (r < .32) board(x + s * (.7 + v * .5), y, z + v * 2 - 1, v * T, v < .3 ? 1 : 0, HC(i, 197));
      else if (r < .5) { const a = x + s * 1.36, l = 1.5 + v * .8; box(a - .2, y, z - l, a + .2, y + .46, z + l, [0xb8b0a4, 0x9a8478, 0x8a9098][floor(v * 3)], L.concrete); dt.box(a - .21, y + .42, z - l - .01, a + .21, y + .465, z + l + .01, 0x6a6e76, L.metal); if (r > .44) board(a - s * .42, y, z, 0, 0, HC(i, 197)) } }
  };
  const wildProps = near0 => { // now and then someone left a bicycle in the woods
    if (HC(0, 185) > (mtn(X, Z) ? .05 : .09)) return; const x = X + 8 + HC(1, 186) * 48, z = Z + 8 + HC(2, 186) * 48, y = hAt(x, z), sl = hypot(hAt(x + 1, z) - y, hAt(x, z + 1) - y); if (sl > .25 || near0(x, z) || k.box.some(b => x > b.x0 - 1.4 && x < b.x1 + 1.4 && z > b.z0 - 1.4 && z < b.z1 + 1.4)) return; cyc(x, y, z, HC(3, 186) * T, 0) };
  const mtn = (x, z) => hAt(x + 32, z + 32) > 26;

  if (k.city) {
    for (let j = 0; j < 8; j++)for (let i = 0; i < 8; i++) { const x = X + i * 8, z = Z + j * 8; if (i % 7 && j % 7) continue; g.quad([x, 0, z + 8], [x + 8, 0, z + 8], [x + 8, 0, z], [x, 0, z], 8, 8, 0x62626c, L.road) }
    for (let i = 0; i < 8; i++) { const a = 8 + i * 6.4; for (const A of [1, 0]) { const p = A ? [X - .12, Z + a + 3] : [X + a, Z + .12], w = A ? .24 : 3, d = A ? 3 : .24; dt.quad([p[0], .025, p[1]], [p[0] + w, .025, p[1]], [p[0] + w, .025, p[1] - d], [p[0], .025, p[1] - d], 1, 1, 0xf0d060, L.plain) } }
    for (let i = 0; i < 5; i++) { const a = 1 + i * 1.05; dt.quad([X + a, .03, Z + 9.5], [X + a + .55, .03, Z + 9.5], [X + a + .55, .03, Z + 6.8], [X + a, .03, Z + 6.8], 1, 1, 0xd8d8d8, 0); dt.quad([X + 6.8, .03, Z + a + .55], [X + 9.5, .03, Z + a + .55], [X + 9.5, .03, Z + a], [X + 6.8, .03, Z + a], 1, 1, 0xd8d8d8, 0) }
    box(X + 6, 0, Z + 6, X + 58, .22, Z + 58, 0x9b968e, L.concrete, { bot: false });
    const down = clamp((noise(cx * .45, cz * .45, 31) * 1.3 - .1) + .15, .16, 1.15);
    if (gasAt(cx, cz)) { // gas station. One of the parked cars is in for work
      gas((u, v) => [X + 8 + u, Z + 9 + v], .22, 46, 9, 19, 14, 1); for (let i = 0; i < 7; i++) { const x = X + 44 + R() * 11, z = Z + (i & 1 ? 10 + R() * 9 : 46 + R() * 9); tree(x, .2, z, .8 + R() * .5, [0x5c9a40, 0x4a8840, 0x86ac48]) } car('car', X + 17 + 5.6, .22, Z + 32 - 5, 0); car(R() < .5 ? 'van' : 'bike', X + 46.5, .22, Z + 26, PI / 2); car('car', X + 46.5, .22, Z + 38, -PI / 2)
    } else if (R() < .13) { // skate park
      g.quad([X + 9, .24, Z + 55], [X + 55, .24, Z + 55], [X + 55, .24, Z + 9], [X + 9, .24, Z + 9], 46, 46, 0x6f9c4a, L.grass);
      for (let i = 0; i < 12; i++) { const x = X + 11 + R() * 42, z = Z + (i % 2 ? 11 + R() * 8 : 46 + R() * 7); tree(x, .2, z, 1 + R() * .6, [0x5c9a40, 0x4a8840, 0x86ac48]) }
      ramp(X + 14, .22, Z + 24, X + 22, 3.4, Z + 40, 0, 1, 0xb8b0a8, L.concrete); box(X + 22, .22, Z + 24, X + 27, 3.4, Z + 40, 0xb8b0a8, L.concrete); ramp(X + 37, .22, Z + 24, X + 42, 4.6, Z + 32, 0, 1, 0xc8202f, L.plank); ramp(X + 42, .22, Z + 24, X + 49, 4.6, Z + 32, 0, -1, 0xc8202f, L.plank);
      box(X + 36, .22, Z + 37, X + 52, 4.5, Z + 37.6, 0xe0a040, L.brick); box(X + 36, .22, Z + 42, X + 52, 4.5, Z + 42.6, 0x4090b0, L.brick); pad(X + 32, .22, Z + 32, 25); ball(X + 32, 18, Z + 32); ball(X + 46, 9, Z + 28); car('bike', X + 30, .22, Z + 20, 0);
    } else {
      const hs = k.life = [], WC = [0xd8b898, 0xc07860, 0xa8a8b0, 0xe0d0b0, 0x8898a8, 0xb86850, 0x98a890, 0xd0909a], s0 = floor(R() * 4), s1 = R() < .6 ? (s0 + 1 + floor(R() * 3)) % 4 : -1, base = ((cx + cz * 2) % 4 + 4) % 4;
      for (let q = 0; q < 4; q++) {
        const x0 = X + 8 + (q & 1) * 26, z0 = Z + 8 + (q >> 1) * 26, w = 22, h = 4 * (2 + floor((R() * .75 + .25) * 13 * down)), c = pick(R, WC), l = R() < .22 ? L.glass : R() < .3 ? L.brick : L.window, isShop = q === s0 || q === s1; hs.push(h); if (isShop) k.shopQ.push(q); if (l === L.brick) k.bare.push(q);
        if (isShop) { const H = 4.6; shop(SHOPS[(base + (q === s0 ? 0 : 2)) % 4], q & 1 ? (u, v) => [x0 + w - u, z0 + w - v] : (u, v) => [x0 + u, z0 + v], .22, w, w, H, c); box(x0, H, z0, x0 + w, h, z0 + w, c, l, { top: 0x77757c, topL: L.roof, ao: .9 }) }
        else { box(x0, .2, z0, x0 + w, h, z0 + w, c, l, { top: 0x77757c, topL: L.roof, bot: false }); g.box(x0 - .25, 3.6, z0 - .25, x0 + w + .25, 4, z0 + w + .25, 0xc8c0b4, L.concrete); const sx = q & 1 ? x0 + w : x0 - .06, dz = z0 + 6 + R() * 8; g.box(sx, .22, dz, sx + .06, 2.6, dz + 1.3, 0x5a3c30, L.plank); { const o = q & 1 ? .35 : -.35; g.box(sx + o - .12, 2.85, dz + .5, sx + o + .12, 3.05, dz + .8, 0xffd890, L.glow); lamp(sx + o * 2, 2.7, dz + .65, 0xffb468, 5.5, 1.5, .9) } if (R() < .7) { const ax = x0 + 3 + R() * 10; box(ax, 2.9, z0 - 1.6, ax + 6, 3.15, z0, pick(R, [0xc8202f, 0x2060a8, 0xe0a030, 0x208868]), L.plank) } }
        g.box(x0 - .3, h - .5, z0 - .3, x0 + w + .3, h - .1, z0 + w + .3, 0xb8b0a4, L.concrete);
        if (R() < .45) { const sx = x0 + 3 + R() * 12; g.box(sx, 5, z0 - .35, sx + 1.2, min(h, 11), z0, ...(c => { lamp(sx + .6, 6.4, z0 - 1.1, c, 11, 1.9, 3.4); return [c] })(pick(R, [0xff3a70, 0x40e0ff, 0xffb030, 0x70ff80])), L.glow) }
        const e = .35; for (const b of [[x0, z0, x0 + w, z0 + e], [x0, z0 + w - e, x0 + w, z0 + w], [x0, z0 + e, x0 + e, z0 + w - e], [x0 + w - e, z0 + e, x0 + w, z0 + w - e]]) if (R() < .8) box(b[0], h, b[1], b[2], h + .6, b[3], 0xa8a29c, L.concrete);
        let ty = h; if (R() < .4) { const h2 = h + 4 * (1 + floor(R() * 3)); box(x0 + 5, h, z0 + 5, x0 + 17, h2, z0 + 17, c, l, { top: 0x77757c, topL: L.roof }); ty = h2; if (R() < .7) ramp(x0 + 7, h, z0 + 1.5, x0 + 15, min(h2, h + 4), z0 + 4.8, 0, R() < .5 ? 1 : -1, 0x8a7a68, L.plank) }
        else {
          for (let i = 0; i < 3; i++) { const ax = x0 + 2 + R() * 15, az = z0 + 2 + R() * 15, s = 1.4 + R() * 1.6, t = 1 + R(); box(ax, h, az, ax + s, h + t, az + s, 0xb8bcc0, L.metal, { s: .5 }); dt.prism(ax + s / 2, az + s / 2, s * .36, s * .36, h + t, h + t + .12, 10, 0x50545c, L.metal) }
          if (R() < .45) { const tx = x0 + 15, tz = z0 + 15; for (const [a, b] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) g.box(tx + a - .1, h, tz + b - .1, tx + a + .1, h + 3, tz + b + .1, 0x5a4a40, 0); g.prism(tx, tz, 2, 2, h + 3, h + 6, 14, 0x8a6248, L.plank, { cap: 0x6a4a38 }); g.prism(tx, tz, 2.2, .01, h + 6, h + 7.4, 14, 0x5a5058, L.metal); solid(tx - 1.7, h + 3, tz - 1.7, tx + 1.7, h + 6.4, tz + 1.7) }
          if (R() < .4) { const b = R() < .5; ramp(x0 + 8, h, z0 + (b ? 14 : 2), x0 + 12, h + 2.6, z0 + (b ? 21.6 : 9.6), 1, b ? 1 : -1, 0xd8a040, L.plank) }
        }
        if (R() < .4) pad(x0 + 11, ty, z0 + (ty > h ? 11 : 8), 24 + R() * 8);
        if (R() < .38) { const bz = z0 + w - .8; for (const o of [4, 17]) g.box(x0 + o, h, bz, x0 + o + .3, h + 2, bz + .3, 0x44444c, L.metal); box(x0 + 3, h + 2, bz, x0 + 19, h + 7, bz + .4, pick(R, [0xf04858, 0xf8c840, 0x38a8d8, 0xf0f0e8]), 0); g.box(x0 + 4.5, h + 3, bz - .05, x0 + 12, h + 4, bz, 0x222228, 0); g.box(x0 + 4.5, h + 4.6, bz - .05, x0 + 16, h + 5.8, bz, 0x222228, 0) }
        if (R() < .55 && !isShop) { const n = floor((h - 2) / 3.1), west = R() < .5; for (let i = 0; i < n; i++) { const y = 3 + i * 3.1, z = z0 + 3 + (i % 2 ? 7 : 0) + (q & 2 ? 6 : 0), x = west ? x0 - 1.7 : x0 + w; box(x, y, z, x + 1.7, y + .18, z + 5, 0x4a4a54, L.metal, { s: .5 }); const r = west ? x : x + 1.62; for (const zz of [z, z + 2.45, z + 4.9]) dt.box(r, y + .18, zz, r + .08, y + 1.1, zz + .08, 0x4a4a54, 0); dt.box(r, y + 1, z, r + .08, y + 1.1, z + 5, 0x4a4a54, 0) } }
        if (R() < .5) ball(x0 + 4 + R() * 14, ty + 4 + R() * 5, z0 + 4 + R() * 14);
      }
      for (const [a, b, ax] of [[0, 1, 0], [2, 3, 0], [0, 2, 1], [1, 3, 1]]) if (R() < .6) { const y = min(hs[a], hs[b]), o = 6 + R() * 8, bx = X + 8 + (a & 1) * 26, bz = Z + 8 + (a >> 1) * 26; if (ax) box(bx + o, y - .2, bz + 21.5, bx + o + 1.6, y + .02, bz + 26.5, 0x9a7450, L.plank); else box(bx + 21.5, y - .2, bz + o, bx + 26.5, y + .02, bz + o + 1.6, 0x9a7450, L.plank) }
      if (R() < .6) pad(X + 32, .22, Z + 32, 30);
    }
    for (let i = 0; i < 4; i++)if (R() < .6) car(R() < .32 ? 'bike' : R() < .3 ? 'van' : 'car', X + 4.4, 0, Z + 14 + i * 11, R() < .5 ? 0 : PI);
    for (const [lx, lz] of [[7, 20], [7, 46], [20, 7], [46, 7]]) { g.prism(X + lx, Z + lz, .1, .06, .2, 6, 7, 0x3c3c44, 0); solid(X + lx - .08, .2, Z + lz - .08, X + lx + .08, 6, Z + lz + .08); const dx = lx === 7 ? -1.8 : 0, dz = lz === 7 ? -1.8 : 0; g.box(X + lx + min(dx, -.05), 5.9, Z + lz + min(dz, -.05), X + lx + .05, 6, Z + lz + .05, 0x3c3c44, 0); g.box(X + lx + dx - .22, 5.76, Z + lz + dz - .22, X + lx + dx + .22, 5.9, Z + lz + dz + .22, 0xffe0a0, L.glow); lamp(X + lx + dx, 5.6, Z + lz + dz, 0xffaa58, 13, 2.4, 2.2) }
    if (k.life && dealerAt(cx, cz)) { const v = 13 + floor(hash(cx, cz, 342) * 2) * 26 + 3; k.deal = { id: 'd' + cx + '_' + cz, x: X + 32, y: .22, z: Z + v, box: { x: X + 32, y: .72, z: Z + v + 1.3 } }; box(X + 31.6, .22, Z + v + 1, X + 32.4, .72, Z + v + 1.6, 0x4a4458, L.plank); lamp(X + 32, 2.4, Z + v, 0xb060ff, 9, 2, 1.4) } cityLife(); streetProps(); cityDecor(cx, cz, k, dt, solid, lamp);
  } else {
    const n = CN + 1, m = n + 2, hh = new Float32Array(m * m); for (let j = 0; j < m; j++)for (let i = 0; i < m; i++)hh[j * m + i] = hAt(X + (i - 1) * CC, Z + (j - 1) * CC);
    const site = siteAt(cx, cz); let level = 0; if (site) { let n0 = 0; for (let j = 4; j < 15; j++) for (let i = 4; i < 15; i++) { level += hh[j * m + i]; n0++ } level /= n0; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) hh[j * m + i] = mix(level, hh[j * m + i], smooth(25, 31.5, max(abs((i - 1) * CC - 32), abs((j - 1) * CC - 32)))) } // a hidden place stands on level ground, and the edges of the tile stay as they are
    const h = k.h = new Float32Array(n * n), nor = [], mw = [], tint = [], autumn = smooth(.55, .68, noise(X / 330, Z / 330, 88));
    const pk = smooth(.42, .56, peakField(X + 32, Z + 32)), mt = pk > .5, leaf = autumn > .5 ? [0xd8742a, 0xc2472c, 0xe0a834] : [0x4f9a3a, 0x3c8238, 0x79b046];
    for (let j = 0; j < n; j++)for (let i = 0; i < n; i++) {
      const q = (j + 1) * m + i + 1, y = hh[q], dx = (hh[q + 1] - hh[q - 1]) / (2 * CC), dz = (hh[q + m] - hh[q - m]) / (2 * CC), l = hypot(dx, 1, dz); h[j * n + i] = y; nor.push([-dx / l, 1 / l, -dz / l]);
      const wx = X + i * CC, wz = Z + j * CC, z = noise(wx * .07, wz * .07, 5), up = 1 / l; mw.push([clamp((.86 - up) * 6 + .3 + (z - .5) * .5, 0, 1), clamp((y - 33 - z * 9) * .12, 0, 1) * smooth(.62, .74, up)]);
      const a = smooth(.55, .68, noise(wx / 330, wz / 330, 88)), t = .82 + noise(wx * .11, wz * .11, 6) * .3, gl = glowAt(wx, wz), G = [.36 + z * .1, .52, .62]; tint.push([[.52 + a * .16 + pk * .05, .69 - a * .06, .38 + pk * .04].map((v, i) => mix(v, G[i], gl) * t), t]);
    }
    const vt = (i, j) => { const q = j * n + i; g.v([X + i * CC, h[q], Z + j * CC], nor[q], tint[q][0], 1, [i, j], L.grass, mw[q][0], mw[q][1]) };
    for (let j = 0; j < CN; j++)for (let i = 0; i < CN; i++) { if (site?.kind === 'bunker' && i === 7 && j > 11 && j < 14) continue; /* the way down */ vt(i, j); vt(i + 1, j + 1); vt(i + 1, j); vt(i, j); vt(i, j + 1); vt(i + 1, j + 1) }
    const nn = [0, 1, 0], H = (x, z, nrm) => { const gx = clamp((x - X) / CC, 0, CN), gz = clamp((z - Z) / CC, 0, CN), i = min(CN - 1, floor(gx)), j = min(CN - 1, floor(gz)), u = gx - i, v = gz - j, q = (a, b) => h[(j + b) * n + i + a], a = q(0, 0), d = q(1, 1); let sx, sz; if (u >= v) { const b = q(1, 0); sx = b - a; sz = d - b } else { const e = q(0, 1); sx = d - e; sz = e - a } if (nrm) { const l = hypot(sx / CC, 1, sz / CC); nrm[0] = -sx / CC / l; nrm[1] = 1 / l; nrm[2] = -sz / CC / l } return a + sx * u + sz * v };
    // the road: a ribbon laid just over the flattened ground
    const kl = lane(Z + 32), rz = x => roadZ(x, kl); let onRoad = false; const RW = 4.2;
    for (let i = 0; i < 16; i++) {
      const xa = X + i * 4, xb = xa + 4, za = rz(xa), zb = rz(xb); if ((za + zb) / 2 < Z || (za + zb) / 2 >= Z + CS) continue; onRoad = true;
      const e = (x, zc, s, y = .09) => { const dz = (rz(x + 1) - rz(x - 1)) / 2, l = hypot(1, dz), px = x - dz / l * s, pz = zc + s / l; return [px, hAt(px, pz) + y, pz] }, N = [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]];
      for (const [s0, s1] of [[-RW, 0], [0, RW]]) g.quad(e(xa, za, s1), e(xb, zb, s1), e(xb, zb, s0), e(xa, za, s0), 4, RW, 0x6a6870, L.road, 1, 1, .25, N);
      if (i % 2) dt.quad(e(xa, za, .1, .13), e(xb, zb, .1, .13), e(xb, zb, -.1, .13), e(xa, za, -.1, .13), 1, 1, 0xf0d060, 0, 1, 1, .25, N);
      for (const s of [-RW + .25, RW - .25]) dt.quad(e(xa, za, s + .07, .13), e(xb, zb, s + .07, .13), e(xb, zb, s - .07, .13), e(xa, za, s - .07, .13), 1, 1, 0xe0e0dc, 0, 1, 1, .25, N);
      if (!(i % 4)) for (const s of [-RW - .7, RW + .7]) { const p = e(xa, za, s, 0); g.prism(p[0], p[2], .07, .07, p[1] - .4, p[1] + .9, 6, 0xe8e8e8, 0, { cap: 0xd03030 }) }
    }
    // roadside stop: a store, sometimes with a jump ramp and bikes outside
    let stop = null; const clear = []; { const i = floor((X + 32) / STOP), sx = stopX(i), sz = roadZ(sx, kl); if (hash(i, kl, 21) < .8 && sx >= X && sx < X + CS) { clear.push([sx, sz, 40]); if (sz >= Z && sz < Z + CS) { const y = hAt(sx, sz) + .05, x0 = sx - 9, z0 = sz + 10, ty = pick(R, ['smokes', 'smokes', 'arms', 'threads']); box(x0 - 2, y - 2, z0 - 3, x0 + 20, y + .12, z0 + 16, 0x9b968e, L.concrete); shop(ty, (u, v) => [x0 + 18 - v, z0 + u], y + .12, 18, 14, y + 4.6, 0xd8c0a0); g.box(x0 - .4, y + 4.6, z0 - .4, x0 + 18.4, y + 5.1, z0 + 14.4, 0x8a4038, L.concrete, { topL: L.roof }); solid(x0 - .4, y + 4.6, z0 - .4, x0 + 18.4, y + 5.1, z0 + 14.4); car('bike', x0 + 2, y + .12, z0 - 1.6, PI / 2); car(R() < .5 ? 'bike' : 'car', x0 + 14.5, y + .12, z0 - 2, PI / 2); pad(x0 + 9, y + 5.1, z0 + 7, 27, 0xffc040); const rx = sx - 26; ramp(rx - 5, hAt(rx, sz - 1.8) - .3, sz - 3.6, rx + 5, hAt(rx, sz - 1.8) + 2.8, sz - .4, 0, 1, 0xe0a030, L.plank); stop = [x0, y + .12, z0]; if (gasStop(i, kl)) { let y = -99; for (let a = -15; a <= 15; a += 3) for (let b = 7.5; b <= 33.5; b += 3.25) y = max(y, hAt(sx + a, sz - b)); y += .06; const yb = min(y - .3, hAt(sx, sz - 5) - .04); box(sx - 15, y - 2.4, sz - 33.5, sx + 15, y, sz - 7.5, 0x9b968e, L.concrete, { bot: false }); g.wedge(sx - 13, yb, sz - 7.5, sx + 13, y, sz - 5, 1, -1, 0x8a8680, L.concrete); solid(sx - 13, yb, sz - 7.5, sx + 13, y, sz - 5, { ax: 1, dir: -1 }); gas((u, v) => [sx - 15 + v, sz - 7.5 - u], y, 30, 5, 12.5, 11, 0); car('car', sx + 5, y, sz - 7.5 - 8, PI / 2) } } } }
    const paved = (x, z) => { const i = floor(x / STOP), a = x - stopX(i), b = z - roadZ(x, kl); return hash(i, kl, 21) < .8 && (abs(a) < 11.5 && b > 6 && b < 27 || abs(a) < 15.5 && b < -4 && b > -34.5 && gasStop(i, kl)) }; // no grass through a floor
    const near0 = (x, z) => { const kk = lane(z), i = floor(x / STOP); return hypot(x, z) < 7 || abs(z - roadZ(x, kk)) < 9 || (abs(x - stopX(i)) < 26 && abs(z - roadZ(x, kk)) < 32) };
    const spot = (m = 3) => [X + m + R() * (CS - 2 * m), Z + m + R() * (CS - 2 * m)];
    const rock = (x, z, s) => { const y = H(x, z), a = s * (.9 + R() * .5), b = s * (.9 + R() * .5), t = s * (.55 + R() * .5), sn = y > 34; g.blob(x, y, z, a, t * 1.5, 0x9a928c, L.rock, R, { rz: b, top: t, j: .16, cap: sn ? 0xf0f4fa : mt ? 0xb0aaa0 : 0x7fa050, capL: sn ? L.snow : mt ? L.rock : L.grass }); solid(x - a * .72, y - 1.5, z - b * .72, x + a * .72, y + t, z + b * .72) };
    const kick = (x, z) => { H(x, z, nn); const ax = abs(nn[2]) > abs(nn[0]) ? 1 : 0, dir = (ax ? nn[2] : nn[0]) > 0 ? 1 : -1, y = H(x, z), w = 2.5, l = 4, yo = ax ? H(x, z - dir * l) : H(x - dir * l, z), yy = min(yo, y) - .3; ramp(x - (ax ? w : l), yy, z - (ax ? l : w), x + (ax ? w : l), max(yo, y) + 2.4, z + (ax ? l : w), ax, dir, 0xc89058, L.plank) };
    const tufts = (n, c) => { for (let i = 0; i < n; i++) { const [x, z] = spot(.5); if (abs(z - roadZ(x, kl)) < 5) continue; const y = H(x, z) - .08, a = R() * PI, s = .5 + R() * .6, t = .5 + R() * .7; if (paved(x, z)) continue; const up = [0, 1, 0], N = [up, up, up]; for (let o = 0; o < 5; o++) { const w = a * 7 + o * 2.4, bx = x + cos(w) * s * .34, bz = z + sin(w) * s * .34, l = s * .28, k = t * (.62 + .38 * abs(sin(a * 9 + o * 1.9))), dx = cos(a + o) * .062, dz = sin(a + o) * .062; dt.tri([bx - dx, y, bz - dz], [bx + dx, y, bz + dz], [bx + cos(w) * l, y + k, bz + sin(w) * l], [0, 0], [1, 0], [.5, 1], c[o & 1], L.tuft, .72, .72, 1.1, N) } } }, grass = autumn > .5 ? [0xc8a850, 0xd8bc68] : [0x86b45a, 0xa0c468];
    const glow = !mt && !site && glowAt(X + 32, Z + 32) > .5, kit = { X, Z, R, g, dt, k, H, spot, near0, tufts, grass, leaf, tree, rock, box, solid, ramp, lamp, ball, put };
    if (site) { k.site = { ...site, y: level }; wild[site.kind](kit, k.site, level) } else if (glow) wild.mushroomForest(kit); else if (mt) {
      for (let i = 0; i < 13; i++) { const [x, z] = spot(2); H(x, z, nn); if (nn[1] > .72 && !near0(x, z)) pine(x, H(x, z), z, 1 + R() * 1.1) }
      for (let i = 0; i < 5; i++) { const [x, z] = spot(4); if (!near0(x, z)) rock(x, z, 1 + R() * 2.4) }
      if (R() < .5) { const [x, z] = spot(14), nP = 3 + floor(R() * 4); let a = R() * T, px = x, pz = z; const y0 = H(x, z); for (let i = 0; i < nP; i++) { const s = 2.2 + R() * 2, ph = y0 + 3 + i * 3 + R() * 2, yb = H(px, pz) - 3; if (ph > yb + 4 && !near0(px, pz)) { const wb = Array.from({ length: 11 }, () => .9 + R() * .24); g.prism(px, pz, s * 1.35, s * 1.1, yb, ph, 11, 0xa09488, L.rock, { cap: y0 > 30 ? 0xf2f6fc : 0x8cb058, capL: y0 > 30 ? L.snow : L.grass, wob: j => wb[j] }); solid(px - s * .82, yb, pz - s * .82, px + s * .82, ph, pz + s * .82); if (i === nP - 1) { ball(px, ph + 5, pz); if (R() < .6) pad(px, ph, pz, 28, 0xffc040) } } a += (R() - .5) * 1.6; px += cos(a) * 8; pz += sin(a) * 8 } }
      for (let i = 0; i < 2; i++)if (R() < .6) { const [x, z] = spot(8); H(x, z, nn); if (nn[1] < .97 && nn[1] > .7 && !near0(x, z)) kick(x, z) }
      if (R() < .4) { const [x, z] = spot(); if (!near0(x, z)) pad(x, H(x, z) + .1, z, 30, 0xffc040) }
      if (R() < .12) { const [x, z] = spot(10); H(x, z, nn); if (nn[1] > .9) car('bike', x, H(x, z), z, R() * T) }
    } else {
      const big = [], nb = 2 + floor(R() * 2); for (let i = 0; i < nb; i++) {
        const x = X + 12 + (i & 1) * 30 + R() * 9, z = Z + 12 + (i >> 1) * 30 + (i === 1 && nb < 3 ? 14 : 0) + R() * 8; if (near0(x, z) || near0(x, z + 7) || near0(x, z - 7) || hypot(x, z) < 12) continue; const r = 1.5 + R() * 1.1, y = H(x, z), ht = 26 + R() * 14; big.push({ x, z, r });
        const wb = Array.from({ length: 10 }, () => .85 + R() * .35); g.prism(x, z, r * 2.1, r, y - 2, y + 4, 10, 0x7c5a44, L.bark, { cap: null, wob: j => wb[j] }); g.prism(x, z, r, r * .6, y + 4, y + ht, 10, 0x7c5a44, L.bark, { cap: null, lo: 1, wob: j => mix(1, wb[j], .4) }); solid(x - r * .8, y - 2, z - r * .8, x + r * .8, y + ht, z + r * .8);
        for (let j = 0; j < 6; j++) { const a = j / 5 * T + R(), d = j === 5 ? 0 : 3.6 + R() * 2; g.blob(x + cos(a) * d, y + ht + (j === 5 ? 2.5 : -3 + R() * 4), z + sin(a) * d, 4.4 + R() * 1.6, 2.8, pick(R, leaf), L.leaf, R) }
        let py = y + 4.5 + R(); for (let j = 0; j < 3; j++) { const s = r + 1.7 + R() * .8; g.prism(x, z, s * 1.18, s * 1.18, py, py + .35, 12, 0xa07848, L.plank); g.prism(x, z, r, s * 1.05, py - 1.6, py, 10, 0x7a5838, L.plank, { cap: null }); solid(x - s, py, z - s, x + s, py + .35, z + s); for (let q = 0; q < 6; q++) { const a = q / 6 * T; dt.prism(x + cos(a) * s * 1.1, z + sin(a) * s * 1.1, .07, .07, py + .35, py + 1.2, 5, 0x7a5838, 0) } if (R() < .5) g.blob(x + s * 1.02, py + 1.45, z, .2, .26, 0xffc060, L.glow, R, { j: 0 }), lamp(x + s * 1.02, py + 1.45, z, 0xffa850, 9, 1.9, 1.5); if (j === 2) { ball(x + s + 2, py + 3, z); if (R() < .5) pad(x + s - .9, py + .35, z - s + .9, 26, 0xff70a0) } py += 5 + R() * 2.5 }
        if (R() < .7) { const t = y + 4.5; ramp(x + r + 2, H(x + r + 6, z) - 1.2, z - 1, x + r + 10, t, z + 1, 0, -1, 0xa07848, L.plank) }
      }
      for (let i = 0; i < 10; i++) { const [x, z] = spot(3); if (!near0(x, z) && big.every(b => hypot(b.x - x, b.z - z) > 8)) tree(x, H(x, z), z, 1.1 + R() * 1.1, leaf) }
      for (let i = 0; i < 4; i++) { const [x, z] = spot(4); if (!near0(x, z)) rock(x, z, 1 + R() * 1.7) }
      for (let i = 0; i < 3; i++)if (R() < .6) { const [x, z] = spot(3), y = H(x, z); if (!near0(x, z)) { g.prism(x, z, .45, .33, y - .4, y + 1.1, 8, 0xf0e4cc, 0, { cap: null }); g.prism(x, z, 1.7, 1.2, y + 1, y + 1.45, 14, 0xe84848, 0, { cap: null }); g.prism(x, z, 1.2, .5, y + 1.45, y + 1.7, 14, 0xe84848, 0, { lo: 1, cap: 0xffa090, capL: L.glow }); lamp(x, y + 2, z, 0xff8070, 6, 1, 1.8); k.pads.push({ x, y: y + 1.7, z, r: 1.7, v: 22 + R() * 6, c: 0xff70a0 }) } }
      tufts(150, grass);
      if (R() < .4) { const [x, z] = spot(8); if (!near0(x, z)) kick(x, z) } if (R() < .1) { const [x, z] = spot(10); if (!near0(x, z)) car('bike', x, H(x, z), z, R() * T) }
    }
    if (stop) { const [x, y, z] = stop; cyc(x + 5.4, y, z - .5, PI / 2, 2); board(x + 13.4, y, z - .22, 0, 2, HC(4, 197)); } k.cars.forEach(style); const keep = site ? (x, z) => near0(x, z) || max(abs(x - X - 32), abs(z - Z - 32)) < 27 : near0; wildProps(keep); wildDecor(cx, cz, k, dt, solid, H, keep, clear, mt, autumn > .5, x => roadZ(x, kl));
    { // what grows wild and can be picked. Its own random numbers again
      const Q = rng(floor(hash(cx, cz, 351) * 4294967296)), sow = (n, kind) => { for (let i = 0; i < n; i++) { const x0 = X + 6 + Q() * 52, z0 = Z + 6 + Q() * 52, m = kind === 'weed' ? 3 : 2 + floor(Q() * 3); for (let j = 0; j < m; j++) { const x = x0 + (Q() - .5) * 3, z = z0 + (Q() - .5) * 3; if (!keep(x, z) && !k.box.some(b => x > b.x0 - .4 && x < b.x1 + .4 && z > b.z0 - .4 && z < b.z1 + .4 && b.y0 < H(x, z) + 1)) k.plants.push({ x, y: H(x, z) - .03, z, kind, s: .8 + Q() * .5 }) } } }; if (glow) sow(5, 'shroom'); else if (!mt && !site) { if (Q() < .1) sow(2, 'weed'); if (Q() < .06) sow(1, 'shroom') } }
    k.place = glow ? 'Mushroom forest' : mt ? 'Mountains' : autumn > .5 ? 'Autumn woods' : 'Forest'; if (onRoad) k.road = true;
  }
  k.place ??= 'City'; k.main = g.out(); k.detail = dt.out(); return k;
}
onmessage = e => { const m = e.data; if (m.seed !== undefined) { setSeed(m.seed); return } const k = chunk(m.cx, m.cz); k.world = m.world; const tr = []; for (const q of [k.main, k.detail]) if (q) for (const n in q) tr.push(q[n].buffer); if (k.h) tr.push(k.h.buffer); postMessage(k, tr) };
