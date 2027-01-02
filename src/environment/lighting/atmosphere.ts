import { ShaderChunk } from 'three'
import { FOG, SKY, SUN } from '../environmentConfig.ts'

const float = (value: number) => (Number.isInteger(value) ? `${value}.0` : String(value))
const vec3 = (value: readonly number[]) => `vec3(${value.map(float).join(', ')})`

/**
 * Light arriving from the sky in any direction, without clouds or the sun's
 * disc. The sky, the fog and the environment map all use this one function.
 */
export const SKY_LIGHT = /* glsl */ `
const vec3 SUN_DIRECTION = ${vec3(SUN.direction)};
vec3 skyLight(vec3 direction) {
  float height = max(direction.y, 0.0);
  float facing = dot(normalize(direction.xz + 1e-5), normalize(SUN_DIRECTION.xz)) * 0.5 + 0.5;
  float toSun = max(dot(direction, SUN_DIRECTION), 0.0);
  vec3 horizon = mix(${vec3(SKY.horizonAway)}, ${vec3(SKY.horizonSun)}, facing * facing * facing);
  vec3 color = mix(${vec3(SKY.middle)}, ${vec3(SKY.zenith)}, smoothstep(0.05, 0.75, height));
  color = mix(color, horizon, exp(-height * mix(9.0, 4.5, facing)));
  float glow = pow(toSun, 7.0) * 0.3 + pow(toSun, 70.0) * 1.1;
  return color + ${vec3(SKY.glow)} * glow;
}`

const FOG_FRAGMENT = /* glsl */ `
#ifdef USE_FOG
{
  // Haze that is thicker low down, and takes the colour of the sky behind it.
  float fogDistance = length(vFogView);
  vec3 fogDirection = (vec4(vFogView / fogDistance, 0.0) * viewMatrix).xyz;
  float climb = fogDirection.y * fogDistance / ${float(FOG.falloff)};
  float path = abs(climb) > 1e-3 ? (1.0 - exp(-climb)) / climb : 1.0;
  float start = ${float(FOG.density)} * exp(-(cameraPosition.y - ${float(FOG.baseHeight)}) / ${float(FOG.falloff)});
  float haze = 1.0 - exp(-start * fogDistance * path);
  vec3 behind = skyLight(normalize(vec3(fogDirection.x, max(fogDirection.y, 0.0) * 0.6 + 0.03, fogDirection.z)));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, behind, haze);
  #ifdef OPAQUE
  // Alpha holds the share of ambient light, and haze is not light from the surface.
  gl_FragColor.a *= 1.0 - haze;
  #endif
}
#endif
`

let installed = false

/**
 * Replaces the plain fog of every three.js material with the haze above. It is
 * mixed in before tone mapping, which keeps it consistent with the sky. Scenes
 * without fog, such as the test track, are not affected. Call before the first
 * material is compiled.
 */
export function installAtmosphere() {
  if (installed) return
  installed = true
  ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogView;\n#endif'
  ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogView = mvPosition.xyz;\n#endif'
  ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\n varying vec3 vFogView;\n${SKY_LIGHT}\n#endif`
  ShaderChunk.fog_fragment = ''
  ShaderChunk.tonemapping_fragment = FOG_FRAGMENT + ShaderChunk.tonemapping_fragment
}
