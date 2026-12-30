// Gas stations: nitro at the pumps, and work on cars and bikes at the tools (studio.js). The last one you had work done on is yours, and they bring it when you ask.
import { V, onChunk, gatherBoxes } from './world.js'; import { hypot, abs, sin, cos } from './util.js'; import { G, ui } from './state.js'; import { P } from './player.js'; import { vehicles, spawnBike, two, isPlane } from './vehicles.js'; import { extra, money } from './places.js'; import { open, NAME } from './studio.js'; import { snd } from './audio.js'; import { part } from './fx.js';
export const ST = { nitro: 25, near: 9 }; export const stations = new Map(); let told = '';
onChunk(k => { if (k.gas) stations.set(k.gas.id, k.gas) }, k => { if (k.gas) stations.delete(k.gas.id) }); export const clearStations = () => { stations.clear(); told = ''; if (G.mine) G.mine = { ...record(), v: null } };
/* the car or bike that stands nearest to a spot */
export function carAt(p, r = ST.near) { let b = null, m = r; for (const v of vehicles.values()) { if (v.ai || v.auto || v.full || v.sale || v.burnt || isPlane(v) || abs(v.y - p.y) > 2.5) continue; const d = hypot(v.x - p.x, v.z - p.z); if (d < m) { m = d; b = v } } return b }
const tmp = [], at = V(); export const room = (x, y, z) => { gatherBoxes(tmp, at.set(x, y, z), 3); return !tmp.some(b => b.x1 > x - 2.4 && b.x0 < x + 2.4 && b.z1 > z - 2.4 && b.z0 < z + 2.4 && b.y0 < y + 1.6 && b.y1 > y + .3) };
export const mineHere = () => { const v = G.mine?.v; return v && vehicles.get(v.id) === v ? v : null };
/* puts your car on the ground at x,y,z */
export function bring(x, y, z, yaw) { const m = G.mine, old = mineHere(); if (old) { old.x = x; old.y = y; old.z = z; old.yaw = yaw; old.vx = old.vy = old.vz = 0; old.rest = false; return old } const v = spawnBike(x, y, z, yaw, m.col, m.type); v.fit = { ...m.fit }; if (m.nos) v.nos = m.nos; m.v = v; return v }
export const deliver = g => { for (const [a, b] of [[0, -9], [0, 9], [-6, 0], [6, 0], [-9, -9], [9, 9], [-9, 9], [9, -9], [-14, 0], [0, 14]]) if (room(g.x + a, g.y, g.z + b)) { bring(g.x + a, g.y + .1, g.z + b, 0); return true } return false };
const offers = (see, offer) => { for (const g of stations.values()) {
  if (hypot(g.x - P.p.x, g.z - P.p.z) > 40) continue;
  for (const p of g.pumps) { const k = see(p.x, p.y + 1.2, p.z, 3.2); if (k > .3) continue; const v = carAt(p); offer(k, !v ? { t: 'Park at the pump to fill up', f: () => { snd.play('no'); ui.toast('There is nothing here to fill up') } } : v.type === 'cycle' ? { t: 'Pump up the tyres', f: () => { snd.play('can'); ui.toast('Nice and hard') } } : v.nos > 95 ? { t: 'The tank is full of nitro', f: () => snd.play('no') } : { t: `Fill up with nitro, $${ST.nitro}`, f: () => fill(v) }) }
  const t = g.tools, k = see(t.x, t.y + .9, t.z, 3.4); if (k > .3) continue; const v = carAt(t, 11) || carAt(g, 14), m = G.mine, own = mineHere(); // the tools
  offer(k, v ? { t: `Work on the ${NAME[v.type]}`, f: () => open('ride', { v }) } : m && !(own && hypot(own.x - g.x, own.z - g.z) < 30) ? { t: `Have your ${NAME[m.type]} brought here`, f: () => { if (deliver(g)) { snd.play('horn'); ui.toast(`Your ${NAME[m.type]} is here`) } else ui.toast('There is no room for it') } } : { t: 'Bring a car or a bike to work on', f: () => snd.play('no') }) } };
export function fill(v) { if (G.cash < ST.nitro) { snd.play('no'); ui.toast(`You need $${ST.nitro - G.cash} more`); return false } money(-ST.nitro); v.nos = 100; snd.play('gulp'); snd.play('cash'); ui.toast('Filled up. Hold Shift for nitro'); return true }
export const initStations = () => extra.push(offers);
export function updateStations() {
  const v = P.ride; if (v?.boosting) { const s = two(v) ? [0] : [-.5, .5], fx = -sin(v.yaw), fz = -cos(v.yaw), l = two(v) ? 1 : 2.2; for (const o of s) for (let i = 0; i < 2; i++) part(v.x - fx * l + cos(v.yaw) * o, v.y + .42, v.z - fz * l - sin(v.yaw) * o, v.vx - fx * 7, .3, v.vz - fz * 7, i ? 0x58c8ff : 0xf0f8ff, .26, .16, { add: 1, grow: -.8 }) }
  if (v) for (const g of stations.values()) if (g.id !== told && hypot(g.x - v.x, g.z - v.z) < 14) { told = g.id; ui.toast('Gas station. Get out (G) to fill up or change your ride') } }
/* what a save holds of your car */
export function record() { const m = G.mine; if (!m) return null; const v = mineHere(); return { type: m.type, col: v ? v.col : m.col, fit: v?.fit || m.fit, nos: Math.round((v ? v.nos : m.nos) || 0), p: v ? [v.x, v.y, v.z] : null, yaw: v?.yaw || 0 } }
export function restore(m, here) { G.mine = null; if (!m || !NAME[m.type]) return; G.mine = { type: m.type, col: m.col | 0, fit: m.fit || {}, nos: +m.nos || 0, v: null }; if (here && m.p?.every(Number.isFinite)) bring(m.p[0], m.p[1] + .1, m.p[2], +m.yaw || 0) }
