// Particles, bullet marks, tracers, balloons, and loose things that fall and bounce.
import { THREE, V, scene, cam, vmCam, uNight, chunks, ray, terrain } from './world.js';
import { T, sin, cos, abs, min, max, rnd } from './util.js';
import { snd } from './audio.js';
const NP = 900; export const ps = []; const pg = new THREE.InstancedBufferGeometry(); { const q = new THREE.PlaneGeometry(1, 1); pg.index = q.index; pg.setAttribute('position', q.attributes.position); pg.setAttribute('uv', q.attributes.uv) }
const pa = { a: new THREE.InstancedBufferAttribute(new Float32Array(NP * 4), 4), b: new THREE.InstancedBufferAttribute(new Float32Array(NP * 4), 4), c: new THREE.InstancedBufferAttribute(new Float32Array(NP * 3), 3) }; for (const k in pa) { pa[k].setUsage(THREE.DynamicDrawUsage); pg.setAttribute(k, pa[k]) }
const pm = new THREE.Mesh(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: 'attribute vec4 a,b;attribute vec3 c;varying vec4 q;varying vec3 e;varying vec2 u;void main(){u=uv;q=b;e=c;vec4 m=viewMatrix*vec4(a.xyz,1.);float s=sin(c.x),k=cos(c.x);m.xy+=mat2(k,s,-s,k)*position.xy*a.w;gl_Position=projectionMatrix*m;}',
  fragmentShader: 'varying vec4 q;varying vec3 e;varying vec2 u;void main(){float al=q.a;if(e.y<.5){float d=1.-min(length(u-.5)*2.,1.);al*=d*d*(3.-2.*d)*1.3;}if(al<.01)discard;gl_FragColor=vec4(q.rgb*al,al*(1.-e.z));}' })); pm.frustumCulled = false; pm.renderOrder = 5; scene.add(pm);
const colC = new Map(), lin = h => { let c = colC.get(h); if (!c) { const k = new THREE.Color(h); colC.set(h, c = [k.r, k.g, k.b]) } return c };
/* o: k=1 square chip, add=glow, grow, drag, g=gravity, up=drift */
export function part(x, y, z, vx, vy, vz, col, size, life, o = {}) { if (ps.length >= NP) ps.splice(0, 20); ps.push({ x, y, z, vx, vy, vz, c: lin(col), size, life, t: 0, r: rnd(T), vr: rnd(-1, 1), al: 1, k: 0, add: 0, grow: 0, drag: 1, g: 0, up: 0, ...o }) }
export function puff(p, n, col = 0xc8b8a0) { for (let i = 0; i < n; i++) { const a = rnd(T); part(p.x + cos(a) * .3, p.y + .1, p.z + sin(a) * .3, cos(a) * rnd(1, 4), rnd(.2, 1.5), sin(a) * rnd(1, 4), col, rnd(.3, .7), rnd(.3, .7), { al: .35, grow: 1.2, drag: 4 }) } }
export function sparks(p, n, k, c = 0xffc060) { for (let i = 0; i < k; i++)part(p.x + n.x * .04, p.y + n.y * .04, p.z + n.z * .04, n.x * rnd(1, 7) + rnd(-3, 3), n.y * rnd(1, 7) + rnd(-2, 4), n.z * rnd(1, 7) + rnd(-3, 3), c, rnd(.03, .07), rnd(.15, .45), { k: 1, add: 1, g: 14 }) }
export function dust(p, n, k, c = 0xb8b0a4) { for (let i = 0; i < k; i++)part(p.x + n.x * .1, p.y + n.y * .1, p.z + n.z * .1, n.x * rnd(.5, 3) + rnd(-.7, .7), n.y * rnd(.5, 3) + rnd(-.2, 1), n.z * rnd(.5, 3) + rnd(-.7, .7), c, rnd(.15, .35), rnd(.4, .9), { al: .5, grow: .8, drag: 3 }) }
const dummy = new THREE.Object3D(), tn = V(), inst = (g, m, n) => { const i = new THREE.InstancedMesh(g, m, n); i.frustumCulled = false; i.count = 0; scene.add(i); return i };
const ND = 240, holes = inst(new THREE.CircleGeometry(.5, 7), new THREE.MeshBasicMaterial({ color: 0x141014, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), ND); let hi = 0, hn = 0;
export function decal(p, n, w, h, rot = rnd(T)) { dummy.position.copy(p).addScaledVector(n, .012); dummy.up.set(0, 1, 0); if (abs(n.y) > .9) dummy.up.set(1, 0, 0); dummy.lookAt(tn.copy(p).add(n)); dummy.rotateZ(rot); dummy.scale.set(w, h, 1); dummy.updateMatrix(); holes.setMatrixAt(hi, dummy.matrix); hi = (hi + 1) % ND; hn = min(ND, hn + 1); holes.count = hn; holes.instanceMatrix.needsUpdate = true }
const NB = 200, balls = inst(new THREE.SphereGeometry(.62, 12, 9), new THREE.MeshPhongMaterial({ shininess: 80, emissive: 0x222222 }), NB); balls.castShadow = true; const bc = new THREE.Color();
export function pop(b) { b.dead = true; snd.play('pop'); for (let i = 0; i < 34; i++)part(b.x, b.y, b.z, rnd(-7, 7), rnd(-3, 9), rnd(-7, 7), i % 3 ? b.c : 0xffffff, rnd(.08, .2), rnd(.7, 1.6), { k: 1, g: 9, drag: 1.6, vr: rnd(-9, 9) }) }
export let things = [];
export function drop(mesh, p, v, o = {}) { mesh.position.copy(p); scene.add(mesh); things.push({ m: mesh, v, w: V(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14)), t: o.life || 4, bounce: o.bounce ?? 3, ...o }); if (things.length > 70) scene.remove(things.shift().m) }
export function clearFx() { for (const t of things) scene.remove(t.m); things = []; hn = hi = 0; holes.count = 0; ps.length = 0 }
const trG = new THREE.BoxGeometry(.035, .035, 1), tracers = [...Array(24)].map(() => { const m = new THREE.Mesh(trG, new THREE.MeshBasicMaterial({ color: 0xffe090, transparent: true, fog: false })); m.visible = false; scene.add(m); m.t = 0; return m }); let ti = 0;
export function tracer(a, b) { const m = tracers[ti = (ti + 1) % 24], l = a.distanceTo(b); m.position.copy(a).lerp(b, .5); m.lookAt(b); m.scale.set(1, 1, l); m.t = .07; m.visible = true }
/* a point in the hands' space, moved to where it appears to be in the world */
export const proxy = { at: null }; // in third person your body says where the item is
export const toWorld = (o, v = V(), k = 1) => { const b = proxy.at?.(o, v); if (b) return b; o.localToWorld(v); const d = v.length(); v.project(vmCam); v.unproject(cam).sub(cam.position).normalize(); return v.multiplyScalar(d * k).add(cam.position) };
export function updateFx(dt, time) {
  for (let i = ps.length - 1; i >= 0; i--) { const q = ps[i]; q.t += dt; if (q.t >= q.life) { ps[i] = ps[ps.length - 1]; ps.pop(); continue } const d = Math.exp(-q.drag * dt); q.vx *= d; q.vy = q.vy * d - q.g * dt + q.up * dt; q.vz *= d; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.size += q.grow * dt; q.r += q.vr * dt }
  const N = uNight.value > .9 ? .6 : 1; let n = 0; for (const q of ps) { const f = q.t / q.life, m = q.k || q.add ? 1 : N; pa.a.setXYZW(n, q.x, q.y, q.z, q.size); pa.b.setXYZW(n, q.c[0] * m, q.c[1] * m, q.c[2] * m, q.al * (q.k ? 1 - f * f : min(1, f * 8) * (1 - f))); pa.c.setXYZ(n, q.r, q.k, q.add); n++ } pg.instanceCount = n; if (n) for (const k in pa) { pa[k].clearUpdateRanges(); pa[k].addUpdateRange(0, n * pa[k].itemSize); pa[k].needsUpdate = true }
  for (let i = things.length - 1; i >= 0; i--) {
    const t = things[i]; t.t -= dt; if (t.t < 0) { scene.remove(t.m); things.splice(i, 1); continue } if (t.stuck) continue;
    t.v.y -= (t.knife ? 7 : 16) * dt; const s = t.v.length(), d = t.v.clone().divideScalar(s || 1), h = ray(t.m.position, d, s * dt + .06);
    if (h?.ball) { pop(h.kind); continue }
    if (h) { if (t.knife) { t.stuck = true; t.m.position.copy(h.p).addScaledVector(d, -t.reach); t.m.lookAt(h.p.clone().add(d)); t.m.rotateX(t.tip); snd.play('stick', 1 / (1 + h.t * .1)); sparks(h.p, h.n, 8) } else if (t.bounce-- > 0) { const k = t.v.dot(h.n); t.v.addScaledVector(h.n, -1.45 * k).multiplyScalar(.6); t.m.position.copy(h.p).addScaledVector(h.n, .05); if (t.snd) snd.play('tink', .4); if (t.ember) sparks(h.p, h.n, 7) } else t.stuck = true; continue }
    t.m.position.addScaledVector(t.v, dt); if (t.knife) t.m.rotateX(-dt * 26); else { t.m.rotation.x += t.w.x * dt; t.m.rotation.y += t.w.y * dt } if (t.ember && Math.random() < .5) part(...t.m.position, 0, .4, 0, 0xcfcfcf, .05, .7, { al: .4, grow: .2 });
  }
  n = 0; for (const k of chunks.values()) { if (abs(k.cx * 64 + 32 - cam.position.x) > 200 || abs(k.cz * 64 + 32 - cam.position.z) > 200) continue; for (const b of k.balls) { if (b.dead || n >= NB) continue; dummy.position.set(b.x, b.y + sin(time * 1.3 + b.o) * .3, b.z); dummy.rotation.set(0, time + b.o, 0); dummy.scale.set(1, 1.22, 1); dummy.updateMatrix(); balls.setMatrixAt(n, dummy.matrix); balls.setColorAt(n, bc.set(b.c)); n++ } } balls.count = n; if (n) { balls.instanceMatrix.needsUpdate = true; balls.instanceColor.needsUpdate = true }
  for (const m of tracers) if (m.visible) { m.t -= dt; m.material.opacity = max(0, m.t / .07); if (m.t <= 0) m.visible = false }
}
/* steam from drains and noodle pots, leaves and scraps of paper on the wind, fireflies in the woods at night */
let vt = 0, fly = 0, lt = 0;
export function ambience(dt, p) {
  if ((lt -= dt) < 0) { lt = rnd(.25, .6); const k = chunks.get(Math.floor(p.x / 64) + ',' + Math.floor(p.z / 64)), a = rnd(T), d = rnd(3, 16), x = p.x + cos(a) * d, z = p.z + sin(a) * d; if (k) part(x, max(terrain(x, z), p.y - 2) + rnd(.6, 4.5), z, rnd(.5, 1.6), rnd(-.1, .3), rnd(-.3, .7), (k.city ? [0xf4ecd8, 0xc8b070, 0x9ab060, 0xf4ecd8] : [0x9cc060, 0xd8b458, 0xf0a8b8, 0xb8c868])[Math.floor(rnd(4))], rnd(.05, .1), rnd(3, 5), { k: 1, g: .32, drag: .12, vr: rnd(-3, 3) }) }
  const n = uNight.value; vt -= dt; if (vt < 0) { vt = .16; for (const k of chunks.values()) { if (abs(k.cx * 64 + 32 - p.x) > 80 || abs(k.cz * 64 + 32 - p.z) > 80) continue; for (const [x, y, z, s] of k.vents) if (Math.hypot(x - p.x, z - p.z) < 42) part(x + rnd(-.2, .2) * s, y, z + rnd(-.2, .2) * s, rnd(-.12, .2), rnd(.5, 1) * (.5 + s * .5), rnd(-.12, .12), 0xc4c8d4, .22 * s + .06, rnd(1.4, 2.6), { al: .13, grow: .55 * s + .1, drag: .3 }) } }
  if (n > .8) { const k = chunks.get(Math.floor(p.x / 64) + ',' + Math.floor(p.z / 64)); fly -= dt; if (k && !k.city && k.place !== 'Mountains' && fly < 0) { fly = .22; const a = rnd(T), d = rnd(4, 22), x = p.x + cos(a) * d, z = p.z + sin(a) * d; part(x, terrain(x, z) + rnd(.4, 2.4), z, rnd(-.5, .5), rnd(-.1, .3), rnd(-.5, .5), 0xd8ff6a, .11, rnd(2, 4), { add: 1, drag: .1, up: .03 }) } }
}
