// The guns and the first two knives, built from simple bevelled plates and cylinders. Profiles are drawn as [forward, up].
// One pixel is about 1.3 mm at arm's length, so nothing here is thinner than about 4 mm.
import { THREE, V } from './world.js';
import { T, PI, sin, cos, min, floor, clamp } from './util.js'; import { ink } from './ink.js'; import { PATTERNS, pattern } from './finish.js';
const M = (c, o = {}) => ink(new THREE.MeshPhongMaterial({ color: c, flatShading: !!o.f, shininess: o.s ?? 8, specular: o.sp ?? 0x111111, vertexColors: !!o.v, side: o.d ? THREE.DoubleSide : THREE.FrontSide }), o.t);
export const mats = { steel: M(0xb8c0cc, { s: 80, sp: 0xffffff }), steel2: M(0x7c8492, { s: 60, sp: 0xb0b8c8 }), edge: M(0xf2f5fc, { s: 120, sp: 0xffffff }), gun: M(0x5c6184, { s: 40, sp: 0x808898 }), dark: M(0x3a3c56, { s: 50, sp: 0x888898 }), black: M(0x22222e, { s: 30, sp: 0x555555 }), wood: M(0x8a5030, { s: 26, sp: 0x443322 }), wood2: M(0x5a3220, { s: 20, sp: 0x332211 }), red: M(0xc8202f, { s: 40, sp: 0x884444 }), gold: M(0xe8b040, { s: 90, sp: 0xffe8b0 }), gold2: M(0xb07c2c, { s: 70, sp: 0xd8b070 }), white: M(0xf2ede2), tan: M(0xd89048), ash: M(0x8a8684), pink: M(0xf078a8, { s: 60, sp: 0xffd0e0 }), pink2: M(0xb84c80, { s: 50, sp: 0xd090b0 }), green: M(0x58c060, { s: 40, sp: 0x88aa88 }), voidc: M(0x4a2c88, { s: 90, sp: 0xc080ff }), void2: M(0x2c1a58, { s: 70, sp: 0x8050c0 }), fade: M(0xffffff, { s: 60, sp: 0x484850, v: 1 }), cash: M(0x78a870), olive: M(0x6a7448, { s: 24, sp: 0x333322 }) };
export const grp = (...c) => { const g = new THREE.Group(); c.forEach(x => g.add(x)); return g }, at = (e, x, y, z, a = 0, b = 0, c = 0) => { e.position.set(x, y, z); e.rotation.set(a, b, c); return e };
export const cy = (r0, r1, h, n, m, x = 0, y = 0, z = 0, a = 0, b = 0, c = 0) => at(new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), mats[m] || m), x, y, z, a, b, c);
/* a side profile in (forward, up) with bevelled edges, turned so its plane is Y/Z */
export function plate(pts, t, m, o = {}) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), b = o.b ?? min(.004, t * .3), g = new THREE.ExtrudeGeometry(s, { depth: t - b * 2, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 6 }); g.translate(0, 0, -(t - b * 2) / 2);
  if (o.grad) { const [lo, hi, ...cs] = o.grad, p = g.attributes.position, c = [], a = new THREE.Color; for (let i = 0; i < p.count; i++) { const q = clamp((p.getY(i) - lo) / (hi - lo), 0, 1) * (cs.length - 1), j = min(cs.length - 2, floor(q)); a.set(cs[j]).lerp(new THREE.Color(cs[j + 1]), q - j); c.push(a.r, a.g, a.b) } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)) } g.rotateY(PI / 2); g.computeVertexNormals(); return new THREE.Mesh(g, mats[m] || m);
}
/* a box from back to front, bottom to top, centred at x */
export const bx = (f0, u0, f1, u1, w, m, x = 0) => at(new THREE.Mesh(new THREE.BoxGeometry(w, u1 - u0, f1 - f0), mats[m] || m), x, (u0 + u1) / 2, -(f0 + f1) / 2);
export const along = (r0, r1, f0, f1, u, n, m, x = 0) => cy(r1, r0, f1 - f0, n, m, x, u, -(f0 + f1) / 2, -PI / 2); // a barrel-like part lying forward
export const pin = (r, w, f, u, m, x = 0, n = 10) => cy(r, r, w, n, m, x, u, -f, 0, 0, PI / 2); // a round part facing sideways
export const loop = (r, t, f, u, m, sx = 1, sy = 1, arc = T, turn = 0) => { const e = at(new THREE.Mesh(new THREE.TorusGeometry(r, t, 6, 18, arc), mats[m]), 0, u, -f, 0, PI / 2, turn), g = grp(e); e.geometry.rotateZ(turn); e.rotation.z = 0; e.scale.set(sx, sy, 1); return g };
/* finishes: the colours of the blade from root to tip, or a painted pattern, and what the handle is made of (none: the knife's own) */
export const FIN = { nova: [[0x40e8f0, 0xf0ffff, 0xb070ff], 'white'], plain: [[0xc4ccdc, 0xa2acc2, 0x8a94ae]], night: [[0x5a5e78, 0x3a3c52, 0x282a3c], 'black'], fade: [[0xffd23a, 0xff7a3a, 0xf0409a, 0x8a4cff, 0x46a8ff], 'black'], crimson: [[0xff5040, 0xb01828, 0x500810], 'dark'], gold: [[0xfff0a0, 0xe8a830, 0xb07018], 'wood'], void: [[0xe0a0ff, 0x6030c0, 0x140828], 'voidc'], steel: [[0xe8eef8, 0x9fd8ff, 0x4c78ff, 0x2c2c80], 'red'], toxic: [[0xe8ffb0, 0x68e048, 0x107838], 'green'], tiger: [0, 'black'], nebula: [0, 'black'], aurora: [0, 'black'], marble: [0, 'black'], blossom: [0, 'pink'] };
/* [blade material, its plate options, handle material] for a blade running from lo to hi */
export function finish(f, lo, hi, own = 'black') { const [cs, h] = FIN[f] || []; if (!PATTERNS.includes(f)) return ['fade', { grad: [lo, hi, ...cs] }, h || own]; const k = 'p_' + f; if (!mats[k]) { mats[k] = M(0xffffff, { s: 60, sp: 0x484850 }); mats[k].map = pattern(f) } return [k, {}, h || own] }

export const WEAPONS = {
  // ring, grooved scales over a full steel tang, bolster, hooked blade with a bright ground edge
  karambit(f = 'fade') { // held blade-down with the first finger through the ring: three grooves for the other fingers, then the guard
    const y = d => d + .04, [m, o, h] = finish(f, y(-.314), y(-.14)), hd = [[.010, -.019], [-.012, -.019], [-.022, -.036], [-.0255, -.062], [-.0235, -.096], [.012, -.096], [.0155, -.088], [.0105, -.081], [.0062, -.0735], [.0062, -.0665], [.0125, -.0595], [.0128, -.0565], [.0062, -.0515], [.0056, -.0445], [.0118, -.0385], [.0122, -.0355], [.0058, -.0305], [.005, -.025]];
    return grp(plate(hd, .0215, h, { b: .006 }), plate(hd.map(([x, y]) => [x + (x > 0 ? .0012 : -.0026), y]), .0075, 'steel', { b: .001 }),
      plate([[-.027, y(-.131)], [-.027, y(-.146)], [.017, y(-.146)], [.017, y(-.131)]], .019, 'steel2', { b: .003 }),
      plate([[-.026, -.14], [-.034, -.172], [-.032, -.208], [-.018, -.245], [.008, -.278], [.045, -.303], [.104, -.316], [.07, -.279], [.045, -.245], [.027, -.209], [.016, -.17], [.014, -.14]].map(([a, b]) => [a, y(b)]), .009, m, { b: .003, ...o }),
      plate([[.014, -.147], [.0165, -.17], [.0275, -.209], [.0455, -.245], [.0705, -.279], [.104, -.316], [.058, -.284], [.031, -.248], [.0145, -.211], [.005, -.172], [.004, -.147]].map(([a, b]) => [a, y(b)]), .0098, 'edge', { b: .001 }),
      pin(.005, .023, -.008, -.036, 'steel'), pin(.005, .023, -.008, -.08, 'steel'), loop(.0232, .0062, 0, 0, 'steel'));
  },
  // two channel handles with long windows, brass pivots, a latch, and a clip-point blade with a dark fuller
  butterfly(f = 'steel') {
    const [bm, o, m] = finish(f, -.01, .2, 'red'), h = latch => { const g = grp(plate([[-.0115, .008], [.0115, .008], [.013, -.012], [.0105, -.05], [.0105, -.12], [.0135, -.152], [.0095, -.168], [-.0095, -.168], [-.0135, -.152], [-.0105, -.12], [-.0105, -.05], [-.013, -.012]], .015, m, { b: .004 })); for (const y of [-.034, -.075, -.116]) g.add(plate([[-.0045, y - .013], [.0045, y - .013], [.0045, y + .013], [-.0045, y + .013]], .0162, 'black', { b: .001 })); g.add(pin(.0062, .0185, 0, -.002, 'gold')); if (latch) g.add(plate([[-.004, -.166], [.004, -.166], [.004, -.182], [-.022, -.182], [-.022, -.174], [-.004, -.174]], .007, 'steel', { b: .001 })); return g }, a = h(true), b = h(false);
    const bl = grp(plate([[-.012, -.01], [.012, -.01], [.0125, .014], [.0165, .022], [.0165, .1], [.013, .14], [.002, .176], [-.0145, .204], [-.0135, .15], [-.0125, .1]], .0085, bm, { b: .0025, ...o }), plate([[.0165, .024], [.0168, .1], [.0133, .14], [.0023, .176], [-.0145, .204], [-.004, .17], [.0055, .137], [.0085, .1], [.0085, .024]], .0092, 'edge', { b: .001 }), plate([[-.006, .026], [-.0005, .026], [-.0005, .118], [-.006, .13]], .0094, 'steel2', { b: .0005 }));
    a.position.z = .0142; b.position.z = -.0142; const B = grp(bl), N = grp(b), g = grp(a, B, N); g.parts = (p, q) => { B.rotation.x = p; N.rotation.x = q }; return g;
  },
  // open frame with a fluted cylinder you can see through, ribbed barrel, red front sight, plow grip
  revolver(f) {
    const G = f === 'gold', s = G ? 'gold' : 'steel', s2 = G ? 'gold2' : 'steel2', w = G ? 'white' : 'wood', dg = grp(along(.0255, .0255, -.03, .03, 0, 18, s)); for (let i = 0; i < 6; i++) { const a = i / 6 * T, b = a + T / 12; dg.add(along(.0062, .0062, .024, .0308, sin(a) * .0158, 8, 'black', cos(a) * .0158), along(.0066, .0066, -.0312, -.02, sin(a) * .0158, 8, 'gold', cos(a) * .0158), along(.006, .006, -.004, .0304, sin(b) * .0262, 8, 'dark', cos(b) * .0262)) } dg.position.y = .012; const sw = grp(dg); sw.position.set(0, .05, -.081);
    const rib = [0, 1, 2, 3].map(i => bx(.137 + i * .042, .092, .137 + i * .042 + .031, .1045, .0085, s2));
    const g = grp(plate([[-.036, .066], [-.03, .044], [-.008, .02], [.046, .02], [.046, .1], [-.008, .1], [-.028, .09]], .025, s, { b: .005 }), plate([[.04, .089], [.13, .089], [.13, .101], [.04, .101]], .017, s, { b: .003 }), plate([[.04, .02], [.118, .02], [.128, .03], [.128, .036], [.04, .034]], .017, s, { b: .003 }), plate([[.114, .024], [.138, .034], [.138, .101], [.114, .101]], .024, s2, { b: .004 }),
      along(.0142, .0142, .136, .3, .081, 10, s), ...rib, plate([[.136, .05], [.252, .054], [.268, .072], [.136, .074]], .0165, s2, { b: .004 }), along(.0168, .0168, .294, .31, .081, 10, s2), along(.0092, .0092, .3, .3112, .081, 10, 'black'),
      plate([[.27, .103], [.3, .103], [.297, .1165], [.288, .1165]], .0055, 'red', { b: .001 }), bx(.002, .1, .012, .1135, .0055, 'dark', -.0068), bx(.002, .1, .012, .1135, .0055, 'dark', .0068),
      plate([[-.014, .08], [-.014, .1], [-.032, .1075], [-.056, .105], [-.052, .096], [-.036, .092], [-.034, .078]], .0095, 'dark', { b: .002 }), pin(.0058, .0262, .012, .045, s2),
      plate([[-.034, .052], [-.012, .026], [.002, .024], [-.001, .002], [-.007, -.028], [-.019, -.058], [-.026, -.074], [-.064, -.066], [-.054, -.036], [-.043, -.004], [-.038, .026]], .029, w, { b: .0115 }), plate([[-.0245, -.071], [-.065, -.0625], [-.067, -.073], [-.029, -.082]], .028, s2, { b: .006 }), pin(.0068, .0302, -.021, .008, 'gold'),
      loop(.0235, .0036, .031, .02, s2, 1.12, 1, PI * 1.06, PI * .97), plate([[.022, .024], [.031, .024], [.036, .009], [.035, -.001], [.028, .004]], .0075, 'dark', { b: .0015 }), sw);
    g.parts = (p, q) => { sw.position.x = -p * .05; sw.rotation.z = p * .4; dg.rotation.z = q }; g.muzzle = V(0, .081, -.34); return g;
  },
  // service pistol: a slab slide that moves, open ejection port, slanted rear serrations, slim frame, checkered grip
  pistol(f) {
    const G = f === 'gold', a = G ? 'gold' : 'gun', b = G ? 'gold2' : 'dark', gp = G ? 'white' : 'black', cut = i => [[-.036 + i * .0095, .056], [-.0315 + i * .0095, .056], [-.0265 + i * .0095, .079], [-.031 + i * .0095, .079]];
    const slide = grp(plate([[-.048, .054], [-.05, .074], [-.044, .086], [.186, .086], [.196, .078], [.198, .054]], .0285, a, { b: .0062 }), ...[0, 1, 2, 3, 4].map(i => plate(cut(i), .0297, 'black', { b: .0004 })), bx(.05, .0795, .098, .0868, .0215, 'black'), bx(.053, .066, .095, .0785, .0296, 'black'), along(.0088, .0088, .055, .092, .0775, 10, 'steel'), bx(.056, .069, .07, .078, .03, 'steel2'),
      bx(-.043, .085, -.031, .0945, .021, 'black'), bx(-.0435, .094, -.0305, .0985, .0055, 'black', -.0074), bx(-.0435, .094, -.0305, .0985, .0055, 'black', .0074), plate([[.171, .085], [.187, .085], [.184, .0985], [.177, .0985]], .0055, 'red', { b: .001 }), bx(.115, .0585, .176, .0615, .0291, b));
    const mag = grp(plate([[-.044, -.071], [.003, -.081], [0, -.092], [-.05, -.081]], .027, b, { b: .003 }), plate([[-.022, -.02], [.008, -.02], [-.006, -.08], [-.034, -.07]], .017, 'steel2', { b: .003 }));
    const g = grp(slide, plate([[-.046, .054], [-.05, .046], [-.034, .034], [.1, .032], [.172, .034], [.18, .042], [.18, .054]], .0245, b, { b: .004 }), along(.0092, .0092, .18, .206, .068, 10, 'steel2'), along(.0056, .0056, .2, .2068, .068, 8, 'black'),
      plate([[-.034, .044], [.026, .04], [.021, .012], [.012, -.03], [.0, -.083], [-.041, -.073], [-.034, -.034], [-.029, .0], [-.034, .022], [-.052, .037], [-.048, .046]], .0265, b, { b: .009 }), plate([[-.022, .02], [.014, .018], [.005, -.026], [-.005, -.07], [-.034, -.063], [-.027, -.028]], .0295, gp, { b: .004 }), ...[0, 1, 2].flatMap(r => [0, 1].map(c => bx(-.018 + c * .0125 - r * .0055, .001 - r * .0195, -.0115 + c * .0125 - r * .0055, .0085 - r * .0195, .0305, b))),
      plate([[.02, .036], [.083, .036], [.085, .004], [.078, -.006], [.022, -.006], [.022, .001], [.072, .001], [.077, .008], [.076, .03], [.02, .03]], .0115, b, { b: .0012 }), plate([[.034, .034], [.043, .034], [.046, .018], [.042, .006], [.036, .012]], .0078, 'steel', { b: .0015 }),
      plate([[-.045, .066], [-.047, .083], [-.062, .09], [-.07, .084], [-.058, .074], [-.054, .06]], .0085, 'black', { b: .002 }), bx(-.03, .044, -.008, .05, .0285, 'steel2'), bx(.024, .043, .062, .0478, .0262, 'steel2'), pin(.0036, .0272, .03, .025, 'steel'), mag);
    g.parts = (p, q) => { slide.position.z = p; mag.position.set(0, -q, q * .22) }; g.muzzle = V(0, .068, -.23); return g;
  },
  // stubby two-tone body: rail, vented shroud, curved magazine, side charging handle, foregrip, short stock
  smg(f) {
    const p = f === 'pink', n = f === 'nova', b = p ? 'pink' : n ? finish('nebula')[0] : 'gun', c = p ? 'pink2' : n ? 'white' : 'dark', mag = grp(plate([[.111, .03], [.149, .03], [.153, -.03], [.166, -.085], [.18, -.122], [.143, -.135], [.127, -.09], [.113, -.03]], .021, 'steel2', { b: .005 }), plate([[.183, -.118], [.143, -.133], [.139, -.144], [.183, -.13]], .025, 'black', { b: .003 }), plate([[.128, .0], [.134, .0], [.14, -.045], [.152, -.1], [.146, -.102], [.133, -.045]], .0222, 'dark', { b: .0005 }));
    const teeth = [0, 1, 2, 3, 4, 5].map(i => bx(.024 + i * .025, .092, .037 + i * .025, .1005, .017, 'black')), vents = [0, 1, 2].map(i => plate([[.232 + i * .03, .06], [.248 + i * .03, .06], [.252 + i * .03, .072], [.236 + i * .03, .072]], .0405, 'black', { b: .001 }));
    const g = grp(plate([[-.07, .05], [-.07, .08], [-.054, .094], [.2, .094], [.216, .082], [.216, .05]], .034, b, { b: .008 }), plate([[-.064, .054], [.206, .054], [.196, .034], [.03, .021], [-.044, .024], [-.06, .036]], .03, c, { b: .005 }), ...teeth,
      along(.0195, .0195, .21, .325, .066, 10, b), ...vents, along(.0105, .0105, .32, .36, .066, 10, 'steel2'), along(.0152, .0152, .352, .385, .066, 8, 'black'), along(.008, .008, .38, .3862, .066, 8, 'dark'),
      plate([[.1, .036], [.163, .036], [.16, .01], [.106, .01]], .029, c, { b: .004 }), mag,
      plate([[-.036, .032], [.014, .028], [.006, -.006], [-.003, -.038], [-.011, -.068], [-.05, -.06], [-.043, -.03], [-.034, -.002]], .029, 'black', { b: .011 }), plate([[-.009, -.064], [-.051, -.056], [-.053, -.064], [-.012, -.075]], .028, 'gun', { b: .004 }),
      plate([[.008, -.008], [.074, -.008], [.086, .024], [.079, .026], [.069, -.001], [.008, -.001]], .011, c, { b: .001 }), plate([[.034, .026], [.043, .026], [.047, .012], [.044, .003], [.038, .008]], .0075, 'steel', { b: .0015 }),
      bx(.294, .08, .308, .102, .012, c), bx(.298, .1, .305, .1175, .0055, 'red'), bx(-.044, .092, -.026, .101, .026, c), bx(-.04, .1, -.03, .1185, .006, 'black', -.0085), bx(-.04, .1, -.03, .1185, .006, 'black', .0085),
      pin(.0052, .02, .15, .078, 'steel', -.024), pin(.0088, .012, .15, .078, 'black', -.036), pin(.0072, .034, -.012, .043, 'red', 0), bx(.06, .064, .118, .08, .0352, 'black'),
      plate([[-.062, .086], [-.078, .08], [-.078, .054], [-.062, .046]], .026, 'black', { b: .004 }), pin(.0062, .038, -.056, .07, 'steel'),
      plate([[.236, .052], [.282, .052], [.274, .022], [.276, -.03], [.268, -.046], [.246, -.046], [.24, -.03], [.243, .022]], .027, 'black', { b: .01 }));
    g.parts = q => { mag.position.y = -q * .3 }; g.muzzle = V(0, .066, -.41); g.fore = V(0, -.004, -.259); return g;
  },
  // lever-action: side-plated receiver, barrel over magazine tube with bands, grooved fore-end, big loop, cut-down stock
  shotgun(f) {
    const v = f === 'void', s = v ? 'voidc' : 'steel', s2 = v ? 'void2' : 'steel2', lev = grp(loop(.027, .0052, -.056, -.024, s2, 1.45, 1), plate([[-.006, .02], [.014, .02], [.012, .008], [-.02, .002], [-.022, .01]], .012, s2, { b: .002 })); lev.position.set(0, .012, 0); lev.children.forEach(e => e.position.y -= .012);
    const g = grp(plate([[-.054, .05], [-.044, .078], [-.024, .088], [.124, .088], [.124, .028], [.07, .015], [-.03, .017], [-.05, .032]], .034, s, { b: .006 }), plate([[-.018, .034], [.072, .034], [.1, .044], [.1, .073], [-.018, .073]], .0375, s2, { b: .002 }), pin(.0062, .0405, -.006, .054, s), pin(.0062, .0405, .088, .058, s), bx(.022, .062, .068, .078, .0385, 'black'),
      along(.0145, .0145, .12, .48, .071, 10, 'dark'), along(.0172, .0172, .466, .482, .071, 10, s2), along(.0098, .0098, .47, .4835, .071, 10, 'black'), along(.0112, .0112, .12, .43, .042, 10, 'gun'), along(.0128, .0128, .42, .436, .042, 10, s2), plate([[.396, .028], [.41, .028], [.41, .088], [.396, .088]], .031, s2, { b: .006 }), plate([[.286, .024], [.298, .024], [.298, .062], [.286, .062]], .038, s2, { b: .005 }),
      plate([[.126, .06], [.286, .06], [.286, .026], [.262, .019], [.14, .017], [.126, .024]], .042, 'wood', { b: .013 }), ...[.158, .19, .222, .254].map(q => bx(q, .03, q + .008, .046, .0426, 'wood2')),
      bx(.15, .084, .164, .0945, .02, s2), bx(.153, .093, .161, .1, .005, 'black', -.0075), bx(.153, .093, .161, .1, .005, 'black', .0075), cy(.0055, .0055, .016, 8, 'gold', 0, .091, -.458),
      plate([[-.034, .08], [-.034, .09], [-.048, .097], [-.07, .095], [-.066, .086], [-.052, .08], [-.05, .068]], .0095, 'dark', { b: .002 }),
      plate([[-.042, .066], [-.044, .024], [-.078, .006], [-.112, -.02], [-.142, -.064], [-.186, -.052], [-.178, -.012], [-.15, .02], [-.104, .046], [-.066, .062]], .033, 'wood', { b: .0125 }), plate([[-.139, -.06], [-.187, -.047], [-.191, -.059], [-.143, -.073]], .035, 'black', { b: .005 }), plate([[-.034, .02], [-.024, .02], [-.02, .006], [-.026, -.002], [-.032, .004]], .0075, 'dark', { b: .0015 }), lev);
    g.parts = p => { lev.rotation.x = p }; g.muzzle = V(0, .071, -.51); g.fore = V(0, .028, -.215); return g;
  }
};
