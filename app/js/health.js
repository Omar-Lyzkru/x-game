// Health. Very hard landings and crashes take it away. Food gives it back for good. Painkillers put something on top that takes the hits first and wears off.
import { G, ui } from './state.js'; import { inv } from './inventory.js'; import { ITEMS } from './items.js'; import { snd } from './audio.js'; import { min, max, clamp } from './util.js';
export const HEALTH = { max: 100, low: 30, wake: 50, numb: 40, wear: 75, safeFall: 33, perFall: 3 }; // numb: what one painkiller puts on top, and wear: how many seconds that lasts. safeFall: landing speed in m/s that is still free
export const hp = { v: HEALTH.max, extra: 0, flash: 0, out: 0, told: false }; // extra: what painkillers put on top
const have = f => [inv.off, ...inv.s].reduce((n, s) => n + (s && f(ITEMS[s.id]) ? s.n : 0), 0); export const foodCount = () => have(I => I.type === 'meal' && I.heal >= 20), pillCount = () => have(I => I.type === 'pills');
export function hurt(n) {
  if (hp.out > 0 || n < 1) return; const k = min(hp.extra, n); hp.extra -= k; hp.v = max(0, hp.v - n + k); hp.flash = min(1, .35 + n / 60); snd.play('hit'); ui.hp(-Math.round(n));
  if (hp.v < 1) { hp.v = 0; hp.out = 2.4; ui.toast('You blacked out') } else if (!hp.told) { hp.told = true; ui.toast(foodCount() ? 'You are hurt. Eat something' : 'You are hurt. Food heals you. Gas stations and diners have some') }
}
export const fell = (speed, sliding) => { if (speed > HEALTH.safeFall) hurt((speed - HEALTH.safeFall) * HEALTH.perFall * (sliding ? .35 : 1)) };
export const heal = n => { const a = hp.v; if (hp.out > 0) return; hp.v = min(HEALTH.max, a + n); if (hp.v > a) ui.hp(Math.round(hp.v - a)) };
/* a painkiller. False while the last one still works */
export const numb = () => { if (hp.out > 0) return false; hp.extra = min(HEALTH.numb * 1.5, hp.extra + HEALTH.numb); hp.flash = 0; ui.toast('It stops hurting, for a while'); return true }, numbed = () => hp.extra > HEALTH.numb * .5;
/* returns the red tint for the screen. `wake` runs once the screen is dark */
export function update(dt, wake) { if (hp.extra > 0 && (hp.extra = max(0, hp.extra - HEALTH.numb / HEALTH.wear * dt)) === 0) ui.toast('The painkillers wear off'); hp.flash = max(0, hp.flash - dt * 1.8); if (hp.out > 0) { const was = hp.out; hp.out -= dt; if (was > 1 && hp.out <= 1) { wake(); hp.extra = 0; hp.v = HEALTH.wake; hp.flash = 0 } } return hp.flash * .8 + (hp.v + hp.extra < HEALTH.low ? .22 + .08 * Math.sin(G.time * 4) : 0) }
export const dark = () => hp.out > 0 ? clamp(min((2.4 - hp.out) * 1.6, hp.out * 1.4), 0, 1) : 0;
