// Hands: a smooth mesh is grown from a distance field at load time, then skinned so every finger bends.
// Hand space is a right hand held out for a handshake: fingers -Z, thumb up +Y, palm facing -X, wrist at 0.
import { THREE, V } from './world.js';
import { T, PI, sin, cos, abs, min, max, floor, clamp, mix, smooth, sqrt, hypot } from './util.js'; import { GRIPS } from './grips.js';

const fingers = [ // knuckle, fan angle, segment lengths, radius
  { k: [.0015, .0305, -.086], fan: .1, l: [.042, .026, .021], r: .0091 },
  { k: [.004, .0102, -.0915], fan: .02, l: [.046, .029, .022], r: .0096 },
  { k: [.003, -.0105, -.087], fan: -.065, l: [.042, .027, .021], r: .009 },
  { k: [-.001, -.0295, -.078], fan: -.17, l: [.032, .021, .018], r: .0077 }];
const TD = V(-.36, .56, -.75).normalize(), TB = V(-.007, .022, -.024), TL = [.043, .032, .024], TR = [.0135, .0112, .0098, .0085];
const thumbAxis = TD.clone().cross(V(-.75, -.55, -.5)).normalize();
const prims = []; // {a,b,ra,rb,ch,sg}
fingers.forEach((f, i) => { const d = V(0, sin(f.fan), -cos(f.fan)); let p = V(...f.k); f.d = d; for (let s = 0; s < 3; s++) { const q = p.clone().addScaledVector(d, f.l[s] - (s === 2 ? f.r * .7 : 0)); prims.push({ a: p, b: q, ra: f.r * (1.04 - s * .07), rb: f.r * (.97 - s * .09), ch: i, sg: s }); p = p.clone().addScaledVector(d, f.l[s]) } });
{ let p = TB.clone(); for (let s = 0; s < 3; s++) { const q = p.clone().addScaledVector(TD, TL[s] - (s === 2 ? .006 : 0)); prims.push({ a: p, b: q, ra: TR[s], rb: TR[s + 1], ch: 4, sg: s }); p = p.clone().addScaledVector(TD, TL[s]) } }
const palm = fingers.map(f => ({ a: V(0, f.k[1] * .62, -.006), b: V(f.k[0] - .001, f.k[1] * .97, f.k[2] + .004), ra: .0145, rb: .0112 }));
palm.push({ a: V(-.007, .013, -.012), b: V(-.013, .031, -.052), ra: .0165, rb: .0125 }, { a: V(-.006, -.017, -.012), b: V(-.005, -.027, -.058), ra: .015, rb: .012 }, { a: V(0, .0085, .046), b: V(0, .009, -.01), ra: .0185, rb: .0165 }, { a: V(0, -.0085, .046), b: V(0, -.009, -.01), ra: .0185, rb: .0165 });
const cap = (c, x, y, z) => { const ax = c.a.x, ay = c.a.y, az = c.a.z, dx = c.b.x - ax, dy = c.b.y - ay, dz = c.b.z - az, t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - mix(c.ra, c.rb, t) };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25 };
function sdf(x, y, z) {
  let d = 9; for (const c of palm) d = smin(d, cap(c, x, y, z), .017); let th = 9; for (let i = 12; i < 15; i++)th = smin(th, cap(prims[i], x, y, z), .006); d = smin(d, th, .014);
  for (let f = 0; f < 4; f++) { let e = 9; for (let s = 0; s < 3; s++)e = smin(e, cap(prims[f * 3 + s], x, y, z), .004); d = smin(d, e, f ? .0065 : .008) } return d;
}
let handGeo = null;
export function buildHand() { // surface nets
  const c = .0036, lo = [-.052, -.056, -.198], hi = [.026, .094, .064], n = lo.map((a, i) => Math.ceil((hi[i] - a) / c) + 1), g = new Float32Array(n[0] * n[1] * n[2]), I = (i, j, k) => i + n[0] * (j + n[1] * k);
  for (let k = 0; k < n[2]; k++)for (let j = 0; j < n[1]; j++)for (let i = 0; i < n[0]; i++)g[I(i, j, k)] = sdf(lo[0] + i * c, lo[1] + j * c, lo[2] + k * c);
  const id = new Int32Array(g.length).fill(-1), pos = [], idx = [];
  for (let k = 0; k < n[2] - 1; k++)for (let j = 0; j < n[1] - 1; j++)for (let i = 0; i < n[0] - 1; i++) {
    let m = 0, x = 0, y = 0, z = 0; const v = q => g[I(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))];
    for (let q = 0; q < 8; q++)for (const b of [1, 2, 4]) { if (q & b) continue; const A = v(q), B = v(q | b); if ((A < 0) === (B < 0)) continue; const t = A / (A - B); x += (q & 1) + (b === 1 ? t : 0); y += (q >> 1 & 1) + (b === 2 ? t : 0); z += (q >> 2) + (b === 4 ? t : 0); m++ }
    if (m) { id[I(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / m) * c, lo[1] + (j + y / m) * c, lo[2] + (k + z / m) * c) }
  }
  const O = [[1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 1, 0, 0, 0, 1, 1, 0, 0], [0, 0, 1, 1, 0, 0, 0, 1, 0]];
  for (let k = 1; k < n[2] - 1; k++)for (let j = 1; j < n[1] - 1; j++)for (let i = 1; i < n[0] - 1; i++)for (const o of O) { const a = g[I(i, j, k)] < 0, b = g[I(i + o[0], j + o[1], k + o[2])] < 0; if (a === b) continue; const p = id[I(i, j, k)], q = id[I(i - o[3], j - o[4], k - o[5])], r = id[I(i - o[3] - o[6], j - o[4] - o[7], k - o[5] - o[8])], s = id[I(i - o[6], j - o[7], k - o[8])]; if (min(p, q, r, s) < 0) continue; a ? idx.push(p, q, r, p, r, s) : idx.push(p, r, q, p, s, r) }
  const N = pos.length / 3, nor = new Float32Array(N * 3), si = new Uint16Array(N * 4), sw = new Float32Array(N * 4), ao = new Float32Array(N), part = new Uint8Array(N), e = .002;
  for (let v = 0; v < N; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; let a = sdf(x + e, y, z) - sdf(x - e, y, z), b = sdf(x, y + e, z) - sdf(x, y - e, z), d = sdf(x, y, z + e) - sdf(x, y, z - e); const l = hypot(a, b, d) || 1; a /= l; b /= l; d /= l; nor.set([a, b, d], v * 3); ao[v] = clamp(sdf(x + a * .009, y + b * .009, z + d * .009) / .009, .25, 1);
    let bd = min(...palm.map(c => cap(c, x, y, z))) + .0015, bp = null; for (const p of prims) { const q = cap(p, x, y, z); if (q < bd) { bd = q; bp = p } }
    let A = 0, B = 0, w = 1; if (bp) { const L = bp.a.distanceTo(bp.b), t = ((x - bp.a.x) * (bp.b.x - bp.a.x) + (y - bp.a.y) * (bp.b.y - bp.a.y) + (z - bp.a.z) * (bp.b.z - bp.a.z)) / L, bone = 1 + bp.ch * 3 + bp.sg, bl = .0075; A = bone; if (t < bl) { B = bp.sg ? bone - 1 : 0; w = .5 + .5 * smooth(0, bl, t) } else if (bp.sg < 2 && t > L - bl) { B = bone + 1; w = .5 + .5 * smooth(0, bl, L - t) } part[v] = 1 + bp.sg; if (bp.sg === 2) { const u = t / L, back = bp.ch === 4 ? -(a * thumbAxis.clone().cross(TD).x + b * thumbAxis.clone().cross(TD).y + d * thumbAxis.clone().cross(TD).z) : a; if (back > .62 && u > .3 && u < 1.12) part[v] = 4 } }
    else { let kd = 9; for (const f of fingers) { const q = hypot(x - f.k[0], y - f.k[1], z - f.k[2]); kd = min(kd, q) } if (kd < .012) part[v] = 5 }
    si.set([A, B, 0, 0], v * 4); sw.set([w, 1 - w, 0, 0], v * 4);
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); G.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); G.setIndex(idx); G.userData = { ao, part }; handGeo = G; return N;
}
// poses: four fingers of three bends, how closed the fan is, then thumb x y z and its two bends
const P = (i, m, r, p, s, t) => [...i, ...m, ...r, ...p, s, ...t];
export { GRIPS };
export const POSE = {
  ...Object.fromEntries(Object.entries(GRIPS).map(([k, g]) => ['g_' + k, g.pose])),
  relax: P([.28, .42, .25], [.36, .5, .3], [.44, .56, .34], [.5, .6, .36], .45, [0, .1, 0, .15, .2]),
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
  salute: P([1.35, 1.7, 1], [.02, .04, .03], [1.38, 1.7, 1], [1.4, 1.7, 1], .8, [-.3, .75, -.5, .6, .7])
};
const SKIN = [0xf0c8a8, 0xd9a07a, 0xb87a52, 0x8a5636, 0x5c3824]; export const SKINS = SKIN;
const tube = (r, n, col, wrinkle = 0) => { // rings of [z, radius, colour]
  const p = [], c = [], ix = [], a = new THREE.Color(); r.forEach(([z, R, k], i) => { a.set(k ?? col); for (let j = 0; j <= n; j++) { const t = j / n * T, w = R * (1 + wrinkle * (sin(i * 2.4 + j / n * T * 2) * .5 + sin(i * 5.1 + t) * .5)); p.push(cos(t) * w * .93, sin(t) * w, z); const s = .82 + .18 * sin(i * 2.4 + 1.2) * (wrinkle ? 1 : 0) + (wrinkle ? 0 : .18); c.push(a.r * s, a.g * s, a.b * s) } }); for (let i = 0; i < r.length - 1; i++)for (let j = 0; j < n; j++) { const q = i * (n + 1) + j; ix.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); const N = g.attributes.normal; for (let i = 0; i < r.length; i++) { const A = i * (n + 1), B = A + n, x = N.getX(A) + N.getX(B), y = N.getY(A) + N.getY(B), z = N.getZ(A) + N.getZ(B), l = hypot(x, y, z) || 1; N.setXYZ(A, x / l, y / l, z / l); N.setXYZ(B, x / l, y / l, z / l) } return g };
const mat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 14, specular: 0x1c1816 }), cloth = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 4, specular: 0x080808, side: THREE.DoubleSide }), shiny = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0xffffff });
export const TOPS = { hoodie_navy: [0x55688c, 0x3d4c6c], hoodie_red: [0xb03038, 0x7c2028], hoodie_black: [0x34343c, 0x222228], hoodie_lilac: [0xa088c8, 0x7a649c], hoodie_green: [0x4c7850, 0x365838], jacket: [0x4a3226, 0x30201a], suit: [0x24262e, 0xf0ede4], tank: null };
export const GLOVES = { gloves_black: 0x26262c, gloves_red: 0xa82830, gloves_white: 0xe8e8e4 };

/* the live shape of a hand as capsules in world space: used to fit and to check grips */
export function capsules(h) {
  const out = [], b = h.bones; b[0].updateWorldMatrix(true, true);
  for (let f = 0; f < 5; f++)for (let s = 0; s < 3; s++) { const o = b[1 + f * 3 + s], c = prims[f * 3 + s]; out.push({ f, s, a: o.localToWorld(V()), b: o.localToWorld((f < 4 ? fingers[f].d : TD).clone().multiplyScalar(c.a.distanceTo(c.b))), ra: c.ra, rb: c.rb }) }
  for (const c of palm) out.push({ f: -1, s: 0, a: b[0].localToWorld(c.a.clone()), b: b[0].localToWorld(c.b.clone()), ra: c.ra, rb: c.rb }); return out;
}
export function makeHand(left) {
  const group = new THREE.Group(), flip = new THREE.Group(), body = new THREE.Group(); if (left) flip.scale.x = -1; group.add(flip); flip.add(body); body.position.set(.0275, 0, .075);
  const geo = handGeo.clone(); geo.userData = handGeo.userData; const root = new THREE.Bone(), bones = [root]; for (let f = 0; f < 5; f++) { let par = root, at = f < 4 ? V(...fingers[f].k) : TB; for (let s = 0; s < 3; s++) { const b = new THREE.Bone(); b.position.copy(at); par.add(b); bones.push(b); par = b; at = (f < 4 ? fingers[f].d : TD).clone().multiplyScalar(f < 4 ? fingers[f].l[s] : TL[s]) } }
  const cut = { value: 1 }, sm = mat.clone(); sm.onBeforeCompile = s => { s.uniforms.uCut = cut; s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vCut;void main() { vCut = position.z;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vCut;uniform float uCut;void main() { if (vCut > uCut) discard;') };
  const skin = new THREE.SkinnedMesh(geo, sm); skin.frustumCulled = false; body.add(skin); skin.add(root); body.updateMatrixWorld(true); skin.bind(new THREE.Skeleton(bones));
  const grip = new THREE.Group(); group.add(grip); const cig = new THREE.Group(); cig.position.copy(fingers[1].d).multiplyScalar(.019).add(V(0, .0115, 0)); bones[5].add(cig);
  const wristJ = new THREE.Group(); wristJ.position.z = .03; body.add(wristJ); let arm = null, extra = null; const cur = [...POSE.relax], q = new THREE.Quaternion(), qa = new THREE.Quaternion();
  const h = { group, grip, cig, bones, body, wrist: wristJ, pose: 'relax', speed: 20, twitch: 0,
    style({ skin: sk = 1, top = 'hoodie_navy', gloves, wrist }) {
      const c = new THREE.Color(SKIN[sk]), gl = gloves && new THREE.Color(GLOVES[gloves]), { ao, part } = geo.userData, N = ao.length, col = new Float32Array(N * 3), P = geo.attributes.position, a = new THREE.Color();
      for (let i = 0; i < N; i++) { const g = gl && (part[i] === 0 || part[i] === 5 || part[i] === 1); a.copy(g ? gl : c); if (!g) { if (part[i] === 5 || part[i] === 3) { a.r *= 1.02; a.g *= .87; a.b *= .83 } if (part[i] === 4) { a.r = a.r * .6 + .4; a.g = a.g * .7 + .2; a.b = a.b * .7 + .19 } } const s = .5 + .5 * ao[i]; col.set([a.r * s, a.g * s * (g ? 1 : .96 + .04 * ao[i]), a.b * s * (g ? 1 : .92 + .08 * ao[i])], i * 3) } geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (arm) { wristJ.remove(arm); arm.geometry.dispose() } if (extra) wristJ.remove(extra); extra = null; const t = TOPS[top]; const z0 = wrist ? .052 : .03; cut.value = t ? z0 + .017 : .06;
      if (!t) arm = new THREE.Mesh(tube([[.03, .0245], [.05, .0262], [.08, .0265], [.14, .031], [.22, .037], [.32, .04], [.45, .038], [.6, .045]], 14, SKIN[sk]), mat);
      else { const [A, B] = t, suit = top === 'suit', r = suit ? [[z0 - .006, .024, B], [z0 - .008, .0325, B], [z0 + .012, .033, B], [z0 + .012, .036, A]] : [[z0 + .006, .022, B], [z0, .031, B], [z0 + .007, .0335, B], [z0 + .034, .0335, B], [z0 + .042, .037, A]]; for (let i = 1; i < 13; i++)r.push([z0 + .042 + i * .045, .038 + i * .0017 + (i % 2) * .0014, A]); arm = new THREE.Mesh(tube(r, 16, A, suit ? .015 : .045), top === 'jacket' ? shiny.clone() : cloth); if (top === 'jacket') { arm.material.shininess = 30; arm.material.specular.set(0x443830); arm.material.side = THREE.DoubleSide } }
      wristJ.add(arm); arm.position.z = -.03;
      if (wrist === 'watch') { extra = new THREE.Group(); const b = new THREE.Mesh(new THREE.TorusGeometry(.0245, .0042, 6, 18), new THREE.MeshPhongMaterial({ color: 0xe0a838, shininess: 90, specular: 0xffe8b0 })); b.scale.set(.86, 1.15, 1.8); const f = new THREE.Mesh(new THREE.CylinderGeometry(.0145, .0155, .008, 16), b.material); f.rotation.z = PI / 2; f.position.x = .023; const d = new THREE.Mesh(new THREE.CylinderGeometry(.0115, .0115, .0086, 16), new THREE.MeshPhongMaterial({ color: 0x16302c, shininess: 80, specular: 0xffffff })); d.rotation.z = PI / 2; d.position.x = .0235; extra.add(b, f, d); extra.position.z = .034 }
      if (wrist === 'bands') { extra = new THREE.Group();[0xe83860, 0x38c8e0, 0xf0d040].forEach((c, i) => { const b = new THREE.Mesh(new THREE.TorusGeometry(.0235, .0033, 6, 16), new THREE.MeshPhongMaterial({ color: c })); b.scale.set(.88, 1.16, 1); b.rotation.x = (i - 1) * .12; b.position.z = .024 + i * .0085; extra.add(b) }) }
      if (extra) { wristJ.add(extra); extra.position.z -= .03 }
    },
    update(dt, snapNow) {
      const p = POSE[h.pose] || POSE.relax, k = snapNow ? 1 : 1 - Math.exp(-h.speed * dt); for (let i = 0; i < p.length; i++)cur[i] += (p[i] - cur[i]) * k;
      for (let f = 0; f < 4; f++) { const b = 1 + f * 3; bones[b].rotation.set(-fingers[f].fan * cur[12], cur[f * 3] + (f === 0 ? h.twitch * .3 : 0), 0, 'YXZ'); bones[b + 1].rotation.y = cur[f * 3 + 1] + (f === 0 ? h.twitch * .5 : 0); bones[b + 2].rotation.y = cur[f * 3 + 2] }
      bones[13].rotation.set(cur[13], cur[14], cur[15]); bones[14].quaternion.copy(qa.setFromAxisAngle(thumbAxis, cur[16])); bones[15].quaternion.copy(q.setFromAxisAngle(thumbAxis, cur[17]));
    } };
  h.style({}); h.update(0, true); return h;
}
