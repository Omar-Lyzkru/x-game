// Small things to do: sit down on a bench or a sofa, and pet a cat or a dog.
import { chunks } from './world.js'; import { hypot, abs, rnd } from './util.js'; import { P } from './player.js'; import { G, ui } from './state.js'; import { snd } from './audio.js'; import { extra } from './places.js'; import { C } from './viewmodel.js'; import { part } from './fx.js'; import { packs, pet as pat } from './wildlife.js';
let last = null, purr = 0;
export function sit(s) { if (P.board || P.ride || P.swim) return; P.seat = { x: s.x, y: s.y, z: s.z, yaw: s.yaw, floor: P.p.y, lift: .02 }; P.p.set(s.x, s.y, s.z); P.v.set(0, 0, 0); P.yaw = s.yaw; P.pitch = 0; snd.play('sit') }
export function pet(c) { c.pet = 2.6; c.fright = 0; C.reach = 1.7; last = c; purr = 0; if (rnd() < .4) snd.play('meow', .8) }
function offers(see, offer) {
  if (P.seat || P.board || P.swim) return; for (const p of packs) if (p.k === 'dog' && p.scare <= 0) for (const b of p.l) { if (b.pet > 0 || abs(b.y - P.p.y) > 1.7) continue; const q = see(b.x, b.y + .45, b.z, 2.6); if (q < .2) offer(q, { t: 'Pet the dog', f: () => { pat(b); C.reach = 1.7 } }) }
  for (const k of chunks.values()) { if (abs(k.cx * 64 + 32 - P.p.x) > 40 || abs(k.cz * 64 + 32 - P.p.z) > 40) continue;
    for (const s of k.seats || []) { if (s.taken || abs(s.y - P.p.y) > .9) continue; const q = see(s.x, s.y + .1, s.z, 2.5); if (q < .22) offer(q, { t: 'Sit down', f: () => sit(s) }) }
    for (const c of k.cats || []) { if (c.pet > 0 || abs(c.y - P.p.y) > 1.7) continue; const q = see(c.x, c.y + .22, c.z, 2.3); if (q < .16) offer(q, { t: 'Pet the cat', f: () => pet(c) }) } } }
export const initTouch = () => extra.push(offers), clearTouch = () => { last = null };
export function updateTouch(dt) { if (last?.pet > 0 && (purr -= dt) < 0) { purr = .95; snd.play('purr', 1) } }
