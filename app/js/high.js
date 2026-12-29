// What a joint, mushrooms and acid do to you: colours drift, the ground breathes (world.js draws it), and you fall more slowly. It all fades in and out gently, with no flashing.
import { G, opt, ui } from './state.js'; import { post } from './world.js'; import { P } from './player.js'; import { damp, clamp, min, max, sin } from './util.js'; import { snd } from './audio.js';
export const HI = { weed: 90, shrooms: 45, acid: 80, most: 150 }; // seconds: from one whole joint, one mushroom, one tab, and the most there can be in you
export const high = { weed: 0, trip: 0, tw: 0, tt: 0 }; // weed and trip: how strong it is now, 0 to 1. tw and tt: seconds left
/* share: how much of the joint just burned */
export const toke = share => { if (high.tw <= 0) ui.toast('You feel lighter'); high.tw = min(HI.most, max(high.tw, 6) + share * HI.weed) };
export function trip(kind) { if (high.tt <= 0) ui.toast(kind === 'dart' ? 'The dart was dipped in something' : 'Give it a moment'); high.tt = min(HI.most, high.tt + (kind === 'dart' ? 12 : HI[kind])); snd.play('trip') }
export const sober = () => { high.weed = high.trip = high.tw = high.tt = 0; P.light = 1; post.uniforms.hi.value.set(0, 0) };
export function updateHigh(dt) {
  high.tw = max(0, high.tw - dt); high.tt = max(0, high.tt - dt); high.weed = damp(high.weed, clamp(high.tw / 18, 0, 1), .7, dt); high.trip = damp(high.trip, clamp(high.tt / 40, 0, 1), .35, dt); if (high.weed < .002 && !high.tw) high.weed = 0; if (high.trip < .002 && !high.tt) high.trip = 0;
  P.light = 1 - max(high.weed * .18, high.trip * .34); const k = opt.trip ? 1 : .15; post.uniforms.hi.value.set(high.weed * k, high.trip * k) }
