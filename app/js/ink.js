// Light for hands and the things they hold: like a photo with strong contrast. Skin falls into warm red shadow, cloth and metal into cool grey, and round shapes darken where they turn away.
const TONE = { skin: ['vec3(.4,.25,.24)', 'vec3(.62,.46,.42)', 'vec3(.86,.79,.74)', 'vec3(1.06,1.03,1.)'], cloth: ['vec3(.24,.23,.27)', 'vec3(.48,.47,.51)', 'vec3(.8,.8,.81)', 'vec3(1.04)'], metal: ['vec3(.22,.22,.27)', 'vec3(.46,.47,.53)', 'vec3(.82,.83,.86)', 'vec3(1.1,1.09,1.07)'] };
const OUT = 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;';
/* what use does to a thing: metal gets scratches and dull patches, wood has grain. In the thing's own space, so it stays put when it moves */
export const WORN = `varying vec3 vWn; float wh(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5); }
  float wn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.); return mix(mix(mix(wh(i), wh(i + e.yxx), f.x), mix(wh(i + e.xyx), wh(i + e.yyx), f.x), f.y), mix(mix(wh(i + e.xxy), wh(i + e.yxy), f.x), mix(wh(i + e.xyy), wh(i + e.yyy), f.x), f.y), f.z); }`;
export function worn(m, kind = 'metal') {
  const old = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (s, r) => { old.call(m, s, r); s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vWn;void main() { vWn = position;'); s.fragmentShader = s.fragmentShader.replace('void main() {', WORN + 'void main() {').replace('#include <color_fragment>', `#include <color_fragment>
    { ${kind === 'wood' ? `float a = wn(vWn * vec3(60., 60., 16.)), g = wn(vec3(vWn.xy * 330. + a * 5., vWn.z * 26.)), r = sin((vWn.y * 1.3 + vWn.x + a * .02) * 520. + vWn.z * 22.); diffuseColor.rgb *= vec3(.52 + g * .62 + r * .1) * mix(vec3(1.), vec3(.78, .7, .62), wn(vWn * 34.));`
      : `float d = wn(vWn * 42.), f = wn(vWn * 210.), s = wn(vec3(vWn.x * 90., vWn.y * 700., vWn.z * 60.)) * wn(vWn * 75.); float l = dot(diffuseColor.rgb, vec3(.3, .59, .11)); diffuseColor.rgb = mix(vec3(l), diffuseColor.rgb, .8) * (.62 + d * .34 + f * .22 + smoothstep(.42, .62, s) * .4) * mix(vec3(1.), vec3(.84, .76, .66), smoothstep(.5, .85, wn(vWn * 30. + 7.)) * .7);`} }`) }; m.customProgramCacheKey = () => key + 'worn' + kind; return m }
export function ink(m, tone = 'metal', o = {}) {
  const [a, b, c, d] = TONE[tone], old = m.onBeforeCompile; m.onBeforeCompile = (s, r) => {
    old?.call(m, s, r); s.fragmentShader = '#define NOCEL\n' + s.fragmentShader;
    if (o.ao === 1) { s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float ao;varying float vAo;void main() { vAo = ao;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vAo;void main() {') }
    s.fragmentShader = s.fragmentShader.replace(OUT, `
      vec3 inkD = max(diffuseColor.rgb, vec3(.004)), inkE = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / inkD; float inkL = max(inkE.r, max(inkE.g, inkE.b)), inkM = 1e-3;
      #if NUM_HEMI_LIGHTS > 0
        inkM += max(hemisphereLights[0].skyColor.r, max(hemisphereLights[0].skyColor.g, hemisphereLights[0].skyColor.b));
      #endif
      #if NUM_DIR_LIGHTS > 0
        inkM += max(directionalLights[0].color.r, max(directionalLights[0].color.g, directionalLights[0].color.b));
      #endif
      inkM *= RECIPROCAL_PI; float inkS = inkL / inkM${o.ao ? ' * mix(.42, 1., vAo)' : ''};${o.rim ? `
      inkS -= .16 * (1. - smoothstep(0., ${o.rim} + .3, abs(dot(normal, normalize(vViewPosition)))));` : ''}
      vec3 inkT = mix(mix(mix(${a}, ${b}, smoothstep(.16, .46, inkS)), ${c}, smoothstep(.4, .72, inkS)), ${d}, smoothstep(.66, 1., inkS));
      vec3 inkG = reflectedLight.directSpecular + reflectedLight.indirectSpecular; float inkH = max(inkG.r, max(inkG.g, inkG.b));
      vec3 outgoingLight = inkD * inkE / max(inkL, 1e-4) * max(inkM, inkL) * inkT + inkG / max(inkH, 1e-4) * inkM * .55 * smoothstep(.12, .6, inkH / inkM) + totalEmissiveRadiance;`)
  }; m.customProgramCacheKey = () => 'ink' + tone + (o.ao ? 1 : 0) + (o.rim || 0) + (o.key || ''); return m;
}
