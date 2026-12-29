// Renderer, pixel textures, sky and day cycle, and streaming of the endless world.
import * as THREE from '../lib/three.module.min.js';
import { T, PI, sin, cos, abs, min, max, floor, ceil, sqrt, hypot, sign, clamp, mix, smooth, rng, hash, setSeed, strSeed, hAt, topOf, cityField, peakField, CS, CN, CC, L } from './util.js';
import { glowAt } from './sites.js'; import { opt, G } from './state.js'; import * as lamps from './lamps.js'; import { tiles, S as TS, N as TN } from './paint.js';
export { THREE };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), powerPreference: 'high-performance', antialias: false, stencil: false });
renderer.autoClear = false; renderer.info.autoReset = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
/* light falls off smoothly, a little fuller than in life so shaded sides stay readable. The steps in it come from the few colours of the finished picture (post) */
{ const C = THREE.ShaderChunk, band = '\n#ifndef NOCEL\ndotNL = smoothstep(0.,.86,dotNL)*.96;\n#endif\n', line = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );'; for (const k of ['lights_lambert_pars_fragment', 'lights_phong_pars_fragment']) C[k] = C[k].replace(line, line + band); C.lights_pars_begin = C.lights_pars_begin.replace('float hemiDiffuseWeight = 0.5 * dotNL + 0.5;', 'float hemiDiffuseWeight = 0.5 * dotNL + 0.5;\n#ifndef NOCEL\nhemiDiffuseWeight = .16+.84*hemiDiffuseWeight;\n#endif') }
export const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(75, 1, .08, 1200); cam.rotation.order = 'YXZ';
export const tcam = new THREE.PerspectiveCamera(75, 1, .08, 1200), lens = { cam, third: false, scene: null }; // cam is where your eyes are. lens.cam is where the picture is taken from, lens.scene what it is taken of (none: the world)
export const vmScene = new THREE.Scene(), vmCam = new THREE.PerspectiveCamera(58, 1, .01, 10);
scene.matrixWorldAutoUpdate = true; scene.fog = new THREE.Fog(0xffffff, 60, 250);
export const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), flash = new THREE.PointLight(0xffb050, 0, 24, 1.4), alarm = new THREE.PointLight(0xff2020, 0, 40, 1);
sun.castShadow = opt.shadow; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 320 }); sun.shadow.bias = -.0012; sun.shadow.normalBias = .14;
scene.add(hemi, sun, sun.target, flash, alarm);
const vHemi = new THREE.HemisphereLight(), vSun = new THREE.DirectionalLight(); export const vFlash = new THREE.PointLight(0xffa040, 0, 3, 1.2); vmScene.add(vHemi, vSun, vFlash); vFlash.position.set(.1, 0, -1); vSun.position.set(-.5, 1, .75);

export const uNight = { value: 0 }, under = { k: 0 }; // under: 1 when you are below ground
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) });
export const post = new THREE.ShaderMaterial({
  uniforms: { t: { value: rt.texture }, res: { value: new THREE.Vector2() }, rush: { value: 0 }, time: { value: 0 }, tint: { value: 0 }, pane: { value: new THREE.Vector4() }, glow: lamps.uLamp, z: { value: rt.depthTexture }, fov: { value: new THREE.Vector2(1, 1) }, ink: { value: 1 }, hi: { value: new THREE.Vector2() }, steps: { value: 32 } }, depthTest: false,
  vertexShader: 'varying vec2 v0;void main(){v0=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `varying vec2 v0;vec2 u;uniform vec2 hi;uniform sampler2D t;uniform vec2 res;uniform vec4 pane;uniform float rush,time,tint,glow,ink,steps;uniform highp sampler2D z;uniform vec2 fov;
/* one over the distance. It runs straight across every flat surface, so wherever it bends there is an edge to draw. Hands live in the first twentieth of the depth range */
float near(vec2 p){float d=texture2D(z,p).r;return d>.05?(1.-(d-.05)/.95)*12.5:(1.-d*20.)*100.;}
float lines(vec2 px){float w=1.,c=near(u);vec2 o=px*w;float a=near(u+vec2(o.x,0.)),b=near(u-vec2(o.x,0.)),e=near(u+vec2(0.,o.y)),f=near(u-vec2(0.,o.y)),m=max(c,max(max(a,b),max(e,f)));if(m<1e-6)return 0.;float p=a+b-2.*c,q=e+f-2.*c,s=max(abs(p),abs(q))/(m*w);if(s*w>.06)s=max(max(p,q),0.)/(m*w); /* an outline lies just outside a shape, so thin things keep their colour */
bool h=texture2D(z,u).r<=.05;float k=s*res.y/(2.*(h?fov.y:fov.x));if(h)return smoothstep(3.,9.,k)*.85;vec2 nq=u;if(m>c)nq=m==a?u+vec2(o.x,0.):m==b?u-vec2(o.x,0.):m==e?u+vec2(0.,o.y):u-vec2(0.,o.y);return clamp(texture2D(t,nq).a,0.,1.)*smoothstep(1.6,2.9,k)*(.55+.45*smoothstep(4.,16.,k))*mix(1.,.22,smoothstep(.04,.004,m));}
void main(){u=v0;if(hi.y>.001){float T=time;u+=hi.y*.011*vec2(sin(v0.y*8.+T*.8)+.5*sin(v0.y*17.-T*1.1),cos(v0.x*7.+T*.7)+.5*cos(v0.x*15.+T*.9));u=.5+(u-.5)*(1.-hi.y*(.035+.012*sin(T*.6)));} /* the picture breathes */
vec2 d=u-.5;vec3 c=texture2D(t,u).rgb;vec2 px=1./res;if(hi.y>.001){vec2 o=hi.y*.005*vec2(cos(time*.5),sin(time*.5));c.r=texture2D(t,u+o).r;c.b=texture2D(t,u-o).b;}
if(u.x>pane.x&&u.x<pane.z&&u.y>pane.y&&u.y<pane.w){vec2 q=(floor(u*res*.5)*2.+1.)*px;c*=0.;for(int i=0;i<9;i++)c+=min(texture2D(t,q+vec2(i%3-1,i/3-1)*3.*px).rgb,1.)*(i==4?.2:.1);}
vec3 hl=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?2.5:-2.5,(i&1)==0?2.5:-2.5)*px;hl+=max(texture2D(t,u+o).rgb-.85,0.);}for(int i=0;i<4;i++){vec2 o=vec2(i<2?0.:i==2?6.:-6.,i==0?6.:i==1?-6.:0.)*px;hl+=max(texture2D(t,u+o).rgb-.8,0.)*.7*glow;}c+=hl*.16;
float ang=floor(atan(d.y,d.x)*26.);float n=fract(sin(ang*91.7+floor(time*14.)*7.3)*4375.5);c+=rush*smoothstep(.36,.75,length(d))*step(.86,n)*.35;
c=pow(clamp(c,0.,1.),vec3(1./2.2));if(ink>.5)c*=1.-.15*lines(px); /* one dot of its own colour, darker, where a shape ends. No drawn line */
if(texture2D(z,u).r>.05)c+=c*(1.-c)*.34; /* shade stays light and readable, as painted backgrounds do */
c=mix(c,c*vec3(1.03,1.,.93)+vec3(.012,.006,0.),.8);c*=1.-dot(d,d)*.26;if(hi.y>.001){float a=hi.y*(sin(time*.35)*1.1+length(d)*2.4*sin(time*.23)+sin(u.y*5.+time*.5)*.5);vec3 k=vec3(.57735);c=c*cos(a)+cross(k,c)*sin(a)+k*dot(k,c)*(1.-cos(a));float g=dot(c,vec3(.3,.59,.11));c=max(mix(vec3(g),c,1.+hi.y*.5),0.);} /* colours wander slowly round the wheel */
if(hi.x>.001){c=mix(c,c*vec3(1.08,1.05,.8)+vec3(.03,.035,.0),hi.x*.8);c*=1.-hi.x*dot(d,d)*.5;}c+=tint*vec3(.25,.02,.02);{ivec2 b=ivec2(gl_FragCoord.xy)&3;int e=b.x^b.y;float m=(float((e&1)*8+(b.y&1)*4+(e>>1)*2+(b.y>>1))+.5)/16.-.5;c=floor(c*steps+.5+m*.5)/steps;}gl_FragColor=vec4(c,1.);}` /* few tones, mixed in a fixed grid of dots */ });
/* puts the picture on the screen. Its dots become squares of k by k, all the same size and never blurred. Only at full detail (k 1) are edges smoothed (FXAA) */
const flat = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), aaScene = new THREE.Scene(), aa = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: flat.texture }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `varying vec2 u;uniform sampler2D t;uniform vec2 px;uniform int k;float lu(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){if(k>1){gl_FragColor=texelFetch(t,min(ivec2(gl_FragCoord.xy)/k,textureSize(t,0)-1),0);return;}vec3 m=texture2D(t,u).rgb;float M=lu(m),a=lu(texture2D(t,u+vec2(-1.,-1.)*px).rgb),b=lu(texture2D(t,u+vec2(1.,-1.)*px).rgb),c=lu(texture2D(t,u+vec2(-1.,1.)*px).rgb),d=lu(texture2D(t,u+px).rgb),lo=min(M,min(min(a,b),min(c,d))),hi=max(M,max(max(a,b),max(c,d)));if(hi-lo<max(.04,hi*.1)){gl_FragColor=vec4(m,1.);return;}
vec2 v=vec2(-((a+b)-(c+d)),(a+c)-(b+d));v=clamp(v/(min(abs(v.x),abs(v.y))+max((a+b+c+d)*.03,.008)),-6.,6.)*px;vec3 A=.5*(texture2D(t,u+v*(1./3.-.5)).rgb+texture2D(t,u+v*(2./3.-.5)).rgb),B=A*.5+.25*(texture2D(t,u-v*.5).rgb+texture2D(t,u+v*.5).rgb);float l=lu(B);gl_FragColor=vec4(l<lo||l>hi?A:B,1.);}` })); aa.frustumCulled = false; aaScene.add(aa);
const tan = Math.tan, postScene = new THREE.Scene(), postCam = new THREE.Camera(), pq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post); pq.frustumCulled = false; postScene.add(pq);
export function resize() { const w = innerWidth || 1, h = innerHeight || 1, pr = min(devicePixelRatio, 2), H = Math.round(h * pr), k = opt.res > 1000 ? 1 : max(1, Math.round(H / opt.res)), rh = k > 1 ? ceil(H / k) : min(1080, H), rw = k > 1 ? ceil(Math.round(w * pr) / k) : max(2, Math.round(rh * w / h)); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); aa.material.uniforms.k.value = k; post.uniforms.steps.value = k > 1 ? 32 : 64; rt.setSize(rw, rh); flat.setSize(rw, rh); aa.material.uniforms.px.value.set(1 / rw, 1 / rh); post.uniforms.res.value.set(rw, rh); lamps.halos.material.uniforms.h.value = rh; cam.aspect = vmCam.aspect = w / h; vmCam.updateProjectionMatrix() }
addEventListener('resize', resize);

/* ---------- the drawn tiles, in one array texture ---------- */
export function makeTextures() { const t = new THREE.DataArrayTexture(tiles(), TS, TS, TN); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = min(8, renderer.capabilities.getMaxAnisotropy()); t.generateMipmaps = true; t.onUpdate = () => { t.image.data = null }; t.needsUpdate = true; uTex.value = t }
const uTex = { value: null };
const worldMaterial = (side, set) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, side, shadowSide: THREE.DoubleSide });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { uTex, uNight }, lamps.lampUniforms(set));
    s.vertexShader = lamps.chunkVertex.head + 'attribute vec2 tuv;attribute vec4 lay;varying vec2 vT;varying vec3 vL;\n' + s.vertexShader.replace('#include <color_vertex>', 'vColor=vec4(color.rgb*color.rgb,1.);').replace('#include <project_vertex>', '#include <project_vertex>\nvT=tuv;vL=vec3(lay.x,lay.yz/255.);' + lamps.chunkVertex.body);
    s.fragmentShader = lamps.chunkFragment.head + 'uniform sampler2DArray uTex;uniform float uNight;varying vec2 vT;varying vec3 vL;\n' + s.fragmentShader
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a=ly>13.5&&ly<14.5?.1:ly>.5&&ly<1.5?.25:1.;') // how strongly this is outlined: grass hardly
      .replace('#include <map_fragment>', `float ly=floor(vL.x+.5);vec3 tnt=vColor.rgb;if(vL.y+vL.z>.0){float r=lnoise(vLP.xz*1.3+vLP.y)*.75+lnoise(vLP.xz*4.1-vLP.y*2.)*.25-.5;if(vL.z+r*.5>.5){ly=10.;tnt=vec3(.86,.9,.97);}else if(vL.y+r*.45>.5){ly=2.;tnt=vec3(.44,.38,.36);}}
vec4 tx=texture(uTex,vec3(vT,ly));if(tx.a<.25)discard;diffuseColor.rgb*=tx.rgb*tnt;`).replace('#include <color_fragment>', '')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif(ly>13.5&&ly<14.5)normal=normalize(vNormal);')
      .replace('#include <emissivemap_fragment>', `float em=1.-smoothstep(.55,.95,tx.a);if(ly>14.5&&ly<16.5)totalEmissiveRadiance+=vColor.rgb*tx.rgb*.95;else if(ly>18.5)totalEmissiveRadiance+=tx.rgb*uNight*.16;else if(ly>4.5&&ly<12.5){vec2 k=floor(vT*vec2(ly>10.?4.:2.,1.));float r=fract(sin(dot(k,vec2(12.98,78.23)))*43758.5);totalEmissiveRadiance+=em*uNight*step(ly>10.?.66:.52,r)*(ly>10.?.5:1.)*(r>.9?vec3(.5,.66,.85):r>.86?vec3(.16,.78,.72):r>.83?vec3(.95,.26,.5):vec3(1.,.5,.17));}\n${lamps.chunkFragment.body}`) }; return m };
scene.add(lamps.halos);

/* ---------- sky and day cycle ---------- */
export const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 24, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, s: { value: new THREE.Color() }, d: { value: V() }, n: uNight, t: { value: 0 } },
  vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 p;uniform vec3 a,b,s,d;uniform float n,t;float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5);}float ns(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 q){return ns(q)*.55+ns(q*2.3+3.)*.28+ns(q*5.1+9.)*.17;}
void main(){vec3 r=normalize(p);float y=max(r.y,0.);vec3 c=mix(b,a,smoothstep(0.,.75,pow(y,.6)));float g=dot(r,d),N=min(n,1.);c+=s*pow(max(g,0.),10.)*.12;c=mix(c,s*1.4,smoothstep(.9962,.9968,g));
/* heaped clouds in two flat tones: the lit top, and a shaded foot found by looking a little further from the sun */
vec2 q=r.xz/(y+.16)*1.5+t*.006,v=normalize(d.xz+1e-3)*.16;float f=fb(q),e=fb(q-v),h1=smoothstep(.02,.16,y),k=smoothstep(.53,.548,f)*h1;vec3 lt=mix(mix(vec3(1.),s,.35),a*2.2+vec3(.05,.04,.1),N),sh=mix(mix(b,a,.45)*1.02,a*1.4+vec3(.02,.01,.05),N);c=mix(c,mix(lt,sh,smoothstep(.0,.03,e-f+.035)*.85),k*.93);
float w=smoothstep(.62,.64,ns(vec2(r.x*3.+r.z*2.,y*34.)+t*.01))*smoothstep(.03,.08,y)*smoothstep(.3,.12,y);c=mix(c,lt,w*.35*(1.-k));
if(n>.7&&y>.05){vec2 z=r.xz/(y+.3)*60.,m=floor(z);float o=h(m);c+=step(.985,o)*(1.-k)*(n-.6)*1.7*smoothstep(.22,.05,length(fract(z)-.5));}gl_FragColor=vec4(c,1.);}` }));
sky.onBeforeRender = () => renderer.getContext().depthRange(.05, 1); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
const DAY = [ // t is the point in the cycle, 0 to 1
  { t: 0, top: 0x7ba6b6, hor: 0xefd6b8, sun: 0xffe4c0, si: 2, amb: 1.65, sky: 0xc2cede, gr: 0x9c8678, dir: [.75, .42, .3], n: .15 },
  { t: .2, top: 0x5c9cba, hor: 0xe2e2cc, sun: 0xfff2da, si: 2.15, amb: 1.71, sky: 0xc2cee4, gr: 0xa08e82, dir: [.45, .85, .3], n: 0 },
  { t: .4, top: 0x7a98ac, hor: 0xf2ce96, sun: 0xffdc9e, si: 2.1, amb: 1.65, sky: 0xc6bad0, gr: 0x9c7e6e, dir: [-.5, .6, .35], n: .1 },
  { t: .5, top: 0x6e5c8a, hor: 0xf29868, sun: 0xffa264, si: 2, amb: 1.59, sky: 0xb296c0, gr: 0x865e5e, dir: [-.75, .34, .35], n: .7 },
  { t: .6, top: 0x1a2254, hor: 0x74487a, sun: 0xa8aef4, si: .95, amb: 1.46, sky: 0x7c80c0, gr: 0x504064, dir: [-.5, .5, .4], n: 1.15 },
  { t: .88, top: 0x101a42, hor: 0x36467a, sun: 0x9cbaff, si: 1.1, amb: 1.46, sky: 0x6e8ccc, gr: 0x443c5c, dir: [.4, .7, .3], n: 1.25 }];
const cA = new THREE.Color(), cB = new THREE.Color(), lc = (o, a, b, k) => o.copy(cA.set(a).lerp(cB.set(b), k));
export const DAYLEN = 900; export let clock = .02; export const setClock = t => { clock = ((t % 1) + 1) % 1 };
export function daylight() {
  const n = DAY.length; let i = n - 1; for (let j = 0; j < n; j++)if (clock >= DAY[j].t) i = j; const A = DAY[i], B = DAY[(i + 1) % n], span = ((B.t - A.t) + 1) % 1, k = clamp((clock - A.t) / span, 0, 1), u = sky.material.uniforms, m = q => mix(A[q], B[q], k);
  lc(u.a.value, A.top, B.top, k); lc(u.b.value, A.hor, B.hor, k); lc(u.s.value, A.sun, B.sun, k); lc(scene.fog.color, A.hor, B.hor, k); lc(sun.color, A.sun, B.sun, k); lc(hemi.color, A.sky, B.sky, k); lc(hemi.groundColor, A.gr, B.gr, k);
  const U = under.k, gw = glowAt(cam.position.x, cam.position.z) * (1 - U), N = mix(m('n'), 1.3, U); lamps.night(N); const town = smooth(.4, .62, max(cityField(cam.position.x, cam.position.z))) * lamps.uLamp.value; u.b.value.lerp(cA.set(0x7a3a5e), town * .42); if (gw > 0) u.b.value.lerp(cA.set(N > .6 ? 0x3a3f8a : 0x9ab8d0), gw * .6); if (U > 0) u.b.value.lerp(cA.set(0x081018), U); /* mist among the mushrooms, darkness underground */ scene.fog.color.copy(u.b.value); lamps.uHaze.value.copy(u.b.value);
  sun.intensity = m('si') * (1 - U); hemi.intensity = m('amb') * mix(1, .3, U); uNight.value = N; u.d.value.set(mix(A.dir[0], B.dir[0], k), mix(A.dir[1], B.dir[1], k), mix(A.dir[2], B.dir[2], k)).normalize();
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
const wireMat = new THREE.LineBasicMaterial({ color: 0x2a2230 }); // power lines are drawn as lines too, so they never break up far away
function install(k) { const id = key(k.cx, k.cz); pending.delete(id); if (chunks.has(id)) return; k.lp = lamps.lampSet(); k.mesh = k.main && mesh(k.main, worldMaterial(THREE.FrontSide, k.lp), k); k.det = k.detail && mesh(k.detail, worldMaterial(THREE.DoubleSide, k.lp), k); k.main = k.detail = null; if (k.wires?.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(k.wires, 3)); g.computeBoundingSphere(); k.lines = new THREE.LineSegments(g, wireMat); scene.add(k.lines); k.wires = null } chunks.set(id, k); const at = (x, z) => chunks.get(key(x, z)); for (let j = -1; j <= 1; j++)for (let i = -1; i <= 1; i++) { const q = at(k.cx + i, k.cz + j); if (q) lamps.gather(q, at) } haloAt = ''; for (const f of hooks.add) f(k) }
function remove(k) { if (k.lines) { scene.remove(k.lines); k.lines.geometry.dispose() } for (const m of [k.mesh, k.det]) if (m) { scene.remove(m); m.geometry.dispose(); m.material.dispose() } for (const f of hooks.drop) f(k); chunks.delete(key(k.cx, k.cz)) }
export function stream(px, pz) {
  const cx = floor(px / CS), cz = floor(pz / CS), c = key(cx, cz), r = ceil(opt.view / CS), all = !G.loaded; if (haloAt !== c) { haloAt = c; lamps.placeHalos(chunks, cx, cz) }
  for (let i = 0; arrivals.length && (all || i < (arrivals.length > 5 ? 2 : 1)); i++) install(arrivals.shift());
  if (c + r !== lastC) { lastC = c + r; order = []; for (let j = -r; j <= r; j++)for (let i = -r; i <= r; i++) { const d = i * i + j * j; if (d <= (r + .3) ** 2 && !chunks.has(key(cx + i, cz + j))) order.push([cx + i, cz + j, d]) } order.sort((a, b) => b[2] - a[2]); for (const k of [...chunks.values()]) if (hypot(k.cx - cx, k.cz - cz) > r + 1.6) remove(k) }
  for (const w of workers) while (w.busy < 2 && order.length) { const [x, z] = order.pop(), id = key(x, z); if (chunks.has(id) || pending.has(id)) continue; pending.add(id); w.busy++; w.postMessage({ cx: x, cz: z, world: worldId }) }
  for (const k of chunks.values()) { const d = hypot(k.cx * CS + 32 - px, k.cz * CS + 32 - pz); if (k.det) k.det.visible = d < 135; if (k.mesh) k.mesh.castShadow = d < 125 }
}
export const readyAround = (px, pz, r) => { const cx = floor(px / CS), cz = floor(pz / CS); let n = 0, t = 0; for (let j = -r; j <= r; j++)for (let i = -r; i <= r; i++) { t++; if (chunks.has(key(cx + i, cz + j))) n++ } return n / t };
/* a lamp that somebody puts down, such as a campfire. Returns what takes it away again */
export function addLamp(l, s = 0) { const cx = floor(l.x / CS), cz = floor(l.z / CS), at = (x, z) => chunks.get(key(x, z)), k = at(cx, cz), h = { x: l.x, y: l.y, z: l.z, c: l.c, s }, fresh = () => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = at(cx + i, cz + j); if (q) lamps.gather(q, at) } haloAt = '' }; if (!k) return () => { }; k.lamps.push(l); if (s) k.halos.push(h); fresh(); return () => { let i = k.lamps.indexOf(l); if (i >= 0) k.lamps.splice(i, 1); i = k.halos.indexOf(h); if (i >= 0) k.halos.splice(i, 1); fresh() } }
export function resetWorld(seed) { worldId++; for (const k of [...chunks.values()]) remove(k); pending.clear(); arrivals.length = 0; order = []; lastC = ''; dyn.length = 0; G.seed = seed; const s = strSeed(seed); setSeed(s); for (const w of workers) w.postMessage({ seed: s }) }
/* nearest place of each kind to the origin */
export function findStart(kind) {
  if (kind === 'mushrooms') for (let i = 0; i < 20000; i++) { const a = i * 2.4, r = sqrt(i) * 90, x = floor(cos(a) * r / CS) * CS + 32, z = floor(sin(a) * r / CS) * CS + 32; if ([-64, 0, 64].every(u => glowAt(x + u, z) > .8 && glowAt(x, z + u) > .8)) return [x, z] }
  for (let i = 0; i < 6000; i++) { const a = i * 2.4, r = sqrt(i) * 34, cx = floor(cos(a) * r / CS), cz = floor(sin(a) * r / CS), x = cx * CS, z = cz * CS, c = max(cityField(x + 32, z + 32)), p = peakField(x + 32, z + 32); const q = [0, 64].every(u => [0, 64].every(v => cityField(x + u, z + v) > .61)); if (kind === 'city' ? q : c < .36 && (kind === 'mountains' ? p > .64 : p < .36)) return kind === 'city' ? [x, z] : [x + 32, z + 32] } return [0, 0];
}

/* ---------- queries ---------- */
export function terrain(x, z, out) {
  const cx = floor(x / CS), cz = floor(z / CS), c = chunks.get(key(cx, cz)); if (c ? c.city : false) { if (out) out.set(0, 1, 0); return 0 } if (c?.hole) for (const q of c.hole) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) { if (out) out.set(0, 1, 0); return q.y }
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
  renderer.info.reset(); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(lens.scene || scene, lens.cam); if (hands && !lens.third && !lens.scene) { renderer.shadowMap.needsUpdate = false; renderer.getContext().depthRange(0, .05); renderer.render(vmScene, vmCam) } renderer.getContext().depthRange(0, 1); post.uniforms.fov.value.set(tan(lens.cam.fov * PI / 360), tan(vmCam.fov * PI / 360)); renderer.setRenderTarget(flat); renderer.render(postScene, postCam); renderer.setRenderTarget(null); renderer.render(aaScene, postCam);
}
export const tick = dt => { clock = (clock + dt / DAYLEN) % 1; daylight() };
