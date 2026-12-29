// The river's surface: murky water that mirrors the sky and the dark line of trees, with ripples in the same coarse dots as everything else.
import * as THREE from '../lib/three.module.min.js';
import { chunkVertex, chunkFragment, lampUniforms, uHaze } from './lamps.js'; import { CS, WL } from './util.js';
export const uSky = { a: { value: new THREE.Color() }, s: { value: new THREE.Color() }, d: { value: new THREE.Vector3(0, 1, 0) }, lit: { value: new THREE.Color() }, t: { value: 0 }, rain: { value: 0 }, fog: { value: new THREE.Vector2(30, 300) } };
const vertexShader = `${chunkVertex.head}attribute vec4 flow;varying vec3 vW;varying float vD,vF;
void main(){vec3 p=vec3(flow.x,${WL.toFixed(2)},flow.y);vD=flow.z;vLP=p;vLN=vec3(0.,1.,0.);vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;vLV=cameraPosition-w.xyz;vec4 m=viewMatrix*w;vF=-m.z;gl_Position=projectionMatrix*m;}`;
const fragmentShader = `${chunkFragment.head}uniform vec3 a,s,d,lit;uniform float t,rain;uniform vec2 fog;varying vec3 vW;varying float vD,vF;
float fine;float wave(vec2 q){return lnoise(q*vec2(.7,.4)+vec2(0.,-t*.4))*.62+(lnoise(q*vec2(2.4,1.4)+vec2(t*.2,-t*.95))*.26+lnoise(q*vec2(6.5,4.1)-vec2(t*.3,t*1.5))*.09)*fine;}
/* drops falling on it: rings that open and fade */
float rings(vec2 q){float o=0.;for(int i=0;i<2;i++){vec2 c=floor(q)+.5;float h=lhash(c+float(i)*17.),k=fract(t*1.5+h),r=length(q-c-(vec2(h,fract(h*7.3))-.5)*.5);o+=smoothstep(.07,.0,abs(r-k*.42))*(1.-k);q=q*1.3+3.7;}return o;}
void main(){float far=clamp(vF/70.,0.,1.),sz=vF<14.?.06:vF<30.?.12:vF<60.?.24:.48;fine=1.-smoothstep(12.,45.,vF);vec2 q=(floor(vW.xz/sz)+.5)*sz;vec3 V=normalize(vLV);
float e=max(.14,sz),h=wave(q),k=mix(.3,.1,far);vec3 N=normalize(vec3((h-wave(q+vec2(e,0.)))/e*k,1.,(h-wave(q+vec2(0.,e)))/e*k));float ring=rain>.02&&vF<34.?rings(q*1.7)*rain*(1.-vF/34.):0.;N.xz+=ring*.25;
if(!gl_FrontFacing){float g=smoothstep(.5,1.,abs(V.y)+(h-.5)*.35);gl_FragColor=vec4(mix(mix(uHaze*.8,uHaze*1.6+lit*.1,g),uHaze,smoothstep(1.,12.,vF)),1.);return;}
float f=.035+.92*pow(1.-clamp(dot(N,V),0.,1.),4.5);vec3 R=reflect(-V,N);R.y=abs(R.y);
/* what it mirrors: the sky, and under it the dark edge of the woods */
float az=atan(R.z,R.x),wood=.12+.2*lnoise(vec2(az*6.,3.))+.1*lnoise(vec2(az*27.,9.));vec3 sky=mix(uHaze,a,smoothstep(.04,.55,R.y)),bank=lit*vec3(.055,.06,.036)+uHaze*.05;vec3 r=mix(bank,sky,smoothstep(wood-.03,wood+.03,R.y));
float gl=pow(max(dot(R,d),0.),220.);r+=s*step(.35,gl)*1.6*(1.-rain);
vec3 body=mix(vec3(.2,.155,.085),vec3(.036,.046,.026),smoothstep(-.1,1.5,vD+(h-.5)*.5))*lit;body+=body*lampAt(vec3(0.,1.,0.),uLamp)*3.;
vec3 c=mix(body,r,f)+lampShine(.9);c+=(ring*.1+smoothstep(.74,.8,h)*.025)*(uHaze+lit*.2);
float edge=smoothstep(.16,.02,vD+(h-.5)*.24)*step(.5,lnoise(q*5.+t*.4));c=mix(c,lit*vec3(.3,.28,.22),edge*.4);
float al=max(mix(.5,.95,smoothstep(0.,1.1,vD)),f);al*=smoothstep(-.03,.05,vD);c=mix(c,uHaze,smoothstep(fog.x,fog.y,vF));gl_FragColor=vec4(c,al);}`;
export function waterMesh(k) {
  const g = new THREE.BufferGeometry(), a = new THREE.BufferAttribute(k.water, 4), X = k.cx * CS, Z = k.cz * CS; g.setAttribute('position', a); g.setAttribute('flow', a); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(CS / 2, WL, CS / 2), CS * .72);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader, fragmentShader, uniforms: { ...lampUniforms(k.lp), a: uSky.a, s: uSky.s, d: uSky.d, lit: uSky.lit, t: uSky.t, rain: uSky.rain, fog: uSky.fog } }));
  m.position.set(X, 0, Z); m.updateMatrix(); m.updateMatrixWorld(true); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.renderOrder = 1; return m }
