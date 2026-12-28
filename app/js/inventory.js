// Minecraft-style storage: 9 hotbar slots, 27 more, a left-hand slot, and three worn slots.
import { ITEMS } from './items.js'; import { G } from './state.js';
export const inv = { s: Array(36).fill(null), off: null, wear: { top: { id: 'hoodie_navy', n: 1 }, gloves: null, wrist: null }, sel: 0, cursor: null, change: [] };
export const changed = () => { for (const f of inv.change) f() };
export const held = () => inv.s[inv.sel];
export const it = s => s && ITEMS[s.id];
export function give(id, n = 1) { const I = ITEMS[id]; for (const s of [inv.off, ...inv.s]) if (s?.id === id && s.n < I.max && n > 0) { const k = Math.min(n, I.max - s.n); s.n += k; n -= k } for (let i = 0; i < 36 && n > 0; i++)if (!inv.s[i]) { const k = Math.min(n, I.max); inv.s[i] = { id, n: k }; n -= k } changed(); return n }
export const take = (s, n = 1) => { s.n -= n; if (s.n <= 0) { if (inv.off === s) inv.off = null; const i = inv.s.indexOf(s); if (i >= 0) inv.s[i] = null; if (inv.cursor === s) inv.cursor = null } changed() };
export const starter = () => { inv.s.fill(null);['karambit', 'butterfly', 'revolver', 'smg', 'shotgun'].forEach((id, i) => inv.s[i] = { id, n: 1 }); inv.s[7] = { id: 'can', n: 3 }; inv.off = { id: 'cigs', n: 20 }; inv.wear = { top: { id: 'hoodie_navy', n: 1 }, gloves: null, wrist: null }; G.cash = 100 };
/* a slot is addressed as 's:12', 'off' or 'w:top' */
export const get = a => a === 'off' ? inv.off : a[0] === 'w' ? inv.wear[a.slice(2)] : inv.s[+a.slice(2)];
export const set = (a, v) => { if (a === 'off') inv.off = v; else if (a[0] === 'w') inv.wear[a.slice(2)] = v; else inv.s[+a.slice(2)] = v };
export const fits = (a, v) => { if (!v) return true; const I = ITEMS[v.id]; if (a === 'off') return I.type === 'cigs' || I.type === 'can'; if (a[0] === 'w') return I.wear === a.slice(2); return true };
const same = (a, b) => a && b && a.id === b.id && ITEMS[a.id].max > 1;
export function click(a, right) {
  const c = inv.cursor, s = get(a); if (!c && !s) return;
  if (!c) { if (right && s.n > 1) { const h = Math.ceil(s.n / 2); inv.cursor = { id: s.id, n: h }; s.n -= h } else { inv.cursor = s; set(a, null) } }
  else if (!fits(a, c)) return false;
  else if (!s) { if (right && c.n > 1) { set(a, { id: c.id, n: 1 }); c.n-- } else { set(a, c); inv.cursor = null } }
  else if (same(s, c)) { const k = Math.min(right ? 1 : c.n, ITEMS[c.id].max - s.n); s.n += k; c.n -= k; if (c.n <= 0) inv.cursor = null }
  else { set(a, c); inv.cursor = s } changed(); return true;
}
export function quick(a) { // shift-click
  const s = get(a); if (!s) return; const I = ITEMS[s.id]; let to = []; if (a[0] === 's' && I.wear && !inv.wear[I.wear]) to = ['w:' + I.wear]; else if (a === 'off' || a[0] === 'w') to = [...Array(36).keys()].map(i => 's:' + i); else { const i = +a.slice(2); to = i < 9 ? [...Array(27).keys()].map(i => 's:' + (i + 9)) : [...Array(9).keys()].map(i => 's:' + i) }
  for (const t of to) { const d = get(t); if (same(d, s)) { const k = Math.min(s.n, I.max - d.n); d.n += k; s.n -= k } if (s.n <= 0) { set(a, null); break } } if (s.n > 0) for (const t of to) if (!get(t)) { set(t, s); set(a, null); break } changed();
}
export const swapKey = (a, i) => { const t = 's:' + i, x = get(a), y = get(t); if (!fits(a, y)) return; set(a, y); set(t, x); changed() };
