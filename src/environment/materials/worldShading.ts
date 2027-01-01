import {
  ShaderChunk,
  type DataArrayTexture,
  type DataTexture,
  type Material,
  type Texture,
  type WebGLProgramParametersWithUniforms,
} from 'three'
import { poseAt, ROUTE, type Span } from '../../track/route.ts'
import { SUN, WORLD } from '../environmentConfig.ts'

/**
 * Values shared by every material in the landscape. Materials hold references
 * to these objects, so changing a value here changes it everywhere.
 */
export const worldUniforms = {
  surfaceColor: { value: null as DataArrayTexture | null },
  surfaceDetail: { value: null as DataArrayTexture | null },
  noiseMap: { value: null as DataTexture | null },
  /** Baked light for the whole landscape: sun past trees, sun past hills, open sky. */
  bakedLightMap: { value: null as Texture | null },
  /** Centre and half-width of the area with real-time shadows, as x, z, metres. */
  shadowArea: { value: [0, 0, 0] as [number, number, number] },
  time: { value: 0 },
}

/** Height of the shadow map's area compared with its width, as seen from the sun. */
export const SHADOW_HEIGHT = 0.5

const sunFlat = Math.hypot(SUN.direction[0], SUN.direction[2])

/** Lamps along both sides of the tunnel ceiling. They light every surface inside. */
export const TUNNEL_LIGHT = {
  /** Metres between lamps. */
  spacing: 13,
  color: [1, 0.72, 0.42] as const,
  strength: 1.35,
}

const LIGHT_MAP_PARS = /* glsl */ `
uniform sampler2D bakedLightMap;
uniform vec3 shadowArea;
/** x: direct sun, y: light from the sky. Near the car, real-time shadows replace the baked tree shadows. */
vec2 bakedLight(vec2 position) {
  const vec2 size = vec2(${WORLD.sizeX}.0, ${WORLD.sizeZ}.0);
  vec2 place = position - vec2(${WORLD.minX}.0, ${WORLD.minZ}.0);
  vec3 baked = texture2D(bakedLightMap, place / size).rgb;
  // The mountains beyond the map are lit by their shape alone.
  vec2 margin = min(place, size - place);
  baked = mix(vec3(1.0), baked, smoothstep(0.0, 180.0, min(margin.x, margin.y)));
  vec2 fromCenter = position - shadowArea.xy;
  const vec2 sunGround = vec2(${(SUN.direction[0] / sunFlat).toFixed(5)}, ${(SUN.direction[2] / sunFlat).toFixed(5)});
  float across = abs(dot(fromCenter, vec2(-sunGround.y, sunGround.x)));
  float along = abs(dot(fromCenter, sunGround)) * ${(SUN.direction[1] / SHADOW_HEIGHT).toFixed(5)};
  float realtime = shadowArea.z > 0.0
    ? 1.0 - smoothstep(0.7, 0.92, max(across, along) / shadowArea.z)
    : 0.0;
  return vec2(mix(baked.r, 1.0, realtime) * baked.g, baked.b);
}`

const glslVec2 = (x: number, z: number) => `vec2(${x.toFixed(3)}, ${z.toFixed(3)})`
/** GLSL for the distance along a straight structure. Both structures lie on straights. */
function alongStructure(name: string, span: Span) {
  const start = poseAt(span.from)
  return /* glsl */ `
float ${name}(vec3 position) {
  return dot(position.xz - ${glslVec2(start.x, start.z)}, ${glslVec2(-Math.sin(start.heading), -Math.cos(start.heading))});
}`
}
const tunnelLength = (ROUTE.tunnel.to - ROUTE.tunnel.from).toFixed(2)
const bridgeLength = (ROUTE.bridge.to - ROUTE.bridge.from).toFixed(2)
const deckHeight = Math.min(poseAt(ROUTE.bridge.from).y, poseAt(ROUTE.bridge.to).y)

const STRUCTURE_PARS = /* glsl */ `
${alongStructure('alongTunnel', ROUTE.tunnel)}
${alongStructure('alongBridge', ROUTE.bridge)}
/**
 * Light on the road, the car and everything built, which can be inside the
 * tunnel or on the bridge, away from the ground that the baked light is for.
 */
void structureLight(vec3 position, out float sun, out float sky, out vec3 lamps) {
  vec2 baked = bakedLight(position.xz);
  float onBridge = alongBridge(position);
  if (onBridge > 0.0 && onBridge < ${bridgeLength} && position.y > ${(deckHeight - 3).toFixed(1)}) baked = vec2(1.0);
  float along = alongTunnel(position);
  float depth = min(along, ${tunnelLength} - along);
  // Daylight reaches a little way in from each end.
  sun = baked.x * (1.0 - smoothstep(0.0, 4.0, depth));
  sky = depth > 0.0 ? 0.035 + 0.965 * exp(-depth / 8.0) : baked.y;
  float lamp = abs(fract(along / ${TUNNEL_LIGHT.spacing.toFixed(1)}) - 0.5) * 2.0;
  lamps = vec3(${TUNNEL_LIGHT.color.join(', ')}) * ${TUNNEL_LIGHT.strength.toFixed(2)}
    * mix(0.35, 1.0, lamp * lamp) * smoothstep(-2.0, 10.0, depth);
}`

/** The `light` code for materials that can be on the road, in the tunnel or on the bridge. */
export const STRUCTURE_LIGHT = 'structureLight(vWorld, sunShare, skyShare, extraLight);'

export interface WorldShading {
  /**
   * GLSL that sets `sunShare`, `skyShare` and `gloss`, a factor for reflections
   * (all start at 1), and may add to `extraLight`.
   */
  light: string
  vertexPars?: string
  /** Runs after `transformed` is ready. */
  vertex?: string
  fragmentPars?: string
  /** Runs in place of the colour map. Sets `diffuseColor`. */
  color?: string
  /** Sets `roughnessFactor`. */
  roughness?: string
  metalness?: string
  /** Adjusts `normal`, in view space. */
  normal?: string
  uniforms?: Record<string, { value: unknown }>
  /** Must be different for materials whose shader code differs. */
  key: string
}

const replace = (source: string, chunk: string, code: string) => {
  const include = `#include <${chunk}>`
  if (!source.includes(include)) throw new Error(`Shader has no ${chunk}`)
  return source.replace(include, code)
}

const LIT = ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= sunShare;',
)

/**
 * Adds the landscape's own shading to a standard three.js material: baked
 * shadows, tunnel darkness and procedural surfaces. Lights, shadows, fog and
 * tone mapping stay those of three.js.
 */
export function shadeWorld<T extends Material>(material: T, shading: WorldShading): T {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, worldUniforms, shading.uniforms)
    shader.vertexShader = replace(
      shader.vertexShader,
      'common',
      `#include <common>\nvarying vec3 vWorld;\n${shading.vertexPars ?? ''}`,
    )
    shader.vertexShader = replace(
      shader.vertexShader,
      'project_vertex',
      `${shading.vertex ?? ''}
      #include <project_vertex>
      vWorld = (vec4(mvPosition.xyz - viewMatrix[3].xyz, 0.0) * viewMatrix).xyz;`,
    )

    let fragment = shader.fragmentShader
    fragment = replace(
      fragment,
      'common',
      `#include <common>
      varying vec3 vWorld;
      uniform sampler2D noiseMap;
      uniform float time;
      ${LIGHT_MAP_PARS}
      ${STRUCTURE_PARS}
      ${shading.fragmentPars ?? ''}`,
    )
    if (shading.color) fragment = replace(fragment, 'map_fragment', shading.color)
    if (shading.roughness) {
      fragment = replace(fragment, 'roughnessmap_fragment', `float roughnessFactor = roughness;\n${shading.roughness}`)
    }
    if (shading.metalness) {
      fragment = replace(fragment, 'metalnessmap_fragment', `float metalnessFactor = metalness;\n${shading.metalness}`)
    }
    if (shading.normal) {
      fragment = replace(fragment, 'normal_fragment_maps', `#include <normal_fragment_maps>\n${shading.normal}`)
    }
    fragment = replace(
      fragment,
      'lights_fragment_begin',
      `float sunShare = 1.0;
      float skyShare = 1.0;
      float gloss = 1.0;
      vec3 extraLight = vec3(0.0);
      ${shading.light}
      ${LIT}`,
    )
    fragment = replace(
      fragment,
      'aomap_fragment',
      `reflectedLight.indirectDiffuse *= skyShare;
      reflectedLight.indirectSpecular *= skyShare * gloss;
      reflectedLight.directSpecular *= gloss;
      reflectedLight.indirectDiffuse += diffuseColor.rgb * extraLight;`,
    )
    shader.fragmentShader = fragment
  }
  material.customProgramCacheKey = () => shading.key
  return material
}
