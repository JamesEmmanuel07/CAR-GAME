import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DataTexture,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OctahedronGeometry,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RepeatWrapping,
  RGBAFormat,
  ShaderMaterial,
  Vector2,
  type IUniform,
} from 'three'
import { SKY, SUN } from '../../environment/environmentConfig.ts'
import { LIGHT_MAP_PARS, STRUCTURE_PARS, worldUniforms } from '../../environment/materials/worldShading.ts'
import { fbm } from '../../environment/noise.ts'
import { DEPTH_TOOLS } from '../passes.ts'
import type { ChipKind, CloudKind } from './kinds.ts'
import type { ParticleField } from './ParticleField.ts'

const vec = (values: readonly number[]) => `vec${values.length}(${values.map((v) => v.toFixed(4)).join(', ')})`
const list = (type: string, items: readonly string[]) => `${type}[${items.length}](${items.join(', ')})`
const skyAbove = SKY.middle.map((v, i) => (v + SKY.zenith[i] + SKY.horizonAway[i]) / 3)

/** Reads one particle in a vertex shader. */
const PARTICLE = /* glsl */ `
uniform sampler2D placeMap;
uniform sampler2D motionMap;
uniform sampler2D traitMap;
uniform int columns;
uniform vec3 origin;
`
const READ_PARTICLE = /* glsl */ `
  ivec2 cell = ivec2(gl_InstanceID % columns, gl_InstanceID / columns);
  vec4 place = texelFetch(placeMap, cell, 0);
  vec4 motion = texelFetch(motionMap, cell, 0);
  vec4 traits = texelFetch(traitMap, cell, 0);
  int kind = int(traits.x + 0.5);
  float age = place.w / max(motion.w, 0.01);
  vec3 center = place.xyz + origin;`

/** Sun and sky at a particle. The test track has no landscape, so its light is even. */
const lightAt = (landscape: boolean) =>
  landscape
    ? /* glsl */ `
${LIGHT_MAP_PARS}
${STRUCTURE_PARS}
uniform sampler2DShadow shadowMap;
uniform mat4 shadowMatrix;
void lightAt(vec3 p, out float sun, out vec3 around) {
  float sky;
  vec3 lamps;
  structureLight(p, sun, sky, lamps);
  vec4 s = shadowMatrix * vec4(p, 1.0);
  if (shadowArea.z > 0.0 && all(greaterThan(s.xyz, vec3(0.0))) && all(lessThan(s.xyz, vec3(1.0)))) sun *= texture(shadowMap, s.xyz);
  around = ${vec(skyAbove)} * sky + lamps * 0.5;
}`
    : /* glsl */ `
void lightAt(vec3 p, out float sun, out vec3 around) { sun = 0.35; around = vec3(0.6); }`

/** Soft lumps, repeating, in four independent channels. */
function createLumps() {
  const size = 64
  const data = new Uint8Array(size * size * 4)
  // Blended with itself half a picture away, which hides the seam.
  const lump = (x: number, y: number, seed: number) => {
    const wrap = (v: number) => Math.abs(v / size - 0.5) * 2
    const weight = Math.max(wrap(x), wrap(y)) ** 3
    const near = fbm(x / 13, y / 13, 4, seed)
    const other = fbm(((x + size / 2) % size) / 13 + 40, ((y + size / 2) % size) / 13 + 40, 4, seed)
    return near * (1 - weight) + other * weight
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      for (let c = 0; c < 4; c++) data[(y * size + x) * 4 + c] = Math.min(Math.max(lump(x, y, 301 + c) * 0.8 + 0.5, 0), 1) * 255
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

function instanced(source: BufferGeometry, count: number) {
  const geometry = new InstancedBufferGeometry()
  geometry.setIndex(source.index)
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute)
  geometry.instanceCount = count
  return geometry
}

export interface DrawingUniforms {
  depthMap: IUniform
  depthRange: IUniform
  viewScale: IUniform
  shadowMap: IUniform
  shadowMatrix: IUniform
}

/** Smoke and dust: soft lit puffs that face the camera and fade where they meet a surface. */
export function createCloudMesh(
  field: ParticleField, kinds: readonly CloudKind[], shared: DrawingUniforms, landscape: boolean,
) {
  const card = new BufferGeometry()
  card.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  card.setIndex([0, 1, 2, 0, 2, 3])
  const lumps = createLumps()
  const material = new ShaderMaterial({
    uniforms: { ...worldUniforms, ...field.uniforms, ...shared, lumps: { value: lumps }, screen: { value: new Vector2() } },
    vertexShader: /* glsl */ `
      precision highp sampler2DShadow;
      ${PARTICLE}
      ${lightAt(landscape)}
      const vec4 LOOK[${kinds.length}] = ${list('vec4', kinds.map((k) => vec([...k.color, k.opacity])))};
      const float GROWTH[${kinds.length}] = ${list('float', kinds.map((k) => k.growth.toFixed(3)))};
      varying vec2 vCorner;
      varying vec4 vLook;
      varying vec3 vSun;
      varying vec3 vAround;
      varying vec3 vSeed;
      varying float vAway;
      varying float vRadius;
      varying vec3 vSunSide;
      void main() {
        ${READ_PARTICLE}
        if (place.w < 0.0 || age >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        // Puffs spread quickly at first, then ever more slowly.
        float radius = traits.y * mix(1.0, GROWTH[kind], sqrt(age));
        vec4 middle = viewMatrix * vec4(center, 1.0);
        float turn = traits.z * 6.2832 + age * (traits.z - 0.5) * 2.2;
        vec2 corner = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy;
        vCorner = position.xy;
        middle.xy += corner * radius;
        gl_Position = projectionMatrix * middle;
        vAway = -middle.z;
        vRadius = radius;
        vSeed = vec3(traits.z, fract(traits.z * 57.3), age);

        float sun;
        lightAt(center, sun, vAround);
        vec3 toSun = ${landscape ? 'SUN_DIRECTION' : 'normalize(vec3(12.0, 20.0, 8.0))'};
        // Fine particles scatter light forwards, so smoke shines when it is in front of the sun.
        float ahead = max(dot(normalize(center - cameraPosition), toSun), 0.0);
        vSun = SUN_COLOR * sun * (0.16 + 0.55 * pow(ahead, 5.0));
        vSunSide = vec3(mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * (viewMatrix * vec4(toSun, 0.0)).xy, (viewMatrix * vec4(toSun, 0.0)).z);
        // Appears at once, then thins out as it spreads. Fades right in front of the lens.
        float fade = smoothstep(0.0, 0.06, age) * pow(1.0 - age, 1.6);
        vLook = vec4(LOOK[kind].rgb, LOOK[kind].a * fade * smoothstep(0.6, 2.4, vAway));
      }`.replaceAll('SUN_COLOR', vec(SUN.color.map((v) => v * (landscape ? SUN.intensity : 2)))).replaceAll('SUN_DIRECTION', vec(SUN.direction)),
    fragmentShader: /* glsl */ `
      ${DEPTH_TOOLS}
      uniform sampler2D lumps;
      uniform vec2 screen;
      varying vec2 vCorner;
      varying vec4 vLook;
      varying vec3 vSun;
      varying vec3 vAround;
      varying vec3 vSeed;
      varying float vAway;
      varying float vRadius;
      varying vec3 vSunSide;
      void main() {
        float r = dot(vCorner, vCorner);
        if (r > 1.0) discard;
        vec4 a = texture2D(lumps, vCorner * 0.23 + vSeed.xy * 7.0 + vSeed.z * 0.06);
        vec4 b = texture2D(lumps, vCorner * 0.6 - vSeed.yx * 5.0 - vSeed.z * 0.1);
        float body = 1.0 - r + (a.r - 0.5) * 1.1 + (b.g - 0.5) * 0.55;
        // Old puffs break up into wisps.
        float alpha = vLook.a * smoothstep(0.12 + vSeed.z * 0.25, 0.95, body) * (1.0 - r);
        float behind = distanceAt(gl_FragCoord.xy / screen) - vAway;
        alpha *= clamp(behind / (vRadius * 0.7) + 0.35, 0.0, 1.0);
        if (alpha < 0.002) discard;
        vec3 normal = vec3(vCorner + (vec2(a.b, b.a) - 0.5) * 0.9, sqrt(max(1.0 - r, 0.05)));
        float facing = dot(normalize(normal), normalize(vSunSide)) * 0.5 + 0.5;
        vec3 light = vAround * (0.75 + 0.25 * normal.y) + vSun * (0.35 + 1.15 * facing * facing);
        gl_FragColor = vec4(vLook.rgb * light * alpha, alpha);
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  })
  const mesh = new Mesh(instanced(card, field.capacity), material)
  mesh.frustumCulled = false
  return {
    mesh,
    setSize: (width: number, height: number) => material.uniforms.screen.value.set(width, height),
    dispose() {
      mesh.geometry.dispose()
      material.dispose()
      lumps.dispose()
    },
  }
}

/** Stones, soil, grass and sparks: small solid shapes that tumble and lie still once they land. */
export function createChipMesh(
  field: ParticleField, kinds: readonly ChipKind[], shared: DrawingUniforms, landscape: boolean,
) {
  const source = new OctahedronGeometry(1)
  const material = new ShaderMaterial({
    uniforms: {
      ...worldUniforms, ...field.uniforms,
      shadowMap: shared.shadowMap,
      shadowMatrix: shared.shadowMatrix,
    },
    vertexShader: /* glsl */ `
      precision highp sampler2DShadow;
      ${PARTICLE}
      ${lightAt(landscape)}
      const vec4 LOOK[${kinds.length}] = ${list('vec4', kinds.map((k) => vec([...k.color, k.glow])))};
      const vec3 SHAPE[${kinds.length}] = ${list('vec3', kinds.map((k) => vec(k.shape)))};
      varying vec3 vPlace;
      varying vec3 vColor;
      varying vec3 vSun;
      varying vec3 vAround;
      varying float vGlow;
      mat3 turned(vec3 axis, float angle) {
        float s = sin(angle), c = cos(angle), t = 1.0 - c;
        return mat3(t * axis.x * axis.x + c, t * axis.x * axis.y + s * axis.z, t * axis.x * axis.z - s * axis.y,
          t * axis.x * axis.y - s * axis.z, t * axis.y * axis.y + c, t * axis.y * axis.z + s * axis.x,
          t * axis.x * axis.z + s * axis.y, t * axis.y * axis.z - s * axis.x, t * axis.z * axis.z + c);
      }
      void main() {
        ${READ_PARTICLE}
        if (place.w < 0.0 || age >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float speed = length(motion.xyz);
        vec3 shape = SHAPE[kind] * traits.y * (1.0 - smoothstep(0.85, 1.0, age));
        vec3 corner = position * shape;
        if (LOOK[kind].a > 0.0) {
          // Sparks are drawn out along their path.
          vec3 along = normalize(motion.xyz + vec3(0.0, 1e-3, 0.0));
          vec3 side = normalize(cross(along, vec3(0.01, 1.0, 0.02)));
          corner = mat3(side, cross(side, along), along) * (corner * vec3(1.0, 1.0, 0.4 + speed * 0.25));
        } else {
          vec3 axis = normalize(vec3(traits.z, fract(traits.z * 17.0), fract(traits.z * 71.0)) - 0.5);
          // Tumbling slows down with the piece itself.
          corner = turned(axis, traits.z * 40.0 + place.w * 14.0 * smoothstep(0.0, 1.5, speed)) * corner;
        }
        vPlace = center + corner;
        gl_Position = projectionMatrix * viewMatrix * vec4(vPlace, 1.0);
        float sun;
        lightAt(center, sun, vAround);
        vSun = vec3(sun);
        vColor = LOOK[kind].rgb * (0.65 + 0.7 * fract(traits.z * 31.0));
        vGlow = LOOK[kind].a * (1.0 - age) * (1.0 - age);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vPlace;
      varying vec3 vColor;
      varying vec3 vSun;
      varying vec3 vAround;
      varying float vGlow;
      void main() {
        vec3 normal = normalize(cross(dFdx(vPlace), dFdy(vPlace)));
        float facing = max(dot(normal, ${vec(landscape ? SUN.direction : [0.49, 0.81, 0.32])}), 0.0);
        vec3 color = vColor * (vSun * ${vec(SUN.color.map((v) => (v * (landscape ? SUN.intensity : 2)) / Math.PI))} * facing + vAround * (0.7 + 0.3 * normal.y));
        gl_FragColor = vec4(color + vColor * vGlow, 0.5);
      }`,
  })
  const mesh = new Mesh(instanced(source, field.capacity), material)
  mesh.frustumCulled = false
  return {
    mesh,
    dispose() {
      source.dispose()
      mesh.geometry.dispose()
      material.dispose()
    },
  }
}
