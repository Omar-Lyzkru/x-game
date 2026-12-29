// Health. Very hard landings and crashes take it away, and only cigarettes give it back.
import { G, ui } from './state.js'; import { inv } from './inventory.js'; import { snd } from './audio.js'; import { min, max, clamp } from './util.js';
export const HEALTH = { max: 100, low: 30, wake: 50, cig: 50, safeFall: 33, perFall: 3 }; // cig: what one whole cigarette heals. safeFall: landing speed in m/s that is still free
export const hp = { v: HEALTH.max, flash: 0, out: 0, puff: 0, told: false };
export const cigCount = () => [inv.off, ...inv.s].reduce((n, s) => n + ((s?.id.startsWith('cigs') || s?.id === 'joint') ? s.n : 0), 0);
export function hurt(n) {
  if (hp.out > 0 || n < 1) return; hp.v = max(0, hp.v - n); hp.flash = min(1, .35 + n / 60); snd.play('hit'); ui.hp(-Math.round(n));
  if (hp.v < 1) { hp.v = 0; hp.out = 2.4; ui.toast('You blacked out') } else if (!hp.told) { hp.told = true; ui.toast(cigCount() ? 'You are hurt. Smoke to heal (Q)' : 'You are hurt. Cigarettes heal you') }
}
export const fell = (speed, sliding) => { if (speed > HEALTH.safeFall) hurt((speed - HEALTH.safeFall) * HEALTH.perFall * (sliding ? .35 : 1)) };
/* called while you inhale, with the share of the cigarette that just burned */
export const smoke = share => { const a = hp.v; if (hp.out > 0) return; hp.v = min(HEALTH.max, a + share * HEALTH.cig); hp.puff += hp.v - a };
export const heal = n => { const a = hp.v; if (hp.out > 0) return; hp.v = min(HEALTH.max, a + n); ui.hp(Math.round(hp.v - a)) };
export const exhale = () => { const n = Math.round(hp.puff); hp.puff = 0; if (n > 0) ui.hp(n) };
/* returns the red tint for the screen. `wake` runs once the screen is dark */
export function update(dt, wake) { hp.flash = max(0, hp.flash - dt * 1.8); if (hp.out > 0) { const was = hp.out; hp.out -= dt; if (was > 1 && hp.out <= 1) { wake(); hp.v = HEALTH.wake; hp.flash = 0 } } return hp.flash * .8 + (hp.v < HEALTH.low ? .22 + .08 * Math.sin(G.time * 4) : 0) }
export const dark = () => hp.out > 0 ? clamp(min((2.4 - hp.out) * 1.6, hp.out * 1.4), 0, 1) : 0;
