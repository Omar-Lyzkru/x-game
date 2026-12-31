// Saved settings and progress, plus the live flags every module reads.
export const NAME = 'X'; // placeholder name: change it here, in package.json and in index.html
export const opt = { fov: 110, sens: 1, res: 360, view: 320, vol: .6, music: .7, chop: false, bob: true, shadow: true, fps: false, police: true, third: false, trip: true, rain: true, reticle: 'dot', folk: 2 };
export const G = { playing: false, loaded: false, invOpen: false, time: 0, cash: 100, seed: '', K: {}, mouseL: false, prompt: null };
const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch { return null } };
Object.assign(opt, read('x-options') || {}); if (!(opt.art >= 2)) { opt.art = 2; opt.res = 360 } // the picture is made of dots now, so older settings come down once
opt.steps ??= !read('x-save'); // the first steps (steps.js) are only for somebody new
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { } };
export const saveOpt = () => write('x-options', opt);
/* a damaged save must not keep the game from starting. What is broken in its main part is set right, and the damaged one is kept under another name */
export const keepBroken = s => write('x-save-broken', s);
export function loadGame() {
  const s = read('x-save'); if (!s) return null; const num = Number.isFinite, bad = []; if (typeof s !== 'object' || Array.isArray(s)) { keepBroken(s); return null }
  const set = (k, ok, v) => { if (!ok) { bad.push(k); s[k] = v } }, was = JSON.stringify(s); set('p', Array.isArray(s.p) && s.p.length === 3 && s.p.every(v => num(v) && Math.abs(v) < 1e7), undefined); /* then you begin at a starting place */ set('yaw', num(s.yaw), 0); set('clock', num(s.clock), .3); set('hp', s.hp === undefined || num(s.hp), 100); set('cash', s.cash === undefined || num(s.cash) && Math.abs(s.cash) < 1e12, 0); set('s', s.s === undefined || Array.isArray(s.s), undefined); set('seed', s.seed === undefined || ['string', 'number'].includes(typeof s.seed), '');
  if (bad.length) { keepBroken(JSON.parse(was)); console.warn('The save was damaged and has been set right:', bad.join(', ')) } return s }
export const saveGame = d => write('x-save', d);
export const ui = { toast() { }, hp() { }, cash() { }, trick() { } }; // messages on the HUD: ui.js fills these in
