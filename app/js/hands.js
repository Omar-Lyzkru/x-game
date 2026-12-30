// Hands: one skinned mesh from fingertips to elbow (tools/build-hand.cjs, source in ASSETS.md), bent joint by joint.
// Hand space is a right hand held out for a handshake: fingers -Z, thumb up +Y, palm facing -X, wrist at 0.
import { THREE, V } from './world.js';
import { T, PI, sin, cos, hypot } from './util.js'; import { GRIPS } from './grips.js'; import { ink } from './ink.js';

let H = null, handGeo = null, skinMap = null; const fingers = [], axes = []; let thumbAxis = null;
export async function loadHand() {
  const b = await (await fetch(new URL('../hand/hand.bin', import.meta.url))).arrayBuffer(), l = new DataView(b).getUint32(0, true); H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, l))); let o = 4 + l; const n = H.n, F = new Float32Array(b, o, n * 8); o += n * 32; const ix = new Uint16Array(b, o, H.tris); o += H.tris * 2; const si = new Uint8Array(b, o, n * 4), sw = new Uint8Array(b, o + n * 4, n * 4);
  const G = handGeo = new THREE.BufferGeometry(), ib = new THREE.InterleavedBuffer(F, 8); G.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0)); G.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3)); G.setAttribute('uv', new THREE.InterleavedBufferAttribute(ib, 2, 6)); G.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); G.setIndex(new THREE.BufferAttribute(ix, 1));
  const g = new Float32Array(n); for (let i = 0; i < n; i++)for (let k = 0; k < 4; k++) { const q = si[i * 4 + k]; if (q === 0 || q === 16 || q % 3 === 1) g[i] += sw[i * 4 + k] / 255 } G.setAttribute('glove', new THREE.BufferAttribute(g, 1)); // what a fingerless glove covers
  H.joints.forEach((c, f) => { const p = c.map(a => V(...a)), d = p[1].clone().sub(p[0]).normalize(); fingers.push({ p, fan: Math.atan2(d.y, -d.z) }); axes.push([0, 1, 2].map(s => p[s + 1].clone().sub(p[s]).cross(V(-1, 0, 0)).normalize())) }); thumbAxis = V(...H.thumbAxis);
  skinMap = await new THREE.TextureLoader().loadAsync(new URL('../hand/hand.png', import.meta.url).href); skinMap.flipY = false; skinMap.magFilter = THREE.NearestFilter; skinMap.minFilter = THREE.LinearMipmapLinearFilter; // dots up close, calm when it moves
}
// poses: four fingers of three bends, how closed the fan is, then thumb x y z and its two bends
const P = (i, m, r, p, s, t) => [...i, ...m, ...r, ...p, s, ...t];
export { GRIPS };
export const POSE = {
  ...Object.fromEntries(Object.entries(GRIPS).map(([k, g]) => ['g_' + k, g.pose])),
  relax: P([.28, .42, .25], [.36, .5, .3], [.44, .56, .34], [.5, .6, .36], .45, [0, .1, 0, .15, .2]),
  rest: P([.52, .78, .42], [.66, .92, .48], [.8, 1, .5], [.92, 1.02, .5], .7, [-.1, .12, -.12, .22, .3]),
  hook: P([1.42, .3, .25], [.12, .22, .12], [.2, .3, .16], [.3, .36, .2], .1, [.05, -.4, .25, .1, .1]), // the first finger alone, for spinning a ring round it
  open: P([-.05, .08, .05], [-.02, .08, .05], [0, .1, .05], [.05, .12, .08], -.4, [0, -.35, .2, 0, 0]),
  grip: P([1.05, 1.5, .85], [1.12, 1.5, .85], [1.16, 1.5, .85], [1.2, 1.5, .85], 1, [-.15, .35, -.25, .5, .5]),
  gun: P([.35, .75, .45], [1.12, 1.5, .85], [1.16, 1.5, .85], [1.2, 1.5, .85], 1, [-.1, .15, -.1, .35, .3]),
  point: P([.2, .35, .3], [1.05, 1.5, .9], [1.25, 1.55, .9], [1.3, 1.5, .9], .8, [-.1, .2, .1, .4, .5]),
  fist: P([1.35, 1.7, 1], [1.38, 1.7, 1], [1.4, 1.7, 1], [1.42, 1.7, 1], 1, [-.3, .75, -.5, .6, .7]),
  cig: P([.22, .4, .2], [.34, .42, .2], [.85, 1.15, .7], [1, 1.25, .8], .3, [.05, .3, -.1, .35, .35]),
  flick: P([.05, .1, .1], [.1, .15, .1], [.8, 1.1, .7], [.95, 1.2, .8], -.2, [0, -.1, .1, .1, .1]),
  lighter: P([.75, 1.05, .6], [1.05, 1.4, .8], [1.15, 1.45, .85], [1.2, 1.45, .85], .9, [-.05, .1, -.05, .75, .75]),
  cup: P([.55, .6, .4], [.6, .65, .42], [.65, .65, .42], [.7, .65, .45], .7, [0, -.15, .1, .1, .15]),
  bar: P([1.05, 1.35, .7], [1.1, 1.4, .75], [1.15, 1.4, .75], [1.2, 1.4, .75], 1, [-.2, .55, -.4, .45, .5]),
  can: P([.62, .8, .5], [.66, .84, .52], [.7, .86, .54], [.76, .9, .56], .8, [0, -.05, .05, .35, .45]),
  phone: P([.05, .6, 1.05], [.05, .63, 1.08], [.05, .67, 1.08], [.1, .67, .95], .78, [.1, -.1, -.25, .25, .35]),
  salute: P([1.35, 1.7, 1], [.02, .04, .03], [1.38, 1.7, 1], [1.4, 1.7, 1], .8, [-.3, .75, -.5, .6, .7])
};
const SKIN = [0xeac4b0, 0xcc9883, 0xad7762, 0x7f5342, 0x55382d]; export const SKINS = SKIN;
const tube = (r, n, col, wrinkle = 0) => { // rings of [z, radius, colour]
  const p = [], c = [], ix = [], a = new THREE.Color(); r.forEach(([z, R, k], i) => { a.set(k ?? col); for (let j = 0; j <= n; j++) { const t = j / n * T, w = R * (1 + wrinkle * (sin(i * 2.4 + j / n * T * 2) * .5 + sin(i * 5.1 + t) * .5)); p.push(cos(t) * w * .93, sin(t) * w, z); const s = .82 + .18 * sin(i * 2.4 + 1.2) * (wrinkle ? 1 : 0) + (wrinkle ? 0 : .18); c.push(a.r * s, a.g * s, a.b * s) } }); for (let i = 0; i < r.length - 1; i++)for (let j = 0; j < n; j++) { const q = i * (n + 1) + j; ix.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); const N = g.attributes.normal; for (let i = 0; i < r.length; i++) { const A = i * (n + 1), B = A + n, x = N.getX(A) + N.getX(B), y = N.getY(A) + N.getY(B), z = N.getZ(A) + N.getZ(B), l = hypot(x, y, z) || 1; N.setXYZ(A, x / l, y / l, z / l); N.setXYZ(B, x / l, y / l, z / l) } return g };
/* sleeves: worn cloth with a weave, faded folds and a bit of dirt towards the cuff */
const clothM = o => { const m = new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vC;void main() { vC = position;'); s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vC;
      float ch(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5); } float cn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.); return mix(mix(mix(ch(i), ch(i + e.yxx), f.x), mix(ch(i + e.xyx), ch(i + e.yyx), f.x), f.y), mix(mix(ch(i + e.xxy), ch(i + e.yxy), f.x), mix(ch(i + e.xyy), ch(i + e.yyy), f.x), f.y), f.z); }
      void main() {`).replace('#include <color_fragment>', `#include <color_fragment>
      { float fold = cn(vec3(vC.xy * 26., vC.z * 58. + cn(vC * 30.) * 1.6)), wear = cn(vC * 70.), weave = ch(floor(vC * 480.)); diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .59, .11))), diffuseColor.rgb, .78) * (.5 + fold * .72 + wear * .28 + (weave - .5) * .2) * mix(vec3(.86, .8, .72), vec3(1.), smoothstep(.06, .17, vC.z)); }`) }; return ink(m, 'cloth', { rim: .3, key: 'sleeve' }) }, cloth = clothM({ shininess: 4, specular: 0x080808 });
export const TOPS = { hoodie_navy: [0x3c4656, 0x2a313e], hoodie_red: [0x7c2c2e, 0x561e20], hoodie_black: [0x2c2c30, 0x1e1e22], hoodie_lilac: [0x786c8c, 0x584e68], hoodie_green: [0x465440, 0x323c2e], jacket: [0x4a3226, 0x30201a], suit: [0x24262e, 0xf0ede4], tank: null };
export const GLOVES = { gloves_black: 0x26262c, gloves_red: 0xa82830, gloves_white: 0xe8e8e4 };

/* the live shape of a hand as capsules in world space: used to fit and to check grips */
export function capsules(h) {
  const out = [], b = h.bones; b[0].updateWorldMatrix(true, true);
  for (let f = 0; f < 5; f++)for (let s = 0; s < 3; s++) { const o = b[1 + f * 3 + s], p = fingers[f].p, [ra, rb] = H.caps[f][s]; out.push({ f, s, a: o.localToWorld(V()), b: o.localToWorld(p[s + 1].clone().sub(p[s])), ra, rb }) }
  for (const [a, c] of H.palm) out.push({ f: -1, s: 0, a: b[0].localToWorld(V(a[0], a[1], a[2])), b: b[0].localToWorld(V(c[0], c[1], c[2])), ra: a[3], rb: c[3] }); return out;
}
export function makeHand(left) {
  const group = new THREE.Group(), flip = new THREE.Group(), body = new THREE.Group(); if (left) flip.scale.x = -1; group.add(flip); flip.add(body); body.position.set(.0275, 0, .075);
  const root = new THREE.Bone(), bones = [root]; for (let f = 0; f < 5; f++) { let par = root; for (let s = 0; s < 3; s++) { const b = new THREE.Bone(), p = fingers[f].p; b.position.copy(p[s]); if (s) b.position.sub(p[s - 1]); par.add(b); bones.push(b); par = b } } const wristJ = new THREE.Bone(); root.add(wristJ); bones.push(wristJ);
  const u = { uSkin: { value: skinMap }, uTint: { value: new THREE.Color() }, uGlove: { value: new THREE.Color() }, uOn: { value: 0 }, uCut: { value: 1 } }, sm = new THREE.MeshPhongMaterial({ shininess: 22, specular: 0x141110 }); sm.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float glove;varying float vCut, vGl;varying vec2 vSk;void main() { vCut = position.z; vGl = glove; vSk = uv;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vCut, vGl;varying vec2 vSk;uniform float uCut, uOn;uniform vec3 uTint, uGlove;uniform sampler2D uSkin;void main() { if (vCut > uCut) discard; vec4 sk = texture2D(uSkin, vSk); float vAo = sk.r, sheen = 0.;').replace('#include <specularmap_fragment>', 'float specularStrength = sheen;').replace('#include <color_fragment>', `
      float d = (sk.g - .5) * 2., red = (sk.b - .5) * 2., nail = smoothstep(.72, .56, sk.a), palm = smoothstep(1., .82, sk.a) * (1. - nail); bool gl = uOn > .5 && vGl > .5;
      vec3 k = mix(vec3(dot(uTint, vec3(.3, .59, .11))), uTint, .76) * .82; k *= red > 0. ? mix(vec3(1.), vec3(1.09, .74, .68), min(red, 1.)) : mix(vec3(1.), vec3(.93, 1.02, .98), min(-red, 1.)); /* blood under the skin, or a cool vein */
      k = mix(k, k * vec3(1.02, .95, .92) + vec3(.045, .034, .028), palm); k = mix(k, k * .62 + vec3(.29, .2, .17), nail);
      k *= d < 0. ? mix(vec3(1.), vec3(.44, .29, .24), min(-d * 1.1, 1.)) : 1. + d * vec3(.75, .8, .85); sheen = gl ? .3 : mix(.12 + .5 * clamp(.5 + d * 2., 0., 1.), 1.6, nail); diffuseColor.rgb = gl ? uGlove * (1. + min(d, 0.) * .35) : k; if (uOn > .5 && abs(vGl - .5) < .07) diffuseColor.rgb = uGlove * .5;`) }; ink(sm, 'skin', { ao: 'map', rim: .22, key: 'hand' });
  const skin = new THREE.SkinnedMesh(handGeo, sm); skin.frustumCulled = false; body.add(skin); skin.add(root); body.updateMatrixWorld(true); skin.bind(new THREE.Skeleton(bones));
  const grip = new THREE.Group(); group.add(grip); const cig = new THREE.Group(); { const p = fingers[1].p; cig.position.copy(p[2]).sub(p[1]).multiplyScalar(.45).add(V(0, .0105, 0)) } bones[5].add(cig);
  let arm = null, extra = null; const cur = [...POSE.relax], q = new THREE.Quaternion(), qa = new THREE.Quaternion(), X = V(1, 0, 0), Y = V(0, 1, 0);
  const h = { group, grip, cig, bones, body, wrist: wristJ, pose: 'relax', speed: 20, twitch: 0, curl: [0, 0, 0, 0, 0],
    style({ skin: sk = SKIN[1], top = 'hoodie_navy', tint, gloves, wrist }) { // tint: your own colours for the sleeve and its cuff
      u.uTint.value.set(sk); u.uOn.value = gloves ? 1 : 0; if (gloves) u.uGlove.value.set(GLOVES[gloves]);
      if (arm) { wristJ.remove(arm); arm.geometry.dispose(); arm = null } if (extra) wristJ.remove(extra); extra = null; const t = TOPS[top]; const z0 = wrist ? .066 : .05; u.uCut.value = t ? z0 + .03 : 1;
      if (t) { const [A, B] = tint || t, suit = top === 'suit', r = suit ? [[z0 + .03, .0305, B], [z0 - .006, .0305, B], [z0 - .008, .0325, B], [z0 + .012, .033, B], [z0 + .012, .036, A]] : [[z0 + .03, .0305, B], [z0 + .004, .0305, B], [z0, .0322, B], [z0 + .007, .0345, B], [z0 + .034, .0345, B], [z0 + .042, .038, A]]; for (let i = 1; i < 13; i++)r.push([z0 + .042 + i * .045, .038 + i * .0017 + (i % 2) * .0014, A]); arm = new THREE.Mesh(tube(r, 16, A, suit ? .015 : .045), top === 'jacket' ? clothM({ shininess: 30, specular: 0x443830 }) : cloth); }
      if (arm) wristJ.add(arm);
      if (wrist === 'watch') { extra = new THREE.Group(); const b = new THREE.Mesh(new THREE.TorusGeometry(.0245, .0042, 6, 18), new THREE.MeshPhongMaterial({ color: 0xe0a838, shininess: 90, specular: 0xffe8b0 })); b.scale.set(.86, 1.15, 1.8); const f = new THREE.Mesh(new THREE.CylinderGeometry(.0145, .0155, .008, 16), b.material); f.rotation.z = PI / 2; f.position.x = .023; const d = new THREE.Mesh(new THREE.CylinderGeometry(.0115, .0115, .0086, 16), new THREE.MeshPhongMaterial({ color: 0x16302c, shininess: 80, specular: 0xffffff })); d.rotation.z = PI / 2; d.position.x = .0235; extra.add(b, f, d); extra.position.z = .036 }
      if (wrist === 'bands') { extra = new THREE.Group();[0xe83860, 0x38c8e0, 0xf0d040].forEach((c, i) => { const b = new THREE.Mesh(new THREE.TorusGeometry(.0235, .0033, 6, 16), new THREE.MeshPhongMaterial({ color: c })); b.scale.set(.88, 1.16, 1); b.rotation.x = (i - 1) * .12; b.position.z = .024 + i * .0085; extra.add(b) }) }
      if (extra) wristJ.add(extra);
    },
    update(dt, snapNow) {
      const p = POSE[h.pose] || POSE.relax, C = h.curl, k = f => snapNow ? 1 : 1 - Math.exp(-h.speed * f * dt); // a hand closes from the little finger and opens from the first
      for (let i = 0; i < p.length; i++) { const f = i < 12 ? i / 3 | 0 : 1.5, e = p[i] - cur[i]; cur[i] += e * k(e > 0 ? .78 + f * .16 : 1.24 - f * .14) }
      for (let f = 0; f < 4; f++) { const b = 1 + f * 3; bones[b].quaternion.setFromAxisAngle(Y, cur[f * 3] + C[f] * .6 + (f === 0 ? h.twitch * .3 : 0)).multiply(q.setFromAxisAngle(X, -fingers[f].fan * cur[12])); bones[b + 1].quaternion.setFromAxisAngle(axes[f][1], cur[f * 3 + 1] + C[f] + (f === 0 ? h.twitch * .5 : 0)); bones[b + 2].quaternion.setFromAxisAngle(axes[f][2], cur[f * 3 + 2] + C[f] * .5) }
      bones[13].rotation.set(cur[13], cur[14], cur[15]); bones[14].quaternion.copy(qa.setFromAxisAngle(thumbAxis, cur[16] + C[4])); bones[15].quaternion.copy(q.setFromAxisAngle(thumbAxis, cur[17]));
    } };
  h.style({}); h.update(0, true); return h;
}
