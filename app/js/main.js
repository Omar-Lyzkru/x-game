// Boot, input and the frame loop.
import { THREE, V, renderer, cam, resize, makeTextures, draw, post, stream, resetWorld, findStart, readyAround, terrain, chunks, tick as worldTick, setClock, clock, ray, scene } from './world.js';
import { G, opt, loadGame, saveGame } from './state.js'; import { P, MV, feel, sim, gather, jumpKey, respawn } from './player.js'; import { snd } from './audio.js'; import { updateFx, ambience, clearFx, puff, ps } from './fx.js'; import * as items from './items.js'; import { inv, HOT, starter, changed, give, held, take } from './inventory.js';
import * as vm from './viewmodel.js'; import * as vh from './vehicles.js'; import * as places from './places.js'; import * as ui from './ui.js'; import * as health from './health.js'; import * as skate from './skate.js'; import * as tr from './traffic.js'; import * as police from './police.js'; import { loadPeople } from './people.js'; import * as town from './town.js'; import * as talk from './talk.js'; import * as third from './third.js'; import { critters, initCritters, updateCritters } from './critters.js'; import { sin, cos, max, min, ceil, clamp, damp, hypot, abs } from './util.js';
const { $ } = ui, K = G.K, cv = $('c'), wait = () => new Promise(r => setTimeout(r, 0));
const tips = ['Hold Space to bunny hop. Every hop adds speed.', 'Fire the shotgun at the floor in mid-air to go higher.', 'Tap Q for a smoke ring. Hold it for a cloud.', 'You can slide by holding C. Land in a slide to keep your speed.', 'Nothing heals you but a cigarette. Hold Q to inhale.', 'Falling far? Land in a slide and it hurts a lot less.', 'Banks have a vault in the back. It takes a few seconds to crack.', 'On a motorbike, W and S tip you forward and back in the air.', 'Jump off a moving bike and you keep its speed.', 'Press B anywhere to drop your skateboard and ride.', 'On a skateboard, hold a direction with F for a different flip.', 'Come down on a rail or a ledge to grind it. Space pops you off.', 'The first F looks your gun over. Press it again for a trick.', 'Stand on a car and it takes you along.', 'The police lose you when nobody can see you for a while.', 'Change cars while nobody is looking and the police keep looking for the old one.', 'Officers cannot climb. Go up.', 'If the police catch you, they take back what you stole.', 'Run at a wall and hold W to climb it. Jump to kick off.', 'Energy drinks make you faster for 20 seconds.', 'E opens your inventory. Shift-click moves things quickly.', 'Hardly anyone is left out there. Press G to talk to them.'];
$('loadtip').textContent = tips[Math.random() * tips.length | 0];
const bar = (v, s) => { $('burn').style.setProperty('--p', v); $('loadword').textContent = s };
export async function enterWorld(kind, seed, save) {
  G.loaded = false; $('load').hidden = false; bar(.45, 'Building the world'); places.clearPlaces(); vh.clearVehicles(); tr.clearTraffic(); police.clearPolice(); talk.hush(); town.clearTown(); skate.clearBoards(); clearFx(); vm.resetHands(); resetWorld(seed || Math.random().toString(36).slice(2, 8));
  const k = kind === 'random' || !kind ? ['city', 'mountains', 'forest'][Math.random() * 3 | 0] : kind; let [x, z] = save ? [save.p[0], save.p[2]] : findStart(k); const near = V(); if (!save) { x += .37; z += .23 } /* never exactly on a tile corner: that puts a vertex on the camera plane */ setClock(save ? save.clock : .04);
  P.p.set(x, 0, z); const t0 = performance.now(); for (;;) { stream(x, z); const r = readyAround(x, z, 2); bar(.45 + r * .55, 'Building the world'); if (r >= 1 || performance.now() - t0 > 30000) break; await new Promise(r => setTimeout(r, 15)) }
  if (!save && k === 'mountains') { let best = -1e9, n = V(), bx = x, bz = z; for (let i = 0; i < 300; i++) { const a = i * 2.4, r = Math.sqrt(i) * 6, X = x + cos(a) * r, Z = z + sin(a) * r, h = terrain(X, Z, n), v = min(h, 50) + (n.y > .9 ? 22 : 0) - r * .1; if (v > best) { best = v; bx = X; bz = Z } } x = bx; z = bz }
  let y = terrain(x, z); if (save) y = max(y, save.p[1]); else for (const c of chunks.values()) for (const b of c.box) if (x > b.x0 - .5 && x < b.x1 + .5 && z > b.z0 - .5 && z < b.z1 + .5) y = max(y, b.y1);
  P.spawn.set(x, y + .6, z); respawn(); let far = 0; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, h = ray(near.set(x, y + 1.8, z), V(-sin(a), -.03, -cos(a)), 130), t = h ? h.t : 131 + i % 5; if (t > far) { far = t; P.yaw = a } } if (save) P.yaw = save.yaw;
  police.restore(save?.hot); G.loaded = true; bar(1, 'Ready'); worldTick(0); changed(); vm.view(.016); await wait(); $('load').hidden = true;
}
const store = () => { if (G.loaded) saveGame({ seed: G.seed, p: P.p.toArray(), yaw: P.yaw, clock, cash: G.cash, s: inv.s, off: inv.off, wear: inv.wear, hp: health.hp.v, v: 2, deck: skate.board.look, hot: police.record() }) };
setInterval(store, 10000); addEventListener('beforeunload', store); addEventListener('pagehide', store);

/* ---------- loop ---------- */
let prev = 0, want = false;
export function tick(dt) {
  G.time += dt; const out = health.hp.out > 0 || police.W.bust > 0;
  if (G.playing) {
    post.uniforms.tint.value = health.update(dt, () => { clearKeys(); vm.C.st = 'none'; if (P.ride) vh.dismount(); police.lost(); respawn() }); if (out) { clearKeys(); P.v.x *= .96; P.v.z *= .96 }
    if (P.ride) vh.rideSteps(dt); else { gather(); const n = max(1, ceil(dt * 120)); for (let i = 0; i < n; i++)sim(dt / n) }
    if (!G.invOpen && (want || (G.mouseL && vm.auto()))) { vm.attack(want); want = false } vm.view(dt); skate.updateSkate(dt); places.updatePlaces(dt); tr.updateTraffic(dt); police.updatePolice(dt); vh.updateVehicles(dt); police.contacts(dt); town.updateTown(dt); third.updateThird(dt); worldTick(dt); talk.updateTalk(dt);
    const sp = P.v.length(); post.uniforms.rush.value = damp(post.uniforms.rush.value, clamp((sp - 20) / 25, 0, 1), 6, dt); snd.loops(sp, P.slide && P.ground || !!P.ride?.slip && P.ground, P.ride?.type === 'cycle' ? null : P.ride?.type, vh.revs(), places.sirenLevel()); if (P.slide && P.ground && Math.random() < .6) puff(P.p, 1); updateCritters(dt); ambience(dt, P.p); updateFx(dt, G.time); ui.hud(dt);
  } else if (G.loaded && !G.paused) { third.hide(); const a = G.time * .05; cam.position.set(P.spawn.x + cos(a) * 34, 0, P.spawn.z + sin(a) * 34); let g = -1e9; for (const [q, r] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]]) g = max(g, terrain(cam.position.x + q, cam.position.z + r)); cam.position.y = max(g + 14, P.spawn.y + 30); cam.fov = 62; cam.updateProjectionMatrix(); cam.lookAt(P.spawn.x, P.spawn.y + 8, P.spawn.z); cam.updateMatrixWorld(); skate.updateSkate(dt); places.updatePlaces(dt); G.prompt = null; tr.updateTraffic(dt); vh.updateVehicles(dt); worldTick(dt); updateCritters(dt); updateFx(dt, G.time) }
  if (G.loaded) stream(P.p.x, P.p.z);
}
function loop(t) { requestAnimationFrame(loop); const dt = min(.05, (t - prev) / 1000 || .016); prev = t; if (!G.loaded) return; tick(dt); draw(G.playing || G.paused) }

/* ---------- input ---------- */
const locked = () => document.pointerLockElement === cv, clearKeys = () => { for (const k in K) K[k] = false; G.mouseL = G.zoomOn = want = false; vm.C.down = false };
export function setPlay(on) { G.playing = on; if (on) G.paused = false; document.body.classList.toggle('play', on); $('menu').hidden = on; if (!on) { clearKeys(); snd.quiet(); ui.page('main') } }
let lockTry = 0; async function lock() { // after Esc the browser refuses for about a second, so keep trying
  const id = ++lockTry; for (let i = 0; i < 12 && id === lockTry; i++) { try { try { await cv.requestPointerLock({ unadjustedMovement: true }) } catch (e) { if (e?.name !== 'NotSupportedError') throw e; await cv.requestPointerLock() } return true } catch { $('go').textContent = 'Resuming'; await new Promise(r => setTimeout(r, 180)) } } $('go').textContent = 'Click to resume'; return false }
document.addEventListener('pointerlockchange', () => { if (locked()) { $('go').textContent = 'Resume'; setPlay(true) } else if (G.playing && !G.invOpen) { G.paused = true; store(); setPlay(false) } });
async function play() { snd.start(); if (!G.loaded) return; await lock() }
$('go').onclick = play;
$('new').addEventListener('click', e => { const b = e.target.closest('[data-start]'); if (!b) return; snd.start(); G.paused = false; const seed = $('seed').value.trim(); lock(); setPlay(false); enterWorld(b.dataset.start, seed).then(() => { store(); if (locked()) setPlay(true); else ui.page('main') }) });
$('reset').onclick = () => { starter(); health.hp.v = 100; changed(); store(); ui.page('main') }; $('full').onclick = () => window.desktop ? window.desktop.fullscreen() : document.documentElement.requestFullscreen?.(); $('quit').onclick = () => { store(); window.desktop ? window.desktop.quit() : close() };
function toggleInv() { if (G.invOpen) { ui.openInv(false); lock() } else { clearKeys(); ui.openInv(true); document.exitPointerLock() } }
addEventListener('keydown', e => {
  if (!G.playing) return; if (!e.ctrlKey && !e.metaKey && !e.altKey && !/^F\d/.test(e.key)) e.preventDefault(); if (e.key === 'F3') { opt.fps = !opt.fps; $('fps').checked = opt.fps; return } if (e.repeat) return; const c = e.code;
  if (G.invOpen) { if (c === 'KeyE' || c === 'Escape' || c === 'Tab') toggleInv(); else ui.invKey(e); return } if (health.hp.out > 0 || police.W.bust > 0) return; K[c] = true;
  if (c === 'Space') { if (!P.ride) jumpKey() } else if (/^Digit[1-6]$/.test(c)) vm.select(+c[5] - 1); else if (c === 'KeyE' || c === 'Tab') toggleInv(); else if (c === 'KeyF') vm.trickKey(); else if (c === 'KeyB') skate.boardKey(); else if (c === 'KeyR') vm.reload(); else if (c === 'KeyV') ui.setView(third.toggle()); else if (c === 'KeyQ') vm.leftKey(true); else if (c === 'KeyX') vm.cigFlick(); else if (c === 'KeyG') places.interactKey(); else if (c === 'KeyT') { police.lost(); respawn() } else if (c === 'KeyH') $('hud').hidden = !$('hud').hidden; else if (c === 'KeyZ') { const s = held(); if (s) { places.throwItem({ id: s.id, n: 1 }); take(s) } }
});
addEventListener('keyup', e => { K[e.code] = false; if (e.code === 'KeyQ') vm.leftKey(false) }); addEventListener('blur', clearKeys);
document.addEventListener('mousemove', e => { if (!locked() || !G.playing) return; const x = e.movementX, y = e.movementY; if (abs(x) > 600 || abs(y) > 600) return; const s = .0021 * opt.sens * (G.zoomOn ? .6 : 1); P.yaw -= x * s; P.pitch = clamp(P.pitch - y * s, -1.55, 1.55); vm.mouse(x, y) });
document.addEventListener('mousedown', e => { if (!G.playing || G.invOpen) return; e.preventDefault(); if (!locked()) { lock(); return } if (health.hp.out > 0 || police.W.bust > 0) return; if (e.button === 0) G.mouseL = want = true; else if (e.button === 2) vm.alt() }); document.addEventListener('mouseup', e => { if (e.button === 0) G.mouseL = false; else if (e.button === 2) G.zoomOn = false }); addEventListener('contextmenu', e => e.preventDefault());
let wh = 0; addEventListener('wheel', e => { if (!G.playing || G.invOpen || performance.now() - wh < 45) return; wh = performance.now(); vm.select((inv.sel + (e.deltaY > 0 ? 1 : HOT - 1)) % HOT) }, { passive: true });

/* ---------- boot ---------- */
(async () => {
  try {
    resize(); bar(.04, 'Loading'); await document.fonts.load('20px "Mochiy Pop One"', 'A猫').catch(() => { }); await wait(); makeTextures(); bar(.2, 'Growing hands'); await wait(); vh.initVehicles(); bar(.24, 'Waking people up'); await loadPeople(); police.initPolice(); town.initTown(); initCritters(); skate.initSkate(); vh.initCockpit(); const sv = loadGame(); if (sv?.s) { const ok = s => s && items.ITEMS[s.id] ? s : null; inv.s = sv.s.map(ok); inv.off = ok(sv.off); inv.wear = { top: ok(sv.wear?.top), gloves: ok(sv.wear?.gloves), wrist: ok(sv.wear?.wrist) }; G.cash = sv.cash | 0; health.hp.v = clamp(sv.hp ?? 100, 1, 100); skate.setBoard(sv.deck); if (!(sv.v >= 2) && !inv.s.some(s => s && items.ITEMS[s.id].type === 'pistol')) { const i = inv.s.indexOf(null); if (i >= 0) inv.s[i] = { id: 'pistol', n: 1 } } } else starter();
    await vm.initHands(); bar(.36, 'Stocking the shelves'); await wait(); items.makeIcons(); await wait(); ui.hotbar(); await enterWorld('city', sv?.seed, sv); requestAnimationFrame(loop); G.ready = true;
  } catch (e) { console.error(e); $('loadword').textContent = 'Could not start: ' + e.message }
})();
window.game = { critters, third, town, talk, police, skate, tr, G, P, K, MV, opt, inv, vm, vh, places, items, ui, health, cam, chunks, ps, tick, draw, setPlay, enterWorld, jumpKey, respawn, give, changed, setClock, terrain, renderer, ray, scene, feel, store };
