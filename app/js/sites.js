// Where the rare places are. Only numbers in here: the world worker builds from it, and the game asks it for the way to one.
// The map is cut into big squares. A square may hold one place of a kind, on the first tile in it that is fit for it, so a seed always has the same ones.
import { rng, hash, noise, smooth, floor, abs, max, min, hypot, isCity, cityField, peakField, lane, roadZ, dryAt, hAt, wet, avoid, CS } from './util.js'; import { flatIn, areaOf } from './areas.js';
export const SITE = { farm: { size: 11, odds: .85, salt: 301, rough: 9 }, camp: { size: 15, odds: .85, salt: 311, rough: 9 }, bunker: { size: 42, odds: .95, salt: 321, rough: 7 } }; // size: how many tiles wide a square is. rough: most metres of height difference
export const NAMES = { farm: 'Cartel farm', camp: 'Mask Clan camp', bunker: 'Bunker', air: 'Airfield', west: 'Old town', base: 'Army base' };
/* how much a spot belongs to the mushroom forest, 0 to 1 */
export const glowAt = (x, z) => smooth(.62, .69, noise(x / 290, z / 290, 131)) * (1 - smooth(.38, .46, peakField(x, z))) * (1 - smooth(.34, .4, cityField(x, z)));
/* woods, no road or roadside shop near, and not too steep */
function fit(cx, cz, rough) {
  const X = cx * CS, Z = cz * CS; if (hypot(X + 32, Z + 32) < 150 || max(cityField(X, Z), cityField(X + CS, Z), cityField(X, Z + CS), cityField(X + CS, Z + CS)) > .37) return false;
  for (const x of [X, X + 32, X + CS]) { if (peakField(x, Z + 32) > .4) return false; const k = lane(Z + 32); if (abs(roadZ(x, k) - Z - 32) < 32 + 34) return false } let a = 1e9, b = -1e9; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const h = dryAt(X + i * 16, Z + j * 16); a = min(a, h); b = max(b, h) } return b - a < rough }
const memo = new Map(), TRY = 26; let sig = -1;
export function siteIn(kind, gx, gz) {
  const now = hash(7, 7, 7); if (now !== sig) { sig = now; memo.clear() } const id = kind + gx + ',' + gz; let r = memo.get(id); if (r !== undefined) return r; const S = SITE[kind]; r = null;
  if (hash(gx, gz, S.salt) < S.odds) for (let i = 0, spare = null; i < TRY; i++) { const cx = gx * S.size + floor(hash(gx * 31 + i, gz, S.salt + 1) * S.size), cz = gz * S.size + floor(hash(gx, gz * 31 + i, S.salt + 2) * S.size); if (!fit(cx, cz, S.rough)) { if (i === TRY - 1 && spare) r = spare; continue } const q = { kind, cx, cz, id: kind[0] + cx + '_' + cz, x: cx * CS + 32, z: cz * CS + 32 }; if (kind !== 'camp' || glowAt(q.x, q.z) > .5) { r = q; break } spare ||= q; if (i === TRY - 1) r = spare } // the clan lives among the mushrooms if it can
  memo.set(id, r); return r }
/* rivers bend round them */
avoid.near = (x, z) => { const l = []; for (const k in SITE) { const S = SITE[k].size * CS; for (let j = floor((z - 140) / S); j <= floor((z + 140) / S); j++) for (let i = floor((x - 140) / S); i <= floor((x + 140) / S); i++) { const s = siteIn(k, i, j); if (s) l.push(s) } } return l };
export function siteAt(cx, cz) { for (const k of ['bunker', 'camp', 'farm']) { const s = siteIn(k, floor(cx / SITE[k].size), floor(cz / SITE[k].size)); if (s && s.cx === cx && s.cz === cz) return s } return null }
/* the bank on a block, if it has one: worked out the way gen.js deals out its stores, so nobody has to go there first. x, z: in front of its door */
export function bankAt(cx, cz) { if (!isCity(cx, cz) || gasAt(cx, cz) || carsAt(cx, cz)) return null; const base = ((cx + cz * 2) % 4 + 4) % 4; if (!(base & 1)) return null; const R = rng(floor(hash(cx, cz, 99) * 4294967296)); if (R() < .13) return null; const s0 = floor(R() * 4), s1 = R() < .6 ? (s0 + 1 + floor(R() * 3)) % 4 : -1, q = base === 3 ? s0 : s1; if (q < 0) return null; const x0 = cx * CS + 8 + (q & 1) * 26, z0 = cz * CS + 8 + (q >> 1) * 26; return { id: 'bank' + cx + '_' + cz, cx, cz, style: areaOf(cx, cz), x: q & 1 ? x0 + 23 : x0 - 1, z: z0 + 11, out: q & 1 ? 1 : -1 } }
/* the nearest banks of a style (none: any), the closest first */
export function banks(style, x, z, n = 3, reach = 46) { const i = floor(x / CS), j = floor(z / CS), l = []; for (let r = 0; r <= reach && !(l.length >= n && l[n - 1].d < (r - 1) * CS); r++) { for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b += abs(a) === r ? 1 : max(1, 2 * r)) { const s = bankAt(i + a, j + b); if (s && (!style || s.style === style)) l.push({ ...s, d: hypot(s.x - x, s.z - z) }) } l.sort((a, b) => a.d - b.d) } return l.slice(0, n) }
/* the nearest place of a kind that `skip` does not turn down */
export function nearest(kind, x, z, skip = () => false, reach = 3) { const S = SITE[kind].size * CS, gx = floor(x / S), gz = floor(z / S); let b = null, bd = 1e9; for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) { const s = siteIn(kind, gx + i, gz + j); if (!s || siteAt(s.cx, s.cz) !== s || skip(s)) continue; const d = hypot(s.x - x, s.z - z); if (d < bd) { bd = d; b = s } } return b && { ...b, d: bd } }
/* somebody selling in an alley of this block */
/* a gas station: a whole block in town, or across the road from a roadside store */
export const gasAt = (cx, cz) => isCity(cx, cz) && hash(cx, cz, 351) < .075 && !dealerAt(cx, cz), gasStop = (i, k) => hash(i, k, 21) < .8 && hash(i, k, 352) < .5;
export const dealerAt = (cx, cz) => isCity(cx, cz) && hash(cx, cz, 341) < .16;

/* ---------- places that cover several squares: an airfield, a town from the old days, an army base ---------- */
/* w, l: how many squares wide and long. rough: most metres of height difference. They never touch a road, a river, a town or another hidden place, so nothing that stands there now moves */
export const BIG = { air: { size: 18, odds: .97, salt: 361, w: 1, l: 3, rough: 11 }, west: { size: 15, odds: .95, salt: 371, w: 1, l: 2, rough: 9 }, base: { size: 30, odds: .97, salt: 381, w: 2, l: 3, rough: 13 } }, EDGE = 9; // EDGE: how wide the strip is in which the ground goes from level to what it was
function fitBig(kind, cx, cz) {
  const S = BIG[kind], x0 = cx * CS, z0 = cz * CS, x1 = x0 + S.w * CS, z1 = z0 + S.l * CS; if (x0 < 190 && x1 > -190 && z0 < 190 && z1 > -190) return null; for (let x = x0; x <= x1; x += 32) { if (abs(roadZ(x, lane(z0)) - z0) < 40 || abs(roadZ(x, lane(z1)) - z1) < 40 || lane(z0 - 40) !== lane(z1 + 40) && [lane(z0), lane(z1)].some(k => roadZ(x, k) > z0 - 40 && roadZ(x, k) < z1 + 40)) return null; const k = lane((z0 + z1) / 2), r = roadZ(x, k); if (r > z0 - 40 && r < z1 + 40) return null }
  let a = 1e9, b = -1e9, t = 0, n = 0; for (let x = x0; x <= x1; x += 16) for (let z = z0; z <= z1; z += 16) { if (cityField(x, z) > .597 || peakField(x, z) > .43 || glowAt(x, z) > .3) return null; const h = dryAt(x, z); a = min(a, h); b = max(b, h); if (b - a > S.rough) return null; t += h; n++ }
  for (let x = x0 - 8; x <= x1 + 8; x += 8) for (let z = z0 - 8; z <= z1 + 8; z += 8) if (wet(x, z, 14)) return null; for (let i = 0; i < S.w; i++) for (let j = 0; j < S.l; j++) if (siteAt(cx + i, cz + j)) return null; for (const k in BIG) { if (k === kind) break; for (let i = -1; i <= S.w; i++) for (let j = -1; j <= S.l; j++) if (bigOf(k, cx + i, cz + j)) return null }
  return { kind, id: kind + cx + '_' + cz, cx, cz, w: S.w, l: S.l, x0, z0, x1, z1, x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: t / n } }
const big = new Map(); let bigSig = -1;
export function bigIn(kind, gx, gz) {
  const now = hash(7, 7, 7); if (now !== bigSig) { bigSig = now; big.clear(); cars.clear() } const id = kind + gx + ',' + gz; let r = big.get(id); if (r !== undefined) return r; const S = BIG[kind]; r = null; big.set(id, null);
  if (hash(gx, gz, S.salt) < S.odds) { let bd = 1e9; for (let i = 0, good = 0; i < 90 && good < 3; i++) { const q = fitBig(kind, gx * S.size + floor(hash(gx * 91 + i, gz, S.salt + 1) * (S.size - S.w)), gz * S.size + floor(hash(gx, gz * 91 + i, S.salt + 2) * (S.size - S.l))); if (!q) continue; good++; const R = roadZ(q.x, lane(q.z)), d = min(abs(R - q.z0), abs(R - q.z1), abs(roadZ(q.x, lane(q.z0 - 200)) - q.z0), abs(roadZ(q.x, lane(q.z1 + 200)) - q.z1)); if (d < bd) { bd = d; r = q } } } // of the first few that fit, the one nearest to a road
  if (r) { const up = roadZ(r.x, lane(r.z0 - 60)), dn = roadZ(r.x, lane(r.z1 + 60)); const a = r.z0 - up, b = dn - r.z1; r.flip = !(a > 0 && (b < 0 || a < b)) } /* flip: the road is at the far end */ big.set(id, r); return r }
const bigOf = (kind, cx, cz) => { const S = BIG[kind], r = bigIn(kind, floor(cx / S.size), floor(cz / S.size)); return r && cx >= r.cx && cx < r.cx + r.w && cz >= r.cz && cz < r.cz + r.l ? r : null };
export function bigAt(cx, cz) { for (const k in BIG) { const r = bigOf(k, cx, cz); if (r) return r } return null }
/* how much of the ground at a spot is the level ground of the place, 0 to 1 */
export const levelled = (s, x, z) => smooth(.5, EDGE, min(x - s.x0, s.x1 - x, z - s.z0, s.z1 - z));
/* the way planes come in: a strip before and behind every runway where no tall tree stands */
export const RUNWAY = { air: 18, base: 23 }; export function flightWay(cx, cz) { const l = []; for (const d of [-4, -3, -2, -1, 1, 2, 3, 4]) { const s = bigAt(cx, cz + d); if (s && RUNWAY[s.kind]) l.push(s.x0 + RUNWAY[s.kind]) } return l.length ? x => l.some(a => abs(x - a) < 19) : () => false }
/* all of a kind round here, the closest first */
export function allBig(kind, x, z, reach = 2) { const S = BIG[kind].size * CS, gx = floor(x / S), gz = floor(z / S), l = []; for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) { const s = bigIn(kind, gx + i, gz + j); if (s) l.push({ ...s, d: hypot(s.x - x, s.z - z) }) } return l.sort((a, b) => a.d - b.d) }
export function nearestBig(kind, x, z, reach = 2) { const S = BIG[kind].size * CS, gx = floor(x / S), gz = floor(z / S); let b = null, bd = 1e9; for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) { const s = bigIn(kind, gx + i, gz + j); if (!s) continue; const d = hypot(s.x - x, s.z - z); if (d < bd) { bd = d; b = s } } return b && { ...b, d: bd } }

/* ---------- a car dealer: a whole block, one to every part of town that has room for it. Never where somebody can live ---------- */
const cars = new Map(), LOT = 7, okLot = (cx, cz) => isCity(cx, cz) && !gasAt(cx, cz) && !dealerAt(cx, cz) && hypot(cx, cz) > 1.5 && ![0, 1, 2, 3].some(q => flatIn(cx, cz, q));
export function carsIn(gx, gz) { bigIn('air', 0, 0); const id = gx + ',' + gz; let r = cars.get(id); if (r !== undefined) return r; let b = 2; r = null; for (let i = 0; i < LOT; i++) for (let j = 0; j < LOT; j++) { const cx = gx * LOT + i, cz = gz * LOT + j, h = hash(cx, cz, 391); if (h < b && okLot(cx, cz)) { b = h; r = { cx, cz, x: cx * CS + 32, z: cz * CS + 32 } } } cars.set(id, r); return r }
export const carsAt = (cx, cz) => { const r = carsIn(floor(cx / LOT), floor(cz / LOT)); return !!r && r.cx === cx && r.cz === cz };
export function nearestCars(x, z, reach = 4) { const S = LOT * CS, gx = floor(x / S), gz = floor(z / S); let b = null, bd = 1e9; for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) { const s = carsIn(gx + i, gz + j); if (!s) continue; const d = hypot(s.x - x, s.z - z); if (d < bd) { bd = d; b = s } } return b && { ...b, d: bd } }
