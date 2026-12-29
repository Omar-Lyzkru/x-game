// Renderer, pixel textures, sky and day cycle, and streaming of the endless world.
import * as THREE from '../lib/three.module.min.js';
import { T, PI, sin, cos, abs, min, max, floor, ceil, sqrt, hypot, sign, clamp, mix, smooth, rng, hash, setSeed, strSeed, hAt, topOf, cityField, peakField, CS, CN, CC, L } from './util.js';
import { opt, G } from './state.js'; import * as lamps from './lamps.js';
export { THREE };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), powerPreference: 'high-performance', antialias: false, stencil: false });
renderer.autoClear = false; renderer.info.autoReset = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.BasicShadowMap; renderer.shadowMap.autoUpdate = false;
export const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(75, 1, .08, 1200); cam.rotation.order = 'YXZ';
export const tcam = new THREE.PerspectiveCamera(75, 1, .08, 1200), lens = { cam, third: false }; // cam is where your eyes are. lens.cam is where the picture is taken from
export const vmScene = new THREE.Scene(), vmCam = new THREE.PerspectiveCamera(58, 1, .01, 10);
scene.matrixWorldAutoUpdate = true; scene.fog = new THREE.Fog(0xffffff, 60, 250);
export const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), flash = new THREE.PointLight(0xffb050, 0, 24, 1.4), alarm = new THREE.PointLight(0xff2020, 0, 40, 1);
sun.castShadow = opt.shadow; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 320 }); sun.shadow.bias = -.0012; sun.shadow.normalBias = .14;
scene.add(hemi, sun, sun.target, flash, alarm);
const vHemi = new THREE.HemisphereLight(), vSun = new THREE.DirectionalLight(); export const vFlash = new THREE.PointLight(0xffa040, 0, 3, 1.2); vmScene.add(vHemi, vSun, vFlash); vFlash.position.set(.1, 0, -1); vSun.position.set(-.5, 1, .75);

export const uNight = { value: 0 };
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
export const post = new THREE.ShaderMaterial({
  uniforms: { t: { value: rt.texture }, res: { value: new THREE.Vector2() }, rush: { value: 0 }, time: { value: 0 }, tint: { value: 0 }, pane: { value: new THREE.Vector4() }, glow: lamps.uLamp }, depthTest: false,
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `varying vec2 u;uniform sampler2D t;uniform vec2 res;uniform vec4 pane;uniform float rush,time,tint,glow;
float b2(vec2 a){a=floor(a);return fract(a.x/2.+a.y*a.y*.75);}float b4(vec2 a){return b2(.5*a)*.25+b2(a);}
void main(){vec2 d=u-.5;vec3 c=texture2D(t,u).rgb;vec2 px=1./res;
if(u.x>pane.x&&u.x<pane.z&&u.y>pane.y&&u.y<pane.w){vec2 q=(floor(u*res*.5)*2.+1.)*px;c*=0.;for(int i=0;i<9;i++)c+=min(texture2D(t,q+vec2(i%3-1,i/3-1)*3.*px).rgb,1.)*(i==4?.2:.1);}
vec3 hl=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?2.5:-2.5,(i&1)==0?2.5:-2.5)*px;hl+=max(texture2D(t,u+o).rgb-.85,0.);}for(int i=0;i<4;i++){vec2 o=vec2(i<2?0.:i==2?6.:-6.,i==0?6.:i==1?-6.:0.)*px;hl+=max(texture2D(t,u+o).rgb-.8,0.)*.7*glow;}c+=hl*.16;
float ang=floor(atan(d.y,d.x)*26.);float n=fract(sin(ang*91.7+floor(time*14.)*7.3)*4375.5);c+=rush*smoothstep(.36,.75,length(d))*step(.86,n)*.35;
c=pow(clamp(c,0.,1.),vec3(1./2.2));c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.84);c=mix(c,c*vec3(1.02,1.,.95),.6);c*=1.-dot(d,d)*.42;c+=tint*vec3(.25,.02,.02);
c=floor(c*31.+b4(u*res)*.9)/31.;gl_FragColor=vec4(c,1.);}` });
const postScene = new THREE.Scene(), postCam = new THREE.Camera(), pq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post); pq.frustumCulled = false; postScene.add(pq);
export function resize() { const w = innerWidth || 1, h = innerHeight || 1, rh = min(opt.res, h), rw = max(2, Math.round(rh * w / h)); renderer.setPixelRatio(min(devicePixelRatio, 2)); renderer.setSize(w, h, false); rt.setSize(rw, rh); post.uniforms.res.value.set(rw, rh); lamps.halos.material.uniforms.h.value = rh; cam.aspect = vmCam.aspect = w / h; vmCam.updateProjectionMatrix() }
addEventListener('resize', resize);

/* ---------- pixel textures: 64px tiles in one array texture ---------- */
function signTile(words) { // four 64x16 words, drawn small so they stay chunky
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  words.forEach((w, i) => { x.font = `${w.length > 6 ? 14 : 17}px "Jersey 20",monospace`; x.fillText(w, 32, 64 - i * 16 - 8, 62) }); return x.getImageData(0, 0, 64, 64).data;
}
export function makeTextures() {
  const S = 64, N = 19, d = new Uint8Array(S * S * 4 * N), h = (x, y, s) => { const r = rng((x & 63) * 73856093 ^ (y & 63) * 19349663 ^ s * 83492791); r(); return r() }, sg = signTile(['SMOKES', 'THREADS', 'ARMORY', 'BANK']);
  const g = (v, j = .12, x = 0, y = 0, s = 1) => v - j + h(x, y, s) * j * 2;
  const blot = (x, y, c, s) => { const u = x / c, v = y / c, i = floor(u), j = floor(v), m = S / c, q = (a, b) => h((a % m + m) % m, (b % m + m) % m, s); let f = u - i, e = v - j; f = f * f * (3 - 2 * f); e = e * e * (3 - 2 * e); return mix(mix(q(i, j), q(i + 1, j), f), mix(q(i, j + 1), q(i + 1, j + 1), f), e) };
  const f = [(x, y) => g(.94, .05, x, y),
  (x, y) => { const v = .66 + .26 * blot(x, y, 8, 2) + (h(x, y >> 1, 3) - .5) * .26; return [v, v, v * .9] },
  (x, y) => .55 + .35 * blot(x, y, 16, 4) + .22 * blot(x, y, 4, 5) - (abs(blot(x, y, 16, 6) - .5) < .02 ? .3 : 0),
  (x, y) => { const r = y >> 3, o = (x + (r & 1) * 8) & 15; return (y & 7) === 0 || o === 0 ? .55 : g(.8 + .2 * h(((x + (r & 1) * 8) & 63) >> 4, r, 8), .06, x, y) },
  (x, y) => g(.84 + .12 * blot(x, y, 16, 9), .04, x, y),
  (x, y) => { const a = x & 31, w = a > 7 && a < 25 && y > 16 && y < 50; if (w) { const fr = a === 16 || y === 33; return fr ? .5 : [.36 + (y - 16) * .006, .46 + (y - 16) * .006, .58 + (y - 16) * .006, .5] } return y < 3 ? .62 : (a > 5 && a < 27 && y > 12 && y < 17) ? 1 : (a === 6 || a === 26) && y > 16 && y < 52 ? .7 : g(.86, .05, x, y) },
  (x, y) => g(.72 + .14 * blot(x, y, 8, 11), .1, x, y, 2),
  (x, y) => { const o = floor(blot(0, y, 8, 12) * 5), c = (x + o) & 7; return c === 0 ? .42 : g(.75, .14, x, y >> 2) },
  (x, y) => .52 + (blot(x, y, 4, 13) * .6 + h(x >> 1, y >> 1, 14) * .4) * .52,
  (x, y) => { const b = y >> 4; return (y & 15) === 0 || ((x + b * 23) & 63) === 0 ? .4 : g(.8 + .14 * h(1, b, 15), .07, x >> 3, y) },
  (x, y) => g(.95, .04, x, y) - .08 * blot(x, y, 16, 16),
  (x, y) => (x & 15) === 0 ? .55 : (x & 15) === 1 ? 1 : g(.8, .04, x, y >> 3),
  (x, y) => { const e = (x & 15) < 1 || (y & 31) < 2, b = .2 * blot(x, y, 16, 17); return e ? .75 : [.42 + b, .55 + b, .68 + b, .5] },
  (x, y) => g(.7 + .2 * blot(x, y, 8, 18), .08, x, y) - ((y & 31) === 0 ? .2 : 0),
  (x, y) => { const b = x >> 2, H = 20 + h(b, 1, 19) * 42, lean = floor(y * y * .004 * (h(b, 2, 19) - .5)); return y < H && ((x - lean) & 3) < (y > H * .6 ? 1 : 2) ? [.6 + y * .006, .6 + y * .006, .55, 1] : [.7, .7, .6, 0] },
  () => [1, 1, 1, .5],
  (x, y) => { const v = sg[((63 - y) * 64 + x) * 4] / 255 > .45; return v ? [1, 1, 1, .5] : [.06, .06, .08, .5] },
  (x, y) => (x & 15) === 0 || (y & 15) === 0 ? .62 : g(((x >> 4) + (y >> 4)) & 1 ? .95 : .74, .03, x, y),
  () => 1];
  for (let l = 0; l < N; l++)for (let y = 0; y < S; y++)for (let x = 0; x < S; x++) { let c = f[l](x, y); if (typeof c === 'number') c = [c, c, c]; const i = (l * S * S + y * S + x) * 4; for (let k = 0; k < 4; k++)d[i + k] = clamp((c[k] ?? 1) * 255, 0, 255) }
  const t = new THREE.DataArrayTexture(d, S, S, N); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; uTex.value = t;
}
const uTex = { value: null };
const worldMaterial = (side, set) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, side, shadowSide: THREE.DoubleSide });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { uTex, uNight }, lamps.lampUniforms(set));
    s.vertexShader = lamps.chunkVertex.head + 'attribute vec2 tuv;attribute vec4 lay;varying vec2 vT;varying vec3 vL;\n' + s.vertexShader.replace('#include <color_vertex>', 'vColor=vec4(color.rgb*color.rgb,1.);').replace('#include <project_vertex>', '#include <project_vertex>\nvT=tuv;vL=vec3(lay.x,lay.yz/255.);' + lamps.chunkVertex.body);
    s.fragmentShader = lamps.chunkFragment.head + 'uniform sampler2DArray uTex;uniform float uNight;varying vec2 vT;varying vec3 vL;\n' + s.fragmentShader
      .replace('#include <map_fragment>', `float ly=floor(vL.x+.5);vec3 tnt=vColor.rgb;if(vL.y+vL.z>.0){float r=fract(sin(dot(floor(vT*16.),vec2(12.98,78.23)))*43758.5)-.5;if(vL.z+r*.5>.5){ly=10.;tnt=vec3(.86,.9,.97);}else if(vL.y+r*.45>.5){ly=2.;tnt=vec3(.32,.28,.26);}}
vec4 tx=texture(uTex,vec3(vT,ly));if(tx.a<.25)discard;diffuseColor.rgb*=tx.rgb*tnt;`).replace('#include <color_fragment>', '')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif(ly>13.5&&ly<14.5)normal=normalize(vNormal);')
      .replace('#include <emissivemap_fragment>', `float em=1.-smoothstep(.55,.95,tx.a);if(ly>14.5&&ly<16.5)totalEmissiveRadiance+=vColor.rgb*tx.rgb*.95;else if(ly>4.5&&ly<12.5){vec2 k=floor(vT*vec2(ly>10.?4.:2.,1.));float r=fract(sin(dot(k,vec2(12.98,78.23)))*43758.5);totalEmissiveRadiance+=em*uNight*step(ly>10.?.66:.52,r)*(ly>10.?.5:1.)*(r>.9?vec3(.5,.66,.85):r>.86?vec3(.16,.78,.72):r>.83?vec3(.95,.26,.5):vec3(1.,.5,.17));}\n${lamps.chunkFragment.body}`) }; return m };
scene.add(lamps.halos);

/* ---------- sky and day cycle ---------- */
export const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 24, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, s: { value: new THREE.Color() }, d: { value: V() }, n: uNight, t: { value: 0 } },
  vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 p;uniform vec3 a,b,s,d;uniform float n,t;float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5);}float ns(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 r=normalize(p);float y=max(r.y,0.);vec3 c=mix(b,a,pow(y,.55));float g=dot(r,d);c+=s*pow(max(g,0.),24.)*.35;c=mix(c,s*1.4,step(.9968,g));
vec2 q=r.xz/(y+.12)*2.2+t*.008;q=floor(q*22.)/22.;float f=ns(q)*.6+ns(q*2.1+7.)*.3+ns(q*4.3)*.15;float k=smoothstep(.4,.66,f)*smoothstep(.02,.25,y);c=mix(c,mix(s,vec3(1.),.35)*mix(.5,.1,min(n,1.))*(1.15-.5*smoothstep(.55,.85,f)),k*.72);
if(n>.7&&y>.05){vec2 z=floor(r.xz/(y+.3)*90.);c+=step(.992,h(z))*(1.-k)*(n-.6)*1.6;}gl_FragColor=vec4(c,1.);}` }));
sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
const DAY = [ // t is the point in the cycle, 0 to 1
  { t: 0, top: 0x66727c, hor: 0xb4b0a8, sun: 0xf0dcc0, si: 1.75, amb: 1.4, sky: 0xb4c0c8, gr: 0x7c786e, dir: [.75, .42, .3], n: .15 },
  { t: .2, top: 0x6e7c86, hor: 0xb0b8ba, sun: 0xece6d8, si: 1.9, amb: 1.5, sky: 0xbcc8ce, gr: 0x847e74, dir: [.45, .85, .3], n: 0 },
  { t: .4, top: 0x626c74, hor: 0xb4a890, sun: 0xecd4a8, si: 1.85, amb: 1.4, sky: 0xb8bcc4, gr: 0x786e60, dir: [-.5, .6, .35], n: .1 },
  { t: .5, top: 0x484c62, hor: 0xb06c50, sun: 0xe89460, si: 1.8, amb: 1.25, sky: 0x9c94a4, gr: 0x5c5052, dir: [-.75, .34, .35], n: .7 },
  { t: .6, top: 0x10183e, hor: 0x5c3a66, sun: 0xa0a8f0, si: .85, amb: 1.05, sky: 0x7078b4, gr: 0x443450, dir: [-.5, .5, .4], n: 1.15 },
  { t: .88, top: 0x08112e, hor: 0x283760, sun: 0x94b4ff, si: 1.05, amb: 1.05, sky: 0x6484c4, gr: 0x38304c, dir: [.4, .7, .3], n: 1.25 }];
const cA = new THREE.Color(), cB = new THREE.Color(), lc = (o, a, b, k) => o.copy(cA.set(a).lerp(cB.set(b), k));
export const DAYLEN = 900; export let clock = .02; export const setClock = t => { clock = ((t % 1) + 1) % 1 };
export function daylight() {
  const n = DAY.length; let i = n - 1; for (let j = 0; j < n; j++)if (clock >= DAY[j].t) i = j; const A = DAY[i], B = DAY[(i + 1) % n], span = ((B.t - A.t) + 1) % 1, k = clamp((clock - A.t) / span, 0, 1), u = sky.material.uniforms, m = q => mix(A[q], B[q], k);
  lc(u.a.value, A.top, B.top, k); lc(u.b.value, A.hor, B.hor, k); lc(u.s.value, A.sun, B.sun, k); lc(scene.fog.color, A.hor, B.hor, k); lc(sun.color, A.sun, B.sun, k); lc(hemi.color, A.sky, B.sky, k); lc(hemi.groundColor, A.gr, B.gr, k);
  const N = m('n'); lamps.night(N); const town = smooth(.4, .62, max(cityField(cam.position.x, cam.position.z))) * lamps.uLamp.value; u.b.value.lerp(cA.set(0x7a3a5e), town * .42); scene.fog.color.copy(u.b.value); lamps.uHaze.value.copy(u.b.value);
  sun.intensity = m('si'); hemi.intensity = m('amb'); uNight.value = N; u.d.value.set(mix(A.dir[0], B.dir[0], k), mix(A.dir[1], B.dir[1], k), mix(A.dir[2], B.dir[2], k)).normalize();
  vHemi.color.copy(hemi.color); vHemi.groundColor.copy(hemi.groundColor); vHemi.intensity = max(1.4, hemi.intensity); vSun.color.copy(sun.color); vSun.intensity = max(1.7, sun.intensity * .95); const h = lamps.atPlayer(cam.position, chunks, G.time, key), hs = min(1, max(...h)); if (hs > .02) { cA.setRGB(h[0], h[1], h[2]).multiplyScalar(1 / max(...h)); vHemi.color.lerp(cA, hs * .45); vSun.color.lerp(cA, hs * .3); vHemi.intensity += hs * .8 } // hands pick up nearby lamps but never get darker
  scene.fog.near = opt.view * .3; scene.fog.far = opt.view * .96;
}

/* ---------- streaming ---------- */
export const chunks = new Map(), key = (x, z) => x + ',' + z; const pending = new Set(); let worldId = 0, order = [], lastC = '';
export const dyn = []; // moving colliders: parked vehicles, vault doors
const hooks = { add: [], drop: [] }; export const onChunk = (a, d) => { hooks.add.push(a); hooks.drop.push(d) };
const workers = Array.from({ length: clamp((navigator.hardwareConcurrency || 4) - 2, 1, 3) }, () => { const w = new Worker(new URL('./gen.js', import.meta.url), { type: 'module' }); w.busy = 0; w.onmessage = e => { w.busy--; receive(e.data) }; w.onerror = e => console.error('world worker', e.message); return w });
const attr = (a, n, norm) => new THREE.BufferAttribute(a, n, norm);
function mesh(d, mat, k) { const g = new THREE.BufferGeometry(); g.setAttribute('position', attr(d.p, 3)); g.setAttribute('normal', attr(d.n, 4, true)); g.setAttribute('color', attr(d.c, 4, true)); g.setAttribute('tuv', attr(d.u, 2)); g.setAttribute('lay', attr(d.l, 4)); g.computeBoundingSphere(); for (const a of Object.values(g.attributes)) a.onUpload(function () { this.array = null }); const m = new THREE.Mesh(g, mat); m.position.set(k.cx * CS, 0, k.cz * CS); m.updateMatrix(); m.updateMatrixWorld(true); m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.receiveShadow = true; scene.add(m); return m }
const arrivals = []; let haloAt = '';
function receive(k) { const id = key(k.cx, k.cz); if (k.world !== worldId) return; arrivals.push(k) }
function install(k) { const id = key(k.cx, k.cz); pending.delete(id); if (chunks.has(id)) return; k.lp = lamps.lampSet(); k.mesh = k.main && mesh(k.main, worldMaterial(THREE.FrontSide, k.lp), k); k.det = k.detail && mesh(k.detail, worldMaterial(THREE.DoubleSide, k.lp), k); k.main = k.detail = null; chunks.set(id, k); const at = (x, z) => chunks.get(key(x, z)); for (let j = -1; j <= 1; j++)for (let i = -1; i <= 1; i++) { const q = at(k.cx + i, k.cz + j); if (q) lamps.gather(q, at) } haloAt = ''; for (const f of hooks.add) f(k) }
function remove(k) { for (const m of [k.mesh, k.det]) if (m) { scene.remove(m); m.geometry.dispose(); m.material.dispose() } for (const f of hooks.drop) f(k); chunks.delete(key(k.cx, k.cz)) }
export function stream(px, pz) {
  const cx = floor(px / CS), cz = floor(pz / CS), c = key(cx, cz), r = ceil(opt.view / CS), all = !G.loaded; if (haloAt !== c) { haloAt = c; lamps.placeHalos(chunks, cx, cz) }
  for (let i = 0; arrivals.length && (all || i < (arrivals.length > 5 ? 2 : 1)); i++) install(arrivals.shift());
  if (c + r !== lastC) { lastC = c + r; order = []; for (let j = -r; j <= r; j++)for (let i = -r; i <= r; i++) { const d = i * i + j * j; if (d <= (r + .3) ** 2 && !chunks.has(key(cx + i, cz + j))) order.push([cx + i, cz + j, d]) } order.sort((a, b) => b[2] - a[2]); for (const k of [...chunks.values()]) if (hypot(k.cx - cx, k.cz - cz) > r + 1.6) remove(k) }
  for (const w of workers) while (w.busy < 2 && order.length) { const [x, z] = order.pop(), id = key(x, z); if (chunks.has(id) || pending.has(id)) continue; pending.add(id); w.busy++; w.postMessage({ cx: x, cz: z, world: worldId }) }
  for (const k of chunks.values()) { const d = hypot(k.cx * CS + 32 - px, k.cz * CS + 32 - pz); if (k.det) k.det.visible = d < 135; if (k.mesh) k.mesh.castShadow = d < 125 }
}
export const readyAround = (px, pz, r) => { const cx = floor(px / CS), cz = floor(pz / CS); let n = 0, t = 0; for (let j = -r; j <= r; j++)for (let i = -r; i <= r; i++) { t++; if (chunks.has(key(cx + i, cz + j))) n++ } return n / t };
export function resetWorld(seed) { worldId++; for (const k of [...chunks.values()]) remove(k); pending.clear(); arrivals.length = 0; order = []; lastC = ''; dyn.length = 0; G.seed = seed; const s = strSeed(seed); setSeed(s); for (const w of workers) w.postMessage({ seed: s }) }
/* nearest place of each kind to the origin */
export function findStart(kind) {
  for (let i = 0; i < 6000; i++) { const a = i * 2.4, r = sqrt(i) * 34, cx = floor(cos(a) * r / CS), cz = floor(sin(a) * r / CS), x = cx * CS, z = cz * CS, c = max(cityField(x + 32, z + 32)), p = peakField(x + 32, z + 32); const q = [0, 64].every(u => [0, 64].every(v => cityField(x + u, z + v) > .61)); if (kind === 'city' ? q : c < .36 && (kind === 'mountains' ? p > .64 : p < .36)) return kind === 'city' ? [x, z] : [x + 32, z + 32] } return [0, 0];
}

/* ---------- queries ---------- */
export function terrain(x, z, out) {
  const cx = floor(x / CS), cz = floor(z / CS), c = chunks.get(key(cx, cz)); if (c ? c.city : false) { if (out) out.set(0, 1, 0); return 0 }
  const gx = (x - cx * CS) / CC, gz = (z - cz * CS) / CC, i = min(CN - 1, floor(gx)), j = min(CN - 1, floor(gz)), u = gx - i, v = gz - j, H = c?.h ? (a, b) => c.h[b * (CN + 1) + a] : (a, b) => hAt(cx * CS + a * CC, cz * CS + b * CC), a = H(i, j), d = H(i + 1, j + 1); let sx, sz;
  if (u >= v) { const b = H(i + 1, j); sx = b - a; sz = d - b } else { const e = H(i, j + 1); sx = d - e; sz = e - a } if (out) out.set(-sx / CC, 1, -sz / CC).normalize(); return a + sx * u + sz * v;
}
export function gatherBoxes(out, p, m) {
  out.length = 0; const a = floor((p.x - m - 20) / CS), b = floor((p.x + m + 20) / CS), c = floor((p.z - m - 20) / CS), d = floor((p.z + m + 20) / CS), t = o => { if (o.x0 < p.x + m && o.x1 > p.x - m && o.z0 < p.z + m && o.z1 > p.z - m && o.y0 < p.y + m + 3 && o.y1 > p.y - m - 1) out.push(o) };
  for (let j = c; j <= d; j++)for (let i = a; i <= b; i++) { const k = chunks.get(key(i, j)); if (k) for (const o of k.box) t(o) } for (const o of dyn) t(o);
}
/* bullets, knives and shells: terrain is marched, boxes are slab-tested */
export function ray(o, d, len) {
  let best = len, n = null, kind = ''; const hx = o.x + d.x * len, hz = o.z + d.z * len, x0 = min(o.x, hx) - 2, x1 = max(o.x, hx) + 2, z0 = min(o.z, hz) - 2, z1 = max(o.z, hz) + 2;
  const test = b => {
    let a = 0, e = best, ax = -1, s = 0; for (let i = 0; i < 3; i++) { const O = i ? i === 1 ? o.y : o.z : o.x, D = i ? i === 1 ? d.y : d.z : d.x, l = i ? i === 1 ? b.y0 : b.z0 : b.x0, h = i ? i === 1 ? b.y1 : b.z1 : b.x1; if (abs(D) < 1e-7) { if (O < l || O > h) return; continue } let p = (l - O) / D, q = (h - O) / D; if (p > q) { const t = p; p = q; q = t } if (p > a) { a = p; ax = i; s = -sign(D) } if (q < e) e = q; if (a > e) return }
    if (ax < 0 && !b.w) return; if (b.w) { for (let t = a; t <= e; t += .1) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y <= topOf(b, x, z) + .01) { if (t > a) { const m = (b.y1 - b.y0) / (b.w.ax ? b.z1 - b.z0 : b.x1 - b.x0) * b.w.dir; n = V(b.w.ax ? 0 : -m, 1, b.w.ax ? -m : 0).normalize() } else n = V(ax === 0 ? s : 0, ax === 1 || ax < 0 ? s || 1 : 0, ax === 2 ? s : 0); best = t; kind = b; return } } return }
    best = a; n = V(ax === 0 ? s : 0, ax === 1 ? s : 0, ax === 2 ? s : 0); kind = b };
  for (const c of chunks.values()) { if (c.cx * CS > x1 + 20 || c.cx * CS + CS < x0 - 20 || c.cz * CS > z1 + 20 || c.cz * CS + CS < z0 - 20) continue; for (const b of c.box) test(b); for (const b of c.balls) { if (b.dead) continue; const x = b.x - o.x, y = b.y - o.y, z = b.z - o.z, t = x * d.x + y * d.y + z * d.z; if (t > 0 && t < best && x * x + y * y + z * z - t * t < .65) { best = t; kind = b; n = V(0, 1, 0) } } }
  for (const b of dyn) test(b);
  let pt = 0; for (let t = 1; t < best + 1; t++) { const q = min(t, best); if (o.y + d.y * q < terrain(o.x + d.x * q, o.z + d.z * q)) { let a = pt, b = q; for (let i = 0; i < 8; i++) { const m = (a + b) / 2; if (o.y + d.y * m < terrain(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m } best = b; n = V(); terrain(o.x + d.x * b, o.z + d.z * b, n); kind = 'ground'; break } pt = q }
  return n ? { t: best, n, kind, ball: kind.o !== undefined, p: V(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best) } : null;
}
let frame = 0;
export function draw(hands, focus) {
  const p = focus || cam.position, s = 140 / 2048 * 4, D = sky.material.uniforms.d.value; if (!(frame++ & 1)) { sun.target.position.set(Math.round(p.x / s) * s, Math.round(p.y / s) * s, Math.round(p.z / s) * s); sun.position.copy(sun.target.position).addScaledVector(D, 150); renderer.shadowMap.needsUpdate = true }
  sky.position.copy(lens.cam.position); sky.material.uniforms.t.value = G.time; post.uniforms.time.value = G.time;
  renderer.info.reset(); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, lens.cam); if (hands && !lens.third) { renderer.shadowMap.needsUpdate = false; renderer.clearDepth(); renderer.render(vmScene, vmCam) } renderer.setRenderTarget(null); renderer.render(postScene, postCam);
}
export const tick = dt => { clock = (clock + dt / DAYLEN) % 1; daylight() };
