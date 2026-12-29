// Where the rare places are. Only numbers in here: the world worker builds from it, and the game asks it for the way to one.
// The map is cut into big squares. A square may hold one place of a kind, on the first tile in it that is fit for it, so a seed always has the same ones.
import { hash, noise, smooth, floor, abs, max, min, hypot, isCity, cityField, peakField, lane, roadZ, dryAt, avoid, CS } from './util.js';
export const SITE = { farm: { size: 11, odds: .85, salt: 301, rough: 9 }, camp: { size: 15, odds: .85, salt: 311, rough: 9 }, bunker: { size: 42, odds: .95, salt: 321, rough: 7 } }; // size: how many tiles wide a square is. rough: most metres of height difference
export const NAMES = { farm: 'Cartel farm', camp: 'Mask Clan camp', bunker: 'Bunker' };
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
/* the nearest place of a kind that `skip` does not turn down */
export function nearest(kind, x, z, skip = () => false, reach = 3) { const S = SITE[kind].size * CS, gx = floor(x / S), gz = floor(z / S); let b = null, bd = 1e9; for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) { const s = siteIn(kind, gx + i, gz + j); if (!s || siteAt(s.cx, s.cz) !== s || skip(s)) continue; const d = hypot(s.x - x, s.z - z); if (d < bd) { bd = d; b = s } } return b && { ...b, d: bd } }
/* somebody selling in an alley of this block */
/* a gas station: a whole block in town, or across the road from a roadside store */
export const gasAt = (cx, cz) => isCity(cx, cz) && hash(cx, cz, 351) < .075 && !dealerAt(cx, cz), gasStop = (i, k) => hash(i, k, 21) < .8 && hash(i, k, 352) < .5;
export const dealerAt = (cx, cz) => isCity(cx, cz) && hash(cx, cz, 341) < .16;
