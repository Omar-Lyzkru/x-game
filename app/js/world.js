// Renderer, pixel textures, sky and day cycle, and streaming of the endless world.
import * as THREE from '../lib/three.module.min.js';
import { T, PI, sin, cos, abs, min, max, floor, ceil, sqrt, hypot, sign, clamp, mix, smooth, rng, hash, setSeed, strSeed, hAt, topOf, cityField, peakField, river, wet, waterAt, WL, DRY, CS, CN, CC, L } from './util.js';
import { glowAt } from './sites.js'; import { opt, G } from './state.js'; import * as lamps from './lamps.js'; import { waterMesh, uSky } from './sheet.js'; import { tiles, S as TS, N as TN } from './paint.js';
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

export const uNight = { value: 0 }, sun0 = { k: 0, flash: 0 }, dive = { k: 0 }, under = { k: 0 }; // under: 1 when you are below ground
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
c=pow(clamp(c,0.,1.),vec3(1./2.2));if(ink>.5)c*=1.-.07*lines(px); /* a hint of shade where a shape ends. No drawn line */
if(texture2D(z,u).r>.05)c+=c*(1.-c)*.2;
{float g=dot(c,vec3(.3,.59,.11));c=mix(vec3(g),c,.92);c=mix(c,c*c*(3.-2.*c),.22);c+=vec3(.012,.006,.014)*(1.-g);}c*=1.-dot(d,d)*.34;if(hi.y>.001){float a=hi.y*(sin(time*.35)*1.1+length(d)*2.4*sin(time*.23)+sin(u.y*5.+time*.5)*.5);vec3 k=vec3(.57735);c=c*cos(a)+cross(k,c)*sin(a)+k*dot(k,c)*(1.-cos(a));float g=dot(c,vec3(.3,.59,.11));c=max(mix(vec3(g),c,1.+hi.y*.5),0.);} /* colours wander slowly round the wheel */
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
export const uSoak = { value: 0 }; const uTex = { value: null }, uWind = { value: 0 }, AIR = 'bool air=ly>7.5&&ly<8.5||ly>19.5&&ly<23.5;' /* leaves, straw and branches: pictures with holes */;
/* shadows with the same holes in them */
const holes = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); holes.onBeforeCompile = s => { s.uniforms.uTex = uTex; s.vertexShader = 'attribute vec2 tuv;attribute vec4 lay;varying vec2 vT;varying float vY;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvT=tuv;vY=lay.x;'); s.fragmentShader = 'uniform sampler2DArray uTex;varying vec2 vT;varying float vY;\n' + s.fragmentShader.replace('#include <map_fragment>', `float ly=floor(vY+.5);${AIR}if(air&&texture(uTex,vec3(vT,ly)).a<.3)discard;`) };
const worldMaterial = (side, set) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, side, shadowSide: THREE.DoubleSide });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { uTex, uNight, uWind, uSoak }, lamps.lampUniforms(set));
    s.vertexShader = lamps.chunkVertex.head + 'attribute vec2 tuv;attribute vec4 lay;varying vec2 vT;varying vec4 vL;uniform float uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nif(lay.x>19.5&&lay.x<23.5){float sw=(lay.x<20.5?tuv.y*.09:.05)*(sin(uWind*1.3+position.x*.45+position.z*.3)+.5*sin(uWind*3.1+position.x*1.7+position.y));transformed.x+=sw;transformed.z+=sw*.5;}').replace('#include <color_vertex>', 'vColor=vec4(color.rgb*color.rgb,1.);').replace('#include <project_vertex>', '#include <project_vertex>\nvT=tuv;vL=vec4(lay.x,lay.yzw/255.);' + lamps.chunkVertex.body);
    s.fragmentShader = lamps.chunkFragment.head + 'uniform sampler2DArray uTex;uniform float uNight,uSoak;varying vec2 vT;varying vec4 vL;\n' + s.fragmentShader
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a=1.;')
      .replace('#include <map_fragment>', `float ly=floor(vL.x+.5);vec3 tnt=vColor.rgb;${AIR}bool leafy=air||ly>13.5&&ly<14.5;if(vL.y+vL.z>.0){float r=lnoise(vLP.xz*1.3+vLP.y)*.75+lnoise(vLP.xz*4.1-vLP.y*2.)*.25-.5;if(vL.z+r*.5>.5){ly=10.;tnt=vec3(.86,.9,.97);}else if(vL.y+r*.45>.5){ly=2.;tnt=vec3(.3,.27,.27);}}
vec4 tx=texture(uTex,vec3(vT,ly),air?-1.4:-.5);if(tx.a<.3)discard;if(!leafy&&ly!=15.&&ly!=16.){vec2 wq=vLP.xz*.31+vLP.y*vec2(.23,-.17);float wear=lnoise(wq)*.6+lnoise(wq*3.7+7.)*.4;tnt*=.72+.5*wear;}if(uSoak>.01&&vL.w<.5&&ly!=15.&&ly!=16.)tnt*=1.-uSoak*(vLN.y>.4?.36:.16);diffuseColor.rgb*=tx.rgb*tnt;`).replace('#include <color_fragment>', '')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif(leafy)normal=normalize(vNormal);')
      .replace('#include <emissivemap_fragment>', `float em=1.-smoothstep(.55,.95,tx.a);if(ly>14.5&&ly<16.5)totalEmissiveRadiance+=vColor.rgb*tx.rgb*.95;else if(ly>18.5&&ly<19.5)totalEmissiveRadiance+=tx.rgb*uNight*.05;else if(ly==5.||ly==12.){vec2 k=floor(vT*vec2(ly>10.?4.:2.,1.));float r=fract(sin(dot(k,vec2(12.98,78.23)))*43758.5);r=fract(r+lhash(floor(vLP.xz*.045+.5)+floor(vLP.y*.25))*.7);totalEmissiveRadiance+=em*max(uNight-.35,0.)*step(ly>10.?.9:.83,r)*(ly>10.?.35:.85)*(.45+.55*tx.b/max(tx.r,.01))*(.55+tx.r*2.2)*(r>.985?vec3(.62,.16,.5):r>.965?vec3(.42,.6,.62):vec3(1.,.56,.2));}\n${lamps.chunkFragment.body}\n/* rain leaves puddles that mirror the sky */if(uSoak>.01&&ln.y>.95&&(ly==6.||ly==4.)&&vL.w<.5){vec2 pq=floor(vLP.xz*14.)/14.;float pd=smoothstep(.5,.6,lnoise(pq*.37)*.72+lnoise(pq*1.9)*.28)*uSoak,fr=1.-abs(normalize(vLV).y);diffuseColor.rgb*=1.-pd*.45;totalEmissiveRadiance+=uHaze*pd*(.03+.34*fr*fr*fr*fr);}`) }; return m };
scene.add(lamps.halos);

/* ---------- sky and day cycle ---------- */
export const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 24, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, s: { value: new THREE.Color() }, d: { value: V() }, n: uNight, t: { value: 0 } },
  vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=(projectionMatrix*modelViewMatrix*vec4(position,1.)).xyww;}', // as far away as can be, and drawn after the world, so only the part you see is worked out
  fragmentShader: `varying vec3 p;uniform vec3 a,b,s,d;uniform float n,t;float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5);}float ns(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 q){float a=.5,o=0.;for(int i=0;i<5;i++){o+=ns(q)*a;q=mat2(1.6,1.2,-1.2,1.6)*q+3.1;a*=.5;}return o;}
void main(){vec3 r=normalize(p);float y=max(r.y,0.),N=min(n,1.),g=max(dot(r,d),0.),low=1.-smoothstep(.1,.62,d.y);vec3 c=mix(b,a,smoothstep(0.,.62,pow(y,.62)));
c+=s*(pow(g,5.)*.3*(.35+low)+pow(g,60.)*.55)*(1.-.75*N);c=mix(c,s*1.5,smoothstep(.9972,.9982,g)*(1.-.5*N));
/* a broken cover of cloud, lit from the sun's side and grey underneath */
vec2 q=r.xz/(y+.2)*1.15+t*.004,v=normalize(d.xz+1e-3)*.12;float up=smoothstep(.0,.24,y),wa=up>0.?fb(q*.7+t*.002)*.7:0.,f=up>0.?fb(q+wa):0.,e=f>.3?fb(q-v+wa):0.,k=smoothstep(.3,.74,f)*up,li=clamp((e-f)*-3.2+.42,0.,1.);vec3 lt=mix(mix(vec3(.86,.84,.9),s*1.05,.25+.55*low)*(.72+.4*pow(g,2.)),a*1.9+vec3(.012,.012,.02),N),sh=mix(mix(a,b,.25)*vec3(.72,.7,.76),a*.8,N);c=mix(c,mix(sh,lt,li),k*.82);
/* land far away: two rows of hills and the edge of a wood, each one paler than the one before it */
vec2 z=normalize(r.xz);float h1=.02+.11*pow(ns(z*2.6+5.),1.5)+.012*ns(z*17.),h2=.008+.055*ns(z*5.3+21.)+.006*ns(z*40.),w=ns(z*70.)*.6+ns(z*190.)*.4,h3=.002+.014*ns(z*9.+40.)+.017*w*w;float m1=smoothstep(h1+.003,h1-.003,r.y),m2=smoothstep(h2+.002,h2-.002,r.y),m3=smoothstep(h3+.0012,h3-.0012,r.y);
vec3 f1=mix(b,a*vec3(.72,.74,.9),.34),f2=mix(b,a*vec3(.5,.5,.62),.5),f3=mix(b,vec3(.05,.045,.05),mix(.42,.6,N));c=mix(c,mix(b,f1,.35+.65*smoothstep(0.,h1,r.y)),m1);c=mix(c,mix(b,f2,.3+.7*smoothstep(0.,h2,r.y)),m2);c=mix(c,mix(b,f3,.35+.65*smoothstep(-.004,h3,r.y)),m3);
if(n>.7&&r.y<h2&&r.y>.001){vec2 u=vec2(atan(r.z,r.x)*330.,r.y*330.),i=floor(u);float o=h(i),T=step(.42,ns(z*4.+3.));vec2 w2=abs(fract(u)-.5);c+=T*step(.93,o)*step(max(w2.x*1.4,w2.y),.32)*(n-.6)*1.5*(o>.992?vec3(.7,.05,.04):o>.985?vec3(.25,.4,.6):vec3(.8,.5,.2));}
if(n>.7&&r.y>h1){vec2 u=r.xz/(y+.3)*60.,m=floor(u);float o=h(m);c+=step(.988,o)*(1.-k)*(n-.6)*.9*smoothstep(.2,.05,length(fract(u)-.5));}gl_FragColor=vec4(c,1.);}` }));
sky.renderOrder = 10; sky.frustumCulled = false; scene.add(sky); renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id); // near things first: they hide what is behind them
const DAY = [ // t is the point in the cycle, 0 to 1
  { t: 0, top: 0x767c94, hor: 0xd2bdbc, sun: 0xffd9b8, si: 2.2, amb: 2.5, sky: 0xc4c0d2, gr: 0x94867a, dir: [.75, .36, .3], n: .15 },
  { t: .2, top: 0x7c829c, hor: 0xc4c0cc, sun: 0xffedd6, si: 2.4, amb: 2.8, sky: 0xc6c6d4, gr: 0x9a8c7e, dir: [.45, .8, .3], n: 0 },
  { t: .4, top: 0x827c98, hor: 0xe2c4ae, sun: 0xffd6a0, si: 2.7, amb: 2.4, sky: 0xc8b8c4, gr: 0x9a8068, dir: [-.5, .5, .35], n: .1 },
  { t: .5, top: 0xb06c50, hor: 0xff9a44, sun: 0xff9a3c, si: 3.4, amb: 2, sky: 0xcc9884, gr: 0x9a6440, dir: [-.75, .19, .35], n: .62 },
  { t: .6, top: 0x11131e, hor: 0x282330, sun: 0x8c98c8, si: .42, amb: .74, sky: 0x5c6488, gr: 0x302a34, dir: [-.5, .5, .4], n: 1.15 },
  { t: .88, top: 0x090c15, hor: 0x171b28, sun: 0x90a4d4, si: .46, amb: .7, sky: 0x56648c, gr: 0x28262f, dir: [.4, .7, .3], n: 1.25 }];
const cA = new THREE.Color(), cB = new THREE.Color(), lc = (o, a, b, k) => o.copy(cA.set(a).lerp(cB.set(b), k));
export const DAYLEN = 900; export let clock = .02; export const setClock = t => { clock = ((t % 1) + 1) % 1 };
export function daylight() {
  const n = DAY.length; let i = n - 1; for (let j = 0; j < n; j++)if (clock >= DAY[j].t) i = j; const A = DAY[i], B = DAY[(i + 1) % n], span = ((B.t - A.t) + 1) % 1, k = clamp((clock - A.t) / span, 0, 1), u = sky.material.uniforms, m = q => mix(A[q], B[q], k);
  lc(u.a.value, A.top, B.top, k); lc(u.b.value, A.hor, B.hor, k); lc(u.s.value, A.sun, B.sun, k); lc(scene.fog.color, A.hor, B.hor, k); lc(sun.color, A.sun, B.sun, k); lc(hemi.color, A.sky, B.sky, k); lc(hemi.groundColor, A.gr, B.gr, k);
  const U = under.k, gw = glowAt(cam.position.x, cam.position.z) * (1 - U), N = mix(m('n'), 1.3, U); lamps.night(N); const town = smooth(.4, .62, max(cityField(cam.position.x, cam.position.z))) * lamps.uLamp.value; u.b.value.lerp(cA.set(0x3a2628), town * .5); if (gw > 0) u.b.value.lerp(cA.set(N > .6 ? 0x3a3f8a : 0x9ab8d0), gw * .6); if (U > 0) u.b.value.lerp(cA.set(0x081018), U); /* mist among the mushrooms, darkness underground */ scene.fog.color.copy(u.b.value); lamps.uHaze.value.copy(u.b.value);
  const gl = sun0.k * (1 - U), dim = N > .9 ? .1 : .34; if (gl > 0) { cB.set(0x7d8288).multiplyScalar(mix(1, .1, smooth(.3, 1.1, N))); u.a.value.lerp(cB, gl * .85); u.b.value.lerp(cB.multiplyScalar(1.22), gl * .8); u.s.value.multiplyScalar(1 - gl * .85); scene.fog.color.copy(u.b.value); lamps.uHaze.value.copy(u.b.value); hemi.color.lerp(cB.set(0xb4bcc4), gl * .6) } // a grey lid of cloud
  sun.intensity = m('si') * (1 - U) * (1 - gl * .8); hemi.intensity = m('amb') * mix(1, .3, U) * (1 - gl * dim) + sun0.flash * 3; uNight.value = N; u.d.value.set(mix(A.dir[0], B.dir[0], k), mix(A.dir[1], B.dir[1], k), mix(A.dir[2], B.dir[2], k)).normalize();
  vHemi.color.copy(hemi.color); vHemi.groundColor.copy(hemi.groundColor); vHemi.intensity = max(.85, hemi.intensity); vSun.color.copy(sun.color); vSun.intensity = max(.8, sun.intensity * .95); const h = lamps.atPlayer(cam.position, chunks, G.time, key), hs = min(1, max(...h)); if (hs > .02) { cA.setRGB(h[0], h[1], h[2]).multiplyScalar(1 / max(...h)); vHemi.color.lerp(cA, hs * .45); vSun.color.lerp(cA, hs * .3); vHemi.intensity += hs * .8 } // hands pick up nearby lamps but never get darker
  scene.fog.near = opt.view * mix(.1, .16, N > 1 ? 1 : 0); scene.fog.far = opt.view * mix(.98, .7, gl); uWind.value = G.time;
  uSky.a.value.copy(u.a.value); uSky.s.value.copy(u.s.value).multiplyScalar(1 - U); uSky.d.value.copy(u.d.value); uSky.lit.value.copy(hemi.color).multiplyScalar(hemi.intensity * .3).add(cA.copy(sun.color).multiplyScalar(sun.intensity * .22)); uSky.t.value = G.time; uSky.fog.value.set(scene.fog.near, scene.fog.far);
  const c = lens.cam.position; dive.k = c.y < WL - .03 && level(c.x, c.z) > DRY ? 1 : 0; if (dive.k) { cA.copy(uSky.lit.value); cA.setRGB(cA.r * .062, cA.g * .076, cA.b * .046); lamps.uHaze.value.copy(cA); u.a.value.copy(cA); u.b.value.copy(cA); u.s.value.setScalar(0); scene.fog.color.copy(cA); scene.fog.near = -1; scene.fog.far = 13 } // under water: brown-green, and you see a few metres
}

/* ---------- streaming ---------- */
export const chunks = new Map(), key = (x, z) => x + ',' + z; const pending = new Set(); let worldId = 0, order = [], lastC = '';
export const dyn = []; // moving colliders: parked vehicles, vault doors
const hooks = { add: [], drop: [] }; export const onChunk = (a, d) => { hooks.add.push(a); hooks.drop.push(d) };
const workers = Array.from({ length: clamp((navigator.hardwareConcurrency || 4) - 2, 1, 3) }, () => { const w = new Worker(new URL('./gen.js', import.meta.url), { type: 'module' }); w.busy = 0; w.onmessage = e => { w.busy--; receive(e.data) }; w.onerror = e => console.error('world worker', e.message); return w });
const attr = (a, n, norm) => new THREE.BufferAttribute(a, n, norm);
export function mesh(d, mat, k, airy) { const g = new THREE.BufferGeometry(); g.setAttribute('position', attr(d.p, 3)); g.setAttribute('normal', attr(d.n, 4, true)); g.setAttribute('color', attr(d.c, 4, true)); g.setAttribute('tuv', attr(d.u, 2)); g.setAttribute('lay', attr(d.l, 4)); g.computeBoundingSphere(); for (const a of Object.values(g.attributes)) a.onUpload(function () { this.array = null }); const m = new THREE.Mesh(g, mat); m.position.set(k.cx * CS, 0, k.cz * CS); if (airy) m.customDepthMaterial = holes; /* a plain wall needs no look for holes in its shadow */ m.updateMatrix(); m.updateMatrixWorld(true); m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.receiveShadow = true; scene.add(m); return m }
const arrivals = []; let haloAt = '';
function receive(k) { const id = key(k.cx, k.cz); if (k.world !== worldId) return; arrivals.push(k) }
const wireMat = new THREE.LineBasicMaterial({ color: 0x2a2230 }); // power lines are drawn as lines too, so they never break up far away
function install(k) { const id = key(k.cx, k.cz); pending.delete(id); if (chunks.has(id)) return; k.lp = lamps.lampSet(); k.mesh = k.main && mesh(k.main, worldMaterial(k.leafy ? THREE.DoubleSide : THREE.FrontSide, k.lp), k, k.leafy); k.det = k.detail && mesh(k.detail, worldMaterial(THREE.DoubleSide, k.lp), k); k.main = k.detail = null; if (k.water) { k.wave = waterMesh(k); scene.add(k.wave); k.water = null } if (k.wires?.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(k.wires, 3)); g.computeBoundingSphere(); k.lines = new THREE.LineSegments(g, wireMat); scene.add(k.lines); k.wires = null } chunks.set(id, k); const at = (x, z) => chunks.get(key(x, z)); for (let j = -1; j <= 1; j++)for (let i = -1; i <= 1; i++) { const q = at(k.cx + i, k.cz + j); if (q) lamps.gather(q, at) } haloAt = ''; for (const f of hooks.add) f(k) }
function remove(k) { if (k.lines) { scene.remove(k.lines); k.lines.geometry.dispose() } for (const m of [k.mesh, k.det, k.wave]) if (m) { scene.remove(m); m.geometry.dispose(); m.material.dispose() } for (const f of hooks.drop) f(k); chunks.delete(key(k.cx, k.cz)) }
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
  if (kind === 'river') for (let i = 0; i < 9000; i++) { const a = i * 2.4, r = sqrt(i) * 30, x = cos(a) * r, z = sin(a) * r, q = river(x, z); if (q && q.e > .97 && q.w > 9 && abs(q.d - q.w - 9) < 3 && hAt(x, z) > WL + .8 && hAt(x, z) < WL + 5) return [x, z] }
  if (kind === 'mushrooms') for (let i = 0; i < 20000; i++) { const a = i * 2.4, r = sqrt(i) * 90, x = floor(cos(a) * r / CS) * CS + 32, z = floor(sin(a) * r / CS) * CS + 32; if ([-64, 0, 64].every(u => glowAt(x + u, z) > .8 && glowAt(x, z + u) > .8)) return [x, z] }
  for (let i = 0; i < 6000; i++) { const a = i * 2.4, r = sqrt(i) * 34, cx = floor(cos(a) * r / CS), cz = floor(sin(a) * r / CS), x = cx * CS, z = cz * CS, c = max(cityField(x + 32, z + 32)), p = peakField(x + 32, z + 32); const q = [0, 64].every(u => [0, 64].every(v => cityField(x + u, z + v) > .61)); if (kind === 'city' ? q : c < .36 && (kind === 'mountains' ? p > .64 : p < .36 && !wet(x + 32, z + 32, 12))) return kind === 'city' ? [x, z] : [x + 32, z + 32] } return [0, 0];
}

/* ---------- queries ---------- */
/* how high the water stands over a spot. DRY where there is none */
export const level = (x, z) => chunks.get(key(floor(x / CS), floor(z / CS)))?.wave ? waterAt(x, z) : DRY;
/* where other people stand: they swim where it is deep */
export const footing = (x, z) => max(terrain(x, z), level(x, z) - 1.34);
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
  renderer.info.reset(); renderer.setRenderTarget(rt); renderer.clear(); if (!lens.scene) renderer.getContext().depthRange(.05, 1); /* the nearest part is kept for the hands */ renderer.render(lens.scene || scene, lens.cam); if (hands && !lens.third && !lens.scene) { renderer.shadowMap.needsUpdate = false; renderer.getContext().depthRange(0, .05); renderer.render(vmScene, vmCam) } renderer.getContext().depthRange(0, 1); post.uniforms.fov.value.set(tan(lens.cam.fov * PI / 360), tan(vmCam.fov * PI / 360)); renderer.setRenderTarget(flat); renderer.render(postScene, postCam); renderer.setRenderTarget(null); renderer.render(aaScene, postCam);
}
export const tick = dt => { clock = (clock + dt / DAYLEN) % 1; daylight() };
