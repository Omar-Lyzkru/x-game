// Builds shapes out of boxes, posts, lumps and flat pictures, each with its colour and texture layer. The world worker uses it for every tile, and the game for the furniture you place (home.js).
import { T, PI, sin, cos, min, max, floor, hypot, clamp, mix, rng, L } from './util.js';

const colC = new Map();
/* every colour of the world has been out in the weather: paler, dirtier, and green has turned to straw and olive. Only lamps, neon and print keep theirs (raw) */
const worn = c => { let [r, g, b] = c; const l = r * .3 + g * .59 + b * .11, k = max(r, g, b) - min(r, g, b), gr = clamp((g - max(r, b)) * 5, 0, 1); r += (g * 1.04 - r) * gr * .8; b -= b * gr * .22; g -= g * gr * .06; const s = mix(.8, .56, clamp(k * 1.3, 0, 1)), m = .9 - .1 * clamp((l - .7) * 3, 0, 1); return [(l + (r - l) * s) * m * 1.01, (l + (g - l) * s) * m * .985, (l + (b - l) * s) * m * .955] };
const lin = (h, raw) => { const id = raw ? h + 16777216 : h; let c = colC.get(id); if (!c) { c = [16, 8, 0].map(s => (h >> s & 255) / 255); if (!raw) c = worn(c); c = c.map(v => Math.pow(clamp(v, 0, 1), 1.1)); colC.set(id, c) } return c }, RAW = new Set([L.glow, L.sign, L.paper, L.graff, L.crown, L.straw, L.twig, L.fir, L.books]); // stored as sqrt(linear)
const ICO = (() => { // one icosphere, shared by leaves and boulders. few: a plain one with 20 sides for small things
  const g = (1 + Math.sqrt(5)) / 2, n = hypot(1, g); let v = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(p => p.map(q => q / n));
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const few = { v: v.slice(), f }, m = {}, mid = (a, b) => { const k = min(a, b) + '_' + max(a, b); if (m[k] === undefined) { const p = v[a].map((q, i) => q + v[b][i]), l = hypot(...p); m[k] = v.length; v.push(p.map(q => q / l)) } return m[k] };
  f = f.flatMap(([a, b, c]) => { const x = mid(a, b), y = mid(b, c), z = mid(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]] }); return { v, f, few };
})();
export class Geo {
  constructor(X, Z) { this.X = X; this.Z = Z; this.p = []; this.n = []; this.c = []; this.u = []; this.l = [] }
  v(p, n, q, k, u, lay, a = 0, b = 0) { this.p.push(p[0] - this.X, p[1], p[2] - this.Z); this.n.push(n[0] * 127, n[1] * 127, n[2] * 127, 0); const s = Math.sqrt(k); this.c.push(min(255, q[0] * s * 255), min(255, q[1] * s * 255), min(255, q[2] * s * 255), 255); this.u.push(u[0], u[1]); const r = this.room, x = p[0] + n[0] * .1, y = p[1] + n[1] * .1, z = p[2] + n[2] * .1; this.l.push(lay, a * 255, b * 255, r && x > r[0] && y > r[1] && z > r[2] && x < r[3] && y < r[4] && z < r[5] ? 255 : 0) } // room: the space inside a house. What faces it is lit by the lamps in there
  tri(a, b, c, ua, ub, uc, col, lay, k0 = 1, k1 = 1, k2 = 1, N) {
    if (!N) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, m = hypot(x, y, z) || 1, n = [x / m, y / m, z / m]; N = [n, n, n] }
    const q = lin(col, RAW.has(lay)); this.v(a, N[0], q, k0, ua, lay); this.v(b, N[1], q, k1, ub, lay); this.v(c, N[2], q, k2, uc, lay);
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
    if (lay === L.crown) { for (let i = 0; i < 42; i++) R(); this.clump(x, y, z, rx * 1.1, ry * 1.35, col, rng(floor(x * 97 + z * 389 + y * 31)), 7); return } /* takes as many random numbers as the round one did */ const I = o.few ? ICO.few : ICO, j = [], q = [], rz = o.rz ?? rx; for (const v of I.v) { const k = 1 - (o.j ?? .2) + R() * (o.j ?? .2) * 2; let py = v[1] * ry * k; if (o.top !== undefined) py = min(py, o.top); j.push([x + v[0] * rx * k, y + py, z + v[2] * rz * k]); const n = [v[0] / rx, v[1] / ry, v[2] / rz], m = hypot(...n); q.push(n.map(t => t / m)) }
    for (const [a, b, c] of I.f) { const s = i => .6 + .4 * (I.v[i][1] * .5 + .5), u = i => [I.v[i][0] * rx * .3 + I.v[i][1] * .2, I.v[i][2] * rz * .3 + I.v[i][1] * ry * .3], up = o.top !== undefined && j[a][1] > y + o.top - .01 && j[b][1] > y + o.top - .01 && j[c][1] > y + o.top - .01; this.tri(j[a], j[b], j[c], u(a), u(b), u(c), up && o.cap ? o.cap : col, up && o.capL !== undefined ? o.capL : lay, s(a), s(b), s(c), up ? null : [q[a], q[b], q[c]]) }
  }
  /* a flat picture of a plant standing up, or lying at any angle. at: the middle of its foot, a: which way it faces, lean: how far the top tips over. Lit as part of a round crown when N is given */
  card(x, y, z, w, h, a, col, lay, lo = .7, hi = 1.05, N, lean = 0, lean2 = lean) { const dx = cos(a) * w / 2, dz = sin(a) * w / 2, tx = -sin(a) * lean, tz = cos(a) * lean2; this.quadUV([x - dx, y, z - dz], [x + dx, y, z + dz], [x + dx + tx, y + h, z + dz + tz], [x - dx + tx, y + h, z - dz + tz], col, lay, lo, hi, N) }
  quadUV(a, b, c, d, col, lay, lo, hi, N = [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]) { const e = .004, f = .996; this.tri(a, b, c, [e, e], [f, e], [f, f], col, lay, lo, lo, hi, [N[0], N[1], N[2]]); this.tri(a, c, d, [e, e], [f, f], [e, f], col, lay, lo, hi, hi, [N[0], N[2], N[3]]) }
  /* foliage: ragged pictures of leaves, crossed, each turned another way. rnd: numbers 0 to 1 */
  clump(x, y, z, rx, ry, col, rnd, n = 5) { for (let i = 0; i < n; i++) { const a = i / n * PI + rnd() * .7, t = i % 5 === 4 ? 1.25 : (rnd() - .5) * .9, w = rx * (1.02 + rnd() * .28), h = ry * (1.05 + rnd() * .3), ox = (rnd() - .5) * rx * .5, oy = (rnd() - .5) * ry * .5, oz = (rnd() - .5) * rx * .5, U = [cos(a) * w, 0, sin(a) * w], V = [-sin(a) * sin(t) * h, cos(t) * h, cos(a) * sin(t) * h], p = (u, v) => [x + ox + U[0] * u + V[0] * v, y + oy + U[1] * u + V[1] * v, z + oz + U[2] * u + V[2] * v], q = [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)], nr = q.map(e => { const d = [(e[0] - x) / rx, (e[1] - y) / ry + .55, (e[2] - z) / rx], l = hypot(...d) || 1; return d.map(k => k / l) }); this.quadUV(...q, col, L.crown, .5, 1.05, nr) } }
  wedge(x0, y0, z0, x1, y1, z1, ax, dir, col, lay) {
    const h = (x, z) => { let t = ax ? (z - z0) / (z1 - z0) : (x - x0) / (x1 - x0); if (dir < 0) t = 1 - t; return mix(y0, y1, t) }, a = [x0, h(x0, z0), z0], b = [x1, h(x1, z0), z0], c = [x1, h(x1, z1), z1], d = [x0, h(x0, z1), z1], A = [x0, y0, z0], B = [x1, y0, z0], C = [x1, y0, z1], D = [x0, y0, z1], w = x1 - x0, q = z1 - z0, H = y1 - y0;
    this.quad(d, c, b, a, w, q, col, lay); this.quad(D, C, c, d, w, H, col, lay, .7); this.quad(B, A, a, b, w, H, col, lay, .7); this.quad(C, B, b, c, q, H, col, lay, .7); this.quad(A, D, d, a, q, H, col, lay, .7);
  }
  out() { return this.p.length ? { p: new Float32Array(this.p), n: new Int8Array(this.n), c: new Uint8Array(this.c), u: new Float32Array(this.u), l: new Uint8Array(this.l) } : null }
}
