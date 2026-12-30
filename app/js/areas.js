// Parts of the map: rich, plain and rough. A rich one is quiet, with police round the corner and neighbours who look out of the window. In a rough one nobody calls anybody.
// Also every kind of place you can live in, and where one stands. Numbers only, so the game and the world worker both use it.
import { abs, min, max, floor, hypot, hash, rng, noise, hAt, isCity, lane, roadZ, stopX, wet, CS, STOP } from './util.js'; import { siteAt, glowAt, gasAt } from './sites.js'; import { roomKind } from './rooms.js'; import { lotAt, readingRoom } from './homes.js';

/* price: what places cost there. thief: how often somebody breaks in. warn: how much time you get when it happens. saved: how often the police are there before you are.
   eta: how long the police take to come. shots: how many shots before somebody calls them. deal: how often a sale is seen. pay: what clients pay there */
export const AREAS = {
  rich: { name: 'Rich area', say: 'A rich area. Quiet streets, and the police are quick', price: 1.8, thief: .3, warn: 1.25, saved: .5, eta: .45, shots: 2, deal: 3, pay: 1.3, wash: 0x9fc0a8 },
  plain: { name: 'Plain area', say: 'An ordinary area', price: 1, thief: 1, warn: 1, saved: 0, eta: 1, shots: 6, deal: 1, pay: 1, wash: 0 },
  rough: { name: 'Rough area', say: 'A rough area. Cheap, and the police are slow here', price: .65, thief: 2, warn: .8, saved: 0, eta: 2, shots: 14, deal: .3, pay: .95, wash: 0xb06a50 }
};
/* one square of 64 m is all of one kind, and squares of a kind lie together */
export const areaOf = (cx, cz) => { const v = noise(cx / 5.5 + 91.3, cz / 5.5 + 17.7, 641) * .72 + noise(cx / 2.3, cz / 2.3, 642) * .28; return v > .585 ? 'rich' : v < .42 ? 'rough' : 'plain' };
export const areaAt = (x, z) => areaOf(floor(x / CS), floor(z / CS)), at = (x, z) => AREAS[areaAt(x, z)];

/* price: in a plain area. slots: what the trunk holds. cars: how many stay there, and reach: how far from the door that counts. pots: how many plants have room. thief: how easy it is to get in. room: how far from the door your own things may stand */
export const PLACES = {
  wreck: { name: 'Empty house', short: 'empty house', price: 0, slots: 18, cars: 3, reach: 24, pots: 8, thief: 1.7, room: 17, info: 'Nobody owns it. No lock will hold' },
  trailer: { name: 'Trailer', short: 'trailer', price: 900, slots: 12, cars: 2, reach: 20, pots: 4, thief: 1.2, room: 14, info: 'Small and cheap' },
  flat: { name: 'Apartment', short: 'apartment', price: 2800, slots: 24, cars: 1, reach: 16, pots: 6, thief: .8, room: 13, info: 'In town, close to everybody who buys' },
  house: { name: 'Plank house', short: 'house', price: 3500, slots: 30, cars: 5, reach: 26, pots: 12, thief: 1, room: 17, info: 'A yard, and room for cars' },
  hall: { name: 'Warehouse', short: 'warehouse', price: 7500, slots: 48, cars: 10, reach: 34, pots: 40, thief: 1.2, room: 24, info: 'Drive right in. Room for 40 pots' },
  villa: { name: 'Big house', short: 'big house', price: 9000, slots: 42, cars: 6, reach: 32, pots: 16, thief: .8, room: 22, info: 'Two floors, a fire and a garden' }
};
export const priceOf = (type, area) => Math.round(PLACES[type].price * AREAS[area].price / 50) * 50;

/* ---------- where they stand ---------- */
/* outside of town: squares without a plank house (homes.js) may have one of these. The size of each is how wide and how deep the level ground has to be */
export const SIZE = { trailer: [9.4, 3.2], wreck: [8.4, 6.4], hall: [16, 12], villa: [13, 9] };
const CHANCE = { rich: [['villa', .75]], plain: [['trailer', .28], ['hall', .56]], rough: [['trailer', .32], ['wreck', .64], ['hall', .86]] };
export function lotType(cx, cz) { if (hash(cx, cz, 401) <= .5) return null; const h = hash(cx, cz, 451); for (const [t, p] of CHANCE[areaOf(cx, cz)]) if (h < p) return t; return null }
/* tries level spots beside the road. test: says no to a rectangle, height: the ground. Gives the best one, or nothing */
export function findLot(cx, cz, type, rz, test, height, slope = 1.7) {
  const [w, d] = SIZE[type], X = cx * CS, Z = cz * CS, first = hash(cx, cz, 452) < .5 ? 1 : -1; for (const s of [first, -first]) { let best = null; for (let i = 0; i < 16; i++) {
    const x0 = X + 5 + hash(cx * 32 + i, cz, 453) * (CS - 10 - w), e = [0, w / 2, w].map(a => rz(x0 + a)), zf = (s > 0 ? max(...e) : min(...e)) + s * (14 + hash(cx, cz * 32 + i, 454) * 8), a = min(zf - s * 5.8, zf + s * (d + 2)), b = max(zf - s * 5.8, zf + s * (d + 2)); if (a < Z + 1 || b > Z + CS - 1 || test(x0 - 1.4, min(zf - s * 3.4, zf + s * (d + 1)), x0 + w + 1.4, max(zf - s * 3.4, zf + s * (d + 1)))) continue;
    let lo = 1e9, hi = -1e9; for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) { const y = height(x0 + w * a / 4, zf + s * d * b / 4); lo = min(lo, y); hi = max(hi, y) } if (hi - lo < slope && (!best || hi - lo < best.hi - best.lo)) best = { x0, zf, s, lo, hi } } if (best) return best } return null }
/* in town: a room on the ground floor of a house without a store, a bar or books */
export const flatIn = (cx, cz, q) => !readingRoom(cx, cz, q) && !roomKind(cx, cz, q) && hash(cx * 4 + q, cz, 455) < .13;

/* which houses of a block have a store in them, or nothing for a skate park. The worker (gen.js) draws the same numbers first of all */
const stores = (cx, cz) => { const R = rng(floor(hash(cx, cz, 99) * 4294967296)); if (R() < .13) return null; const a = floor(R() * 4); return [a, R() < .6 ? (a + 1 + floor(R() * 3)) % 4 : -1] };
/* every place that should stand on this square, worked out without building it. Now and then one is missing, because something else stands there */
export function placesOn(cx, cz) {
  const area = areaOf(cx, cz); if (isCity(cx, cz)) { const st = !gasAt(cx, cz) && [0, 1, 2, 3].some(q => flatIn(cx, cz, q)) && stores(cx, cz), l = []; if (st) for (let q = 0; q < 4; q++) if (!st.includes(q) && flatIn(cx, cz, q)) l.push({ type: 'flat', area, x: cx * CS + (q & 1 ? 57 : 7), z: cz * CS + 19 + (q >> 1) * 26 }); return l }
  const a = lotAt(cx, cz); if (a) return [{ ...a, type: 'house', area }]; const type = lotType(cx, cz); if (!type || siteAt(cx, cz) || glowAt(cx * CS + 32, cz * CS + 32) > .4) return []; const k = lane(cz * CS + 32), near = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].some(([x, z]) => hypot(x, z) < 7 || wet(x, z, 8)) || abs((x0 + x1) / 2 - stopX(floor((x0 + x1) / 2 / STOP))) < 50, l = findLot(cx, cz, type, x => roadZ(x, k), near, hAt, 1.6); return l ? [{ type, area, x: l.x0 + SIZE[type][0] / 2, z: l.zf }] : [] }
