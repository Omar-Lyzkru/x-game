// A house of your own: any of the plank houses by the country roads can be bought. The trunk keeps your things, the boards behind the door show the guns in it, you sleep in the bed, and cars you leave outside are there the next time.
import { THREE, scene, onChunk, terrain, chunks, key } from './world.js'; import { PI, sin, cos, abs, min, floor, hypot, CS } from './util.js'; import { G, ui } from './state.js'; import { lit } from './lamps.js'; import { P } from './player.js'; import { ITEMS } from './items.js'; import { inv, changed } from './inventory.js'; import { extra, money } from './places.js'; import { vehicles, moved, spawnBike } from './vehicles.js'; import { mineHere } from './stations.js'; import { C, rest, night } from './camp.js'; import { lotAt } from './homes.js'; import { base, build as fitted } from './parts.js'; import { E } from './empire.js'; import { snd } from './audio.js';
export const HO = { price: 3500, move: 600, slots: 30, cars: 5, reach: 26 }, H = { own: null, cars: [], wait: false, deed: false }; // price: what a house costs, and what it costs to move to another. reach: how far from the door a car still counts as parked there
export const seen = new Map(); let look = () => { }, t = 0, rode = null, told = 0; const no = s => { snd.play('no'); ui.toast(s); return false }; export const setTrunk = f => look = f; // main.js opens the inventory with the trunk beside it
const dist = q => hypot(q.x - P.p.x, q.z - P.p.z), mine = q => !!H.own && H.own.id === q.id, idOf = h => 'h' + Math.round(h.x) + '_' + Math.round(h.z);
onChunk(k => { for (const h of k.homes) if (h.kind === 'house') { const q = { ...h, id: idOf(h), k }; seen.set(q.id, q); if (mine(q)) { H.own = own(q); arrive() } } }, k => { for (const h of k.homes) if (h.kind === 'house') { const q = seen.get(idOf(h)); if (q) { strike(q); seen.delete(q.id) } } });
const own = q => ({ id: q.id, x: q.x, y: q.y, z: q.z, side: q.side }), trunk = () => { if (inv.box?.length !== HO.slots) inv.box = Array.from({ length: HO.slots }, (_, i) => inv.box?.[i] || null); return inv.box };
export const wake = () => { if (H.own) { P.spawn.set(H.own.x, H.own.y + .3, H.own.z); C.home = true } }; /* at the foot of the steps: the ground is there even before the house is */

/* ---------- buying ---------- */
export const cost = () => H.deed ? 0 : H.own ? HO.move : HO.price;
export function buy(q) { const c = cost(); if (mine(q)) return false; if (G.cash < c) return no(`You need $${c - G.cash} more`); if (c) money(-c); const first = !H.own && !H.deed; H.own = own(q); H.deed = false; H.cars = []; H.wait = false; trunk(); wake(); for (const s of seen.values()) strike(s); if (E.mark?.name === SALE) E.mark = null; snd.play('cash'); snd.play('clear'); ui.toast(first ? 'It is yours. The trunk keeps your things' : 'You live here now. Your things are in the trunk'); changed(); return true }
const offers = (see, offer) => { for (const q of seen.values()) {
  if (dist(q) > 16) continue; const at = (p, y, r) => see(p[0], y, p[1], r), y = q.in[1], b = at(q.bed, y + .4, 3.1), c = at(q.chest, y + .4, 3), g = at(q.sign, terrain(...q.sign) + 1.1, 3.4), k = min(b, c, g);
  if (!mine(q)) { if (k < .26) { const n = cost(), t = H.deed ? 'Hold to move in. You still have a deed' : H.own ? `Hold to move here, $${n}` : `Hold to buy this house, $${n}`; offer(k, { t, hold: 1.1, f: () => buy(q), tick() { } }) } continue }
  if (c < .26) offer(c, { t: 'Open the trunk', f: () => { trunk(); snd.play('door'); look() } }); if (b < .26) offer(b, { t: night() ? 'Hold to sleep until morning' : 'Hold to sleep until dark', hold: .9, f: () => { if (rest(true)) wake() }, tick() { } }); if (g < .2) offer(g, { t: H.cars.length ? `Your house. ${H.cars.length} parked outside` : 'Your house. Cars you leave here stay', f: () => snd.play('ui') }) } };

/* ---------- the sign at the gate, and your guns on the wall ---------- */
const wood = lit(new THREE.MeshLambertMaterial({ color: 0x6e5a44 })), boxG = new THREE.BoxGeometry(1, 1, 1), boards = {};
function board(a, b) { // painted by hand on a few small dots, like everything written here
  const id = a + b; if (boards[id]) return boards[id]; const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 72; c.height = 44; x.fillStyle = '#b9b09a'; x.fillRect(0, 0, 72, 44); for (let i = 0; i < 420; i++) { x.fillStyle = `rgba(${i % 3 ? '70,54,38' : '225,218,200'},${.05 + (i * 7 % 11) / 70})`; x.fillRect(i * 37 % 72, i * 53 % 44, 1 + i % 5, 1) } x.fillStyle = '#7a2a22'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '19px "Mochiy Pop One",sans-serif'; x.fillText(a, 36, b ? 15 : 23, 66); if (b) { x.fillStyle = '#33302c'; x.font = '15px "Mochiy Pop One",sans-serif'; x.fillText(b, 36, 33, 66) } for (let i = 0; i < 90; i++) { x.fillStyle = 'rgba(150,138,114,.7)'; x.fillRect(i * 29 % 72, i * 41 % 44, 1, 1) }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; return boards[id] = lit(new THREE.MeshLambertMaterial({ map: t })) }
const put = (g, m, x, y, z, w, h, d, r = 0) => { const e = new THREE.Mesh(boxG, m); e.position.set(x, y, z); e.scale.set(w, h, d); e.rotation.z = r; e.castShadow = e.receiveShadow = true; g.add(e); return e };
function build(q) { const g = q.g = new THREE.Group(), y = terrain(...q.sign), m = board(mine(q) ? 'HOME' : 'FOR SALE', mine(q) || !cost() ? '' : `$${cost()}`); g.position.set(q.sign[0], y, q.sign[1]); g.rotation.y = q.along + PI; /* its front looks back along the path, at whoever comes */ put(g, wood, -.32, .55, .03, .07, 1.5, .07, .02); put(g, wood, .32, .52, .03, .07, 1.45, .07, -.03); put(g, wood, 0, 1.06, -.02, .92, .56, .03, -.035); const f = new THREE.Mesh(new THREE.PlaneGeometry(.86, .5), m); f.position.set(0, 1.06, -.04); f.rotation.set(0, PI, .035); g.add(f); q.face = f; scene.add(g); hang(q) }
const sigOf = q => mine(q) && inv.box ? inv.box.filter(s => s && base(s.id)).slice(0, 3).map(s => s.id + JSON.stringify(G.mods?.[s.id] || 0)).join() : '';
function hang(q) { q.sig = sigOf(q); if (q.rk) { scene.remove(q.rk); q.rk.traverse(e => e.geometry?.dispose()); q.rk = null } if (!q.sig) return; const g = q.rk = new THREE.Group(); g.position.set(q.rack[0], q.in[1], q.rack[1]); g.rotation.y = q.along + PI; scene.add(g); inv.box.filter(s => s && base(s.id)).slice(0, 3).forEach((s, i) => { const o = fitted(s.id), h = new THREE.Group(); h.add(o); const b = new THREE.Box3().setFromObject(h), c = b.getCenter(new THREE.Vector3()); o.position.sub(c); h.scale.setScalar(min(1.6, .84 / (b.max.z - b.min.z))); h.position.set(0, 1.92 - i * .4, 0); h.traverse(e => { if (e.isMesh) e.castShadow = true }); g.add(h) }) }
function strike(q) { if (q.g) { scene.remove(q.g); q.face.geometry.dispose(); q.g = null } if (q.rk) { scene.remove(q.rk); q.rk.traverse(e => e.geometry?.dispose()); q.rk = null } }

/* ---------- cars outside ---------- */
const parked = () => { const o = H.own, m = mineHere(); return [...vehicles.values()].filter(v => v !== m && !v.ai && !v.auto && !v.full && moved.has(v.id) && hypot(v.x - o.x, v.z - o.z) < HO.reach).sort((a, b) => hypot(a.x - o.x, a.z - o.z) - hypot(b.x - o.x, b.z - o.z)).slice(0, HO.cars).map(v => ({ type: v.type, col: v.col, fit: v.fit || null, nos: Math.round(v.nos || 0), x: +v.x.toFixed(2), z: +v.z.toFixed(2), y: +v.y.toFixed(2), yaw: +v.yaw.toFixed(3) })) };
function arrive() { if (!H.wait) return; H.wait = false; for (const c of H.cars) { let taken = false; for (const v of vehicles.values()) if (abs(v.x - c.x) < 1.6 && abs(v.z - c.z) < 1.6) taken = true; if (taken) continue; const v = spawnBike(c.x, Math.max(c.y, terrain(c.x, c.z)) + .1, c.z, c.yaw, c.col, c.type); if (c.fit) v.fit = { ...c.fit }; v.nos = c.nos || 0 } }

/* ---------- finding one ---------- */
export const SALE = 'House for sale'; const bad = new Set();
/* the nearest house nobody lives in: one that stands there now, else one that should */
export function forSale(x = P.p.x, z = P.p.z) {
  let b = null, m = 1e9; for (const q of seen.values()) if (!mine(q) && hypot(q.x - x, q.z - z) < m) { m = hypot(q.x - x, q.z - z); b = { x: q.sign[0], z: q.sign[1] } } if (b) return b;
  const X = floor(x / CS), Z = floor(z / CS); for (let r = 1; r < 60; r++) { let c = null; m = 1e9; for (let i = -r; i <= r; i++) for (const j of abs(i) === r ? Array.from({ length: r * 2 + 1 }, (_, n) => n - r) : [-r, r]) { if (bad.has(key(X + i, Z + j)) || chunks.has(key(X + i, Z + j))) continue; const l = lotAt(X + i, Z + j), d = l && hypot(l.x - x, l.z - z); if (l && d < m) { m = d; c = l } } if (c) return c } return null }
/* what the arrow can point at: your house, or one to buy */
export const door = () => H.own ? { x: H.own.x, z: H.own.z, name: 'Home' } : (f => f && { ...f, name: SALE })(forSale());
function check() { const m = E.mark; if (m?.name !== SALE) return; const cx = floor(m.x / CS), cz = floor(m.z / CS); if (!chunks.has(key(cx, cz))) return; let b = null; for (const q of seen.values()) if (!mine(q) && hypot(q.x - m.x, q.z - m.z) < 60) b = q; if (b) { m.x = b.sign[0]; m.z = b.sign[1]; return } bad.add(key(cx, cz)); const f = forSale(); E.mark = f && { ...f, name: SALE } } // nothing was built there after all

export const initHouse = () => extra.push(offers);
export function updateHouse(dt) {
  const r = P.ride; if (rode && !r && H.own && hypot(rode.x - H.own.x, rode.z - H.own.z) < HO.reach && moved.has(rode.id) && told !== rode.id) { told = rode.id; ui.toast('Parked at home. It stays here') } rode = r;
  if ((t -= dt) > 0) return; t = .5; check(); for (const q of seen.values()) { const d = dist(q); if (!q.g && d < 75) build(q); else if (q.g && d > 95) strike(q); if (q.g && q.sig !== sigOf(q)) hang(q) } if (H.own && !H.wait) H.cars = parked() }

/* ---------- saving. In a new world your things come along, and a deed for another house ---------- */
export const recordHouse = () => ({ own: H.own, box: inv.box, cars: H.own && !H.wait ? parked() : H.cars, deed: H.deed, home: !!C.home });
export function clearHouse(save) { for (const q of seen.values()) strike(q); seen.clear(); bad.clear(); if (!save && H.own) H.deed = true; H.own = null; H.cars = []; H.wait = false; C.home = false; rode = null }
const num = (...a) => a.every(Number.isFinite);
export function restoreHouse(s) {
  if (!s) return; H.deed = !!s.deed; if (Array.isArray(s.box)) { inv.box = s.box.map(q => q && ITEMS[q.id] && q.n > 0 ? { id: q.id, n: q.n | 0 } : null); trunk() } const o = s.own; if (!o || !num(o.x, o.y, o.z)) return; H.own = { id: String(o.id), x: o.x, y: o.y, z: o.z, side: +o.side || 0 };
  H.cars = (s.cars || []).filter(c => c && num(c.x, c.y, c.z, c.yaw, c.col) && KINDS.has(c.type)).slice(0, HO.cars); H.wait = true; for (const q of seen.values()) if (mine(q)) arrive(); if (s.home) wake() }
const KINDS = new Set(['car', 'van', 'bike', 'cycle', 'hatch', 'wagon', 'pickup', 'taxi', 'coupe', 'suv', 'muscle', 'police', 'truck']);
/* nothing is left of it: for "Reset items and cash" */
export const loseHouse = () => { for (const q of seen.values()) strike(q); H.own = null; H.cars = []; H.deed = H.wait = C.home = false; inv.box = null };
