// Saved settings and progress, plus the live flags every module reads.
export const NAME = 'X'; // placeholder name: change it here, in package.json and in index.html
export const opt = { fov: 110, sens: 1, res: 1080, view: 320, vol: .6, chop: false, bob: true, shadow: true, fps: false, skin: 1, police: true, third: false, trip: true, reticle: 'dot' };
export const G = { playing: false, loaded: false, invOpen: false, time: 0, cash: 100, seed: '', K: {}, mouseL: false, prompt: null };
const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch { return null } };
Object.assign(opt, read('x-options') || {}); if (!opt.art) { opt.art = 1; opt.res = 1080 } // the drawn look needs clean lines, so older settings go up once
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { } };
export const saveOpt = () => write('x-options', opt);
export const loadGame = () => read('x-save');
export const saveGame = d => write('x-save', d);
export const ui = { toast() { }, hp() { }, cash() { }, trick() { } }; // messages on the HUD: ui.js fills these in
