// The first hour: one line in the corner that says what to do next, until you have done it. It ends by itself, and Settings turns it off.
import { G, opt, saveOpt, ui } from './state.js'; import { J } from './jobs.js'; import { H } from './house.js'; import { HM } from './home.js'; import { CL } from './clients.js'; import { E } from './empire.js'; import { HS, HT } from './heist.js'; import { stars } from './police.js'; import { state } from './gangs.js';
/* each: is it done, and what to do. Nothing is stored: what you have done says how far you are */
export const STEPS = [
  [() => J.on || J.n > 0, () => 'Marta pays for small jobs. Press J for the way'],
  [() => H.all.length > 0, () => 'Find a home. House in your phone (P) lists them, and an empty one is free'],
  [() => Object.values(CL.l).some(c => c.trust > 0), () => 'Sell to a client. They text you, and bars have weed under the counter'],
  [() => E.earned >= HT.earned, () => `Make $${HT.earned} from jobs and deals. $${Math.round(E.earned)} so far`],
  [() => HS.plan || HS.n > 0 || HM.put.some(i => i.id === 'board'), () => 'Vesna sends a planning board. Put it up at home']];
export const next = () => STEPS.find(s => !s[0]());
function line() {
  if (!opt.steps || !G.playing || stars() || state.busy()) return null;
  const s = next(); if (s) return { s: { name: 'First steps' }, text: s[1](), bar: null };
  opt.steps = document.getElementById('steps').checked = false; saveOpt(); ui.toast('You know your way around now'); return null }
/* jobs and heists use the same corner, and they come first */
export function initSteps() { const other = J.also; J.also = () => other?.() || line() }
