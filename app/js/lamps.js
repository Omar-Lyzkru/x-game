// Night lighting. Street lamps, signs, shop interiors and lanterns light the world around them in the shader, with no extra
// passes or shadow maps. Every chunk carries its own short list of lamps, so distant streets stay lit and nothing pops in.
import * as THREE from '../lib/three.module.min.js';
import { floor, min, max, abs, hypot, clamp, smooth, CS } from './util.js';
export const NL = 28; // most lamps that can touch one chunk
export const uLamp = { value: 0 }, uWet = { value: 0 }, uHaze = { value: new THREE.Color() };
export const lampSet = () => ({ uLP: { value: new Float32Array(NL * 4).fill(1) }, uLC: { value: new Float32Array(NL * 3) }, uLN: { value: 0 } });
const lin = new Map(), col = h => { let c = lin.get(h); if (!c) lin.set(h, c = new THREE.Color(h)); return c };
const put = (s, n, l, ox, oz, k = 1) => { const p = s.uLP.value, q = s.uLC.value, c = col(l.c), i = l.i * k; p[n * 4] = l.x - ox; p[n * 4 + 1] = l.y; p[n * 4 + 2] = l.z - oz; p[n * 4 + 3] = l.r; q[n * 3] = c.r * i; q[n * 3 + 1] = c.g * i; q[n * 3 + 2] = c.b * i };
const uniforms = 'uniform vec4 uLP[NL];uniform vec3 uLC[NL];uniform int uLN;uniform float uLamp,uWet;uniform vec3 uHaze;varying vec3 vLP,vLN,vLV;\n'.replaceAll('NL', NL);
const sum = `float lhash(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5);}
float lnoise(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(lhash(i),lhash(i+vec2(1,0)),f.x),mix(lhash(i+vec2(0,1)),lhash(i+vec2(1,1)),f.x),f.y);}
vec3 lampAt(vec3 n,float k){if(k<.01)return vec3(0.);vec3 q=vLP,s=vec3(0.);for(int i=0;i<${NL};i++){if(i>=uLN)break;vec3 d=uLP[i].xyz-q;float l=length(d)+.01,a=max(1.-l/uLP[i].w,0.);s+=uLC[i]*a*a*min(.35+l*.22,1.)*(max(dot(n,d)/l,0.)*.85+.15);}return s*k;}
vec3 lampLight(vec3 n){return lampAt(n,uLamp);}
/* damp ground: long smeared reflections, broken up by puddles */
vec3 lampShine(float wet){if(wet<.02||uLamp<.01)return vec3(0.);vec3 v=normalize(vLV);vec2 t=floor(vLP.xz*3.);vec3 h=vec3(-v.x,v.y,-v.z);h.xz+=(vec2(lhash(t),lhash(t+7.))-.5)*.03;vec2 hn=normalize(h.xz+1e-4);vec3 s=uHaze*.35;
for(int i=0;i<${NL};i++){if(i>=uLN)break;vec3 d=uLP[i].xyz-vLP;float l=length(d);float z=max(dot(hn,normalize(d.xz+1e-4)),0.);z*=z;z*=z;z*=z;z*=z;z*=z;s+=uLC[i]*z*z*z*exp(-abs(h.y-d.y/l)*4.5)*max(1.-l/(uLP[i].w*3.),0.);}
float f=1.-abs(v.y);return s*wet*(.12+.88*f*f)*uLamp;}
`;
export const chunkVertex = { head: 'varying vec3 vLP,vLN,vLV;\n', body: 'vLP=position;vLN=normal;vLV=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;' };
export const chunkFragment = { head: uniforms + sum, body: `vec3 ln=normalize(vLN);totalEmissiveRadiance+=diffuseColor.rgb*lampAt(ln,max(uLamp,vL.w*.9));/* a lamp in a room is on by day too, and lights only the room */if(uWet>0.&&ln.y>.95&&(ly==6.||ly==4.)){float pud=smoothstep(.42,.62,lnoise(vLP.xz*.42));totalEmissiveRadiance+=lampShine(uWet*(ly==6.?.3+.7*pud:.22));}` };
export const lampUniforms = set => ({ ...set, uLamp, uWet, uHaze });

/* everything that moves (cars, clerks) shares one list: the lamps nearest to you */
const near = lampSet();
export function lit(m) {
  m.onBeforeCompile = s => { Object.assign(s.uniforms, lampUniforms(near)); s.vertexShader = chunkVertex.head + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
vec4 lw=vec4(transformed,1.);vec3 ln=objectNormal;
#ifdef USE_INSTANCING
lw=instanceMatrix*lw;ln=mat3(instanceMatrix)*ln;
#endif
vLP=(modelMatrix*lw).xyz;vLN=mat3(modelMatrix)*ln;vLV=vec3(0.);`); s.fragmentShader = uniforms + sum + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*lampLight(normalize(vLN));') }; return m;
}

/* the lamps that reach into chunk k, its own first */
export function gather(k, at) {
  const X = k.cx * CS, Z = k.cz * CS, own = [...(k.lamps || [])], add = []; for (let j = -1; j <= 1; j++)for (let i = -1; i <= 1; i++) { const q = (i || j) && at(k.cx + i, k.cz + j); if (q) for (const l of q.lamps) { const d = hypot(max(X - l.x, 0, l.x - X - CS), max(Z - l.z, 0, l.z - Z - CS)); if (d < l.r) add.push([l, d]) } }
  add.sort((a, b) => a[1] - b[1]); const all = [...own, ...add.map(a => a[0])].slice(0, NL); all.forEach((l, i) => put(k.lp, i, l, X, Z)); k.lp.uLN.value = all.length;
}

/* soft glows around bulbs and lanterns: one draw call for all of them */
const MAXH = 900, hg = new THREE.BufferGeometry(), hp = new THREE.BufferAttribute(new Float32Array(MAXH * 3), 3), hc = new THREE.BufferAttribute(new Float32Array(MAXH * 4), 4); hg.setAttribute('position', hp); hg.setAttribute('glow', hc);
export const halos = new THREE.Points(hg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uLamp, h: { value: 420 }, far: { value: 200 } },
  vertexShader: 'attribute vec4 glow;uniform float h,far;varying vec3 c;void main(){vec4 m=modelViewMatrix*vec4(position,1.);float d=-m.z;m.z+=min(.5,d*.2);gl_Position=projectionMatrix*m;gl_PointSize=clamp(glow.w*h*projectionMatrix[1][1]*.5/max(d,.3),2.,h*.3);c=glow.rgb*clamp(1.-d/far,0.,1.)*smoothstep(.4,2.5,d);}',
  fragmentShader: 'uniform float uLamp;varying vec3 c;void main(){float d=max(1.-length(gl_PointCoord-.5)*2.,0.);gl_FragColor=vec4(c*d*d*uLamp*.42,1.);}' })); halos.frustumCulled = false; halos.renderOrder = 4;
export function placeHalos(chunks, cx, cz) {
  const l = []; for (const k of chunks.values()) { const d = max(abs(k.cx - cx), abs(k.cz - cz)); if (d <= 3) for (const q of k.halos) if (d <= 1 || q.s > .4) l.push([d, q, k]) } l.sort((a, b) => a[0] - b[0]);
  const ox = cx * CS, oz = cz * CS; halos.position.set(ox, 0, oz); halos.updateMatrixWorld(); let n = 0; for (const [, q] of l) { if (n >= MAXH) break; const c = col(q.c); hp.setXYZ(n, q.x - ox, q.y, q.z - oz); hc.setXYZW(n, c.r, c.g, c.b, q.s); n++ } hg.setDrawRange(0, n); hp.needsUpdate = hc.needsUpdate = true;
}

/* returns the lamplight falling on the player as [r, g, b] */
const out = [0, 0, 0]; let list = [], next = 0;
export function atPlayer(p, chunks, time, key) {
  if (time > next || time < next - 1) { next = time + .15; list = []; const cx = floor(p.x / CS), cz = floor(p.z / CS); for (let j = -1; j <= 1; j++)for (let i = -1; i <= 1; i++) { const k = chunks.get(key(cx + i, cz + j)); if (k) for (const l of k.lamps) list.push([hypot(l.x - p.x, l.y - p.y, l.z - p.z), l]) } list.sort((a, b) => a[0] - b[0]) }
  const cut = min(list[NL]?.[0] ?? 70, 70); out[0] = out[1] = out[2] = 0; let n = 0; for (const [, l] of list) { if (n >= NL) break; const d = hypot(l.x - p.x, l.y - p.y, l.z - p.z); put(near, n++, l, 0, 0, clamp((cut - d) / 8, 0, 1)); const a = max(1 - d / l.r, 0) ** 2 * l.i * uLamp.value, c = col(l.c); out[0] += c.r * a; out[1] += c.g * a; out[2] += c.b * a } near.uLN.value = n; return out;
}
export const soaked = { k: 0 }; export const night = n => { uLamp.value = smooth(.3, .95, n); uWet.value = max(smooth(.6, 1.1, n), soaked.k * smooth(.3, .6, n) * 1.4) };
