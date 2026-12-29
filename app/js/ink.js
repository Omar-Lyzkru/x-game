// Drawn-looking light for hands and the things they hold: a few hard bands instead of a smooth fade.
// Skin falls into warm red shadow and metal into cool blue, with a dark line where a round shape turns away.
const TONE = { skin: ['vec3(.48,.29,.29)', 'vec3(.72,.56,.54)', 'vec3(.92,.87,.84)', 'vec3(1.06,1.03,1.)'], cloth: ['vec3(.3,.27,.4)', 'vec3(.55,.52,.62)', 'vec3(.82,.82,.86)', 'vec3(1.05)'], metal: ['vec3(.32,.31,.46)', 'vec3(.56,.57,.72)', 'vec3(.86,.88,.96)', 'vec3(1.12,1.1,1.08)'] };
const OUT = 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;';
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
      inkS -= .13 * (1. - smoothstep(${o.rim}, ${o.rim} + .06, abs(dot(normal, normalize(vViewPosition)))));` : ''}
${tone === 'skin' ? `ivec2 ip = ivec2(gl_FragCoord.xy) & 3; inkS += (float((ip.x ^ ip.y) * 2 + (ip.y & 1) + ((ip.x ^ ip.y) >> 1) * 4) / 12. - .5) * .05; inkS = floor(inkS * 11. + .5) / 11.;
      vec3 inkT = mix(mix(mix(vec3(.4,.24,.25), vec3(.64,.45,.43), smoothstep(.22, .45, inkS)), vec3(.88,.79,.75), smoothstep(.42, .7, inkS)), vec3(1.08,1.04,1.), smoothstep(.66, 1., inkS));` : `
      vec3 inkT = mix(mix(mix(${a}, ${b}, smoothstep(.37, .39, inkS)), ${c}, smoothstep(.56, .58, inkS)), ${d}, smoothstep(.83, .85, inkS));`}
      vec3 inkG = reflectedLight.directSpecular + reflectedLight.indirectSpecular; float inkH = max(inkG.r, max(inkG.g, inkG.b));
      vec3 outgoingLight = inkD * inkE / max(inkL, 1e-4) * max(inkM, inkL) * inkT + inkG / max(inkH, 1e-4) * inkM * .55 * smoothstep(.3, .36, inkH / inkM) + totalEmissiveRadiance;`)
  }; m.customProgramCacheKey = () => 'ink' + tone + (o.ao ? 1 : 0) + (o.rim || 0) + (o.key || ''); return m;
}
