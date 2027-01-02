import {
  DoubleSide,
  FrontSide,
  MeshDepthMaterial,
  MeshStandardMaterial,
  type Texture,
} from 'three'
import { SUN } from '../environmentConfig.ts'
import { SURFACE } from '../materials/surfaceTextures.ts'
import { shadeWorld } from '../materials/worldShading.ts'

const SUN_VECTOR = `vec3(${SUN.direction.map((v) => v.toFixed(5)).join(', ')})`

/**
 * Sunlight that enters a leaf on one side, is scattered inside it, and leaves on
 * the other (after Barré-Brisebois and Bouchard, 2011). It is strongest looking
 * towards the sun, keeps little blue, and stops where the shadow map or the
 * crown itself blocks the sun. `leafThin` is how much gets through at a point:
 * it stands for the real thickness, which is not modelled.
 */
const LEAF_PARS = 'uniform float leafLight; float leafThin;'
const LEAF_LIGHT = /* glsl */ `
  if (leafLight * leafThin > 0.0) {
    vec3 bent = normalize(directLight.direction + normal * 0.45);
    float ahead = pow(clamp(dot(geometryViewDir, -bent), 0.0, 1.0), 4.0) * 1.7;
    float around = clamp(0.25 - 0.45 * dot(normal, directLight.direction), 0.0, 1.0) * 0.45;
    reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * diffuseColor.rgb * vec3(1.5, 1.35, 0.4)
      * (ahead + around) * leafThin * leafLight;
  }`

/** Distances at which one level of detail appears and disappears. */
export interface DetailRange {
  near: number
  far: number
  /** Metres over which it dissolves into the next level. */
  fade: number
}

const RANGE_VERTEX = /* glsl */ `
  float plantDistance = distance(cameraPosition, instanceMatrix[3].xyz);
  vAppear = detailRange.x > 0.0 ? smoothstep(detailRange.x - detailRange.z, detailRange.x, plantDistance) : 1.0;
  vVanish = smoothstep(detailRange.y - detailRange.z, detailRange.y, plantDistance);
  // Plants outside the range shrink to nothing, so they cost no pixels.
  if (vAppear <= 0.0 || vVanish >= 1.0) transformed = vec3(0.0);`

/**
 * Levels of detail dissolve into each other in a fine pattern of pixels. Both
 * levels use the same pattern, one the opposite of the other, so there are no holes.
 */
const DISSOLVE = /* glsl */ `
  float pattern = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (pattern < 1.0 - vAppear || pattern >= 1.0 - vVanish) discard;`

const rangeUniform = (range: DetailRange) => ({
  detailRange: { value: [range.near, range.far, range.fade] },
})

/** Leaves, needles, bark and stone of the modelled plants. */
export function createPlantMaterial(foliage: Texture, range: DetailRange, stone: boolean, detailed = false) {
  const material = new MeshStandardMaterial({
    roughness: 1,
    map: foliage,
    side: stone ? FrontSide : DoubleSide,
    alphaTest: stone ? 0 : 0.42,
  })
  return shadeWorld(material, {
    key: `plant-${stone}-${detailed}`,
    uniforms: rangeUniform(range),
    vertexPars: /* glsl */ `
      attribute vec3 plant;
      uniform vec3 detailRange;
      uniform float time;
      varying vec3 vPlant;
      varying vec3 vModel;
      varying vec3 vOutward;
      varying float vAppear;
      varying float vVanish;`,
    vertex: /* glsl */ `
      vPlant = plant;
      vModel = transformed;
      vOutward = normalize(mat3(instanceMatrix) * normal);
      ${RANGE_VERTEX}
      float gust = sin(time * 1.3 + instanceMatrix[3].x * 0.07 + instanceMatrix[3].z * 0.05);
      float rustle = sin(time * 3.7 + instanceMatrix[3].x + position.y * 9.0 + position.x * 20.0);
      transformed.x += plant.y * (gust * 0.012 + rustle * 0.004);`,
    fragmentPars: /* glsl */ `
      uniform sampler2DArray surfaceColor;
      uniform sampler2DArray surfaceDetail;
      vec4 plantDetail;
      ${LEAF_PARS}
      varying vec3 vPlant;
      varying vec3 vModel;
      varying vec3 vOutward;
      varying float vAppear;
      varying float vVanish;`,
    color: /* glsl */ `
      ${DISSOLVE}
      ${
        stone
          ? /* glsl */ `
      vec3 face = abs(normalize(vOutward));
      vec2 stoneUv = face.y > 0.6 ? vWorld.xz : (face.x > face.z ? vWorld.zy : vWorld.xy);
      diffuseColor.rgb = texture(surfaceColor, vec3(stoneUv / 2.6, ${SURFACE.rock}.0)).rgb;
      plantDetail = ${detailed ? `texture(surfaceDetail, vec3(stoneUv / 2.6, ${SURFACE.rock}.0))` : 'vec4(0.5, 0.5, 0.85, 1.0)'};
      float moss = smoothstep(0.55, 0.9, vOutward.y + (texture2D(noiseMap, vWorld.xz / 2.3).r - 0.5) * 0.9);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.09, 0.028), moss * 0.7);
      plantDetail.z = mix(plantDetail.z, 1.0, moss);`
          : /* glsl */ `
      vec4 leaf = texture2D(map, vMapUv);
      vec3 bark = texture(surfaceColor, vec3(vMapUv.x, vModel.y * 5.0, ${SURFACE.bark}.0)).rgb;
      // Sharper edges keep distant branches from fading away.
      leaf.a = clamp((leaf.a - 0.42) / max(fwidth(leaf.a), 0.0001) * 0.5 + 0.5, 0.0, 1.0);
      diffuseColor = vPlant.z > 0.5 ? vec4(bark, 1.0) : vec4(leaf.rgb, leaf.a);
      // Needles have a waxy skin, bark has none.
      plantDetail = vec4(0.5, 0.5, vPlant.z > 0.5 ? 0.95 : 0.62, 1.0);`
      }
      diffuseColor.rgb *= mix(0.55, 1.0, vPlant.x);`,
    roughness: 'roughnessFactor = plantDetail.z;',
    // Both sides of a leaf are lit by the shape of the whole plant.
    normal: stone
      ? `vec3 stoneSide = normalize(cross(normal, vec3(0.0, 1.0, 0.01)));
        vec2 relief = plantDetail.xy * 2.0 - 1.0;
        normal = normalize(normal + (stoneSide * relief.x + cross(normal, stoneSide) * relief.y) * 0.8);`
      : 'normal = normalize(mat3(viewMatrix) * normalize(vOutward + vec3(0.0, 0.25, 0.0)));',
    light: /* glsl */ `
      vec2 baked = bakedLight(vWorld.xz);
      // Crowns rise out of the shade that lies on the ground.
      float raised = smoothstep(0.05, 0.75, vModel.y) * ${stone ? '0.0' : '0.8'};
      sunShare = mix(baked.x, 1.0, raised) * mix(0.45, 1.0, vPlant.x);
      skyShare = mix(baked.y, 1.0, raised) * vPlant.x * plantDetail.a;
      gloss = ${stone ? '0.3' : '0.07'};
      leafThin = ${stone ? '0.0' : 'vPlant.z > 0.5 ? 0.0 : vPlant.x * vPlant.x'};`,
    direct: stone ? undefined : LEAF_LIGHT,
  })
}

/** Draws the near models into the shadow map, with holes between the leaves. */
export function createPlantShadowMaterial(foliage: Texture) {
  const material = new MeshDepthMaterial({
    map: foliage,
    alphaTest: 0.4,
    side: DoubleSide,
  })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 plant; varying float vBark;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBark = plant.z;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBark;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nif (vBark > 0.5) diffuseColor.a = 1.0;')
  }
  return material
}

/** Distant trees: a picture of the near model on a card that turns to the camera. */
export function createTreeCardMaterial(picture: Texture, column: number, range: DetailRange) {
  const material = new MeshStandardMaterial({
    roughness: 1,
    map: picture,
    alphaTest: 0.35,
  })
  return shadeWorld(material, {
    key: 'tree-card',
    roughness: 'roughnessFactor = 0.8;',
    uniforms: { ...rangeUniform(range), pictureColumn: { value: column } },
    vertexPars: /* glsl */ `
      uniform vec3 detailRange;
      uniform float pictureColumn;
      varying vec2 vCard;
      varying vec2 vPicture;
      varying vec3 vRight;
      varying vec3 vToward;
      varying float vAppear;
      varying float vVanish;`,
    vertex: /* glsl */ `
      vec3 root = instanceMatrix[3].xyz;
      vToward = normalize(vec3(cameraPosition.x - root.x, 0.0, cameraPosition.z - root.z));
      vRight = vec3(vToward.z, 0.0, -vToward.x);
      // Undo the plant's own rotation, which is applied afterwards.
      vec3 axisX = normalize(instanceMatrix[0].xyz);
      vec3 axisZ = normalize(instanceMatrix[2].xyz);
      transformed = vec3(dot(vRight, axisX) * position.x, position.y, dot(vRight, axisZ) * position.x);
      // Two pictures, each also mirrored, keep neighbours from looking alike.
      float pick = fract(root.x * 0.137 + root.z * 0.311);
      vCard = vec2(pick < 0.5 ? uv.x : 1.0 - uv.x, uv.y);
      vPicture = vec2((pictureColumn + vCard.x) / 4.0, fract(pick * 7.0) < 0.5 ? vCard.y * 0.5 : 1.0 - vCard.y * 0.5);
      if (pick >= 0.5) vCard.x = 1.0 - vCard.x;
      ${RANGE_VERTEX}`,
    fragmentPars: /* glsl */ `
      ${LEAF_PARS}
      varying vec2 vCard;
      varying vec2 vPicture;
      varying vec3 vRight;
      varying vec3 vToward;
      varying float vAppear;
      varying float vVanish;`,
    color: /* glsl */ `
      ${DISSOLVE}
      vec4 picture = texture2D(map, vPicture);
      // The picture stores square roots, which keeps detail in dark needles.
      diffuseColor = vec4(picture.rgb * picture.rgb, picture.a);`,
    normal: /* glsl */ `
      float across = (vCard.x - 0.5) * 2.6;
      vec3 rounded = vRight * across + vToward * sqrt(max(0.05, 1.0 - across * across)) + vec3(0.0, 0.45, 0.0);
      normal = normalize(mat3(viewMatrix) * normalize(rounded));`,
    light: /* glsl */ `
      vec2 baked = bakedLight(vWorld.xz);
      float raised = smoothstep(0.1, 0.8, vCard.y) * 0.85;
      sunShare = mix(baked.x, 1.0, raised);
      skyShare = mix(baked.y, 1.0, raised) * mix(0.5, 1.0, vCard.y);
      gloss = 0.05;
      // The outline of a crown is thin, its middle is not.
      leafThin = mix(0.25, 0.9, smoothstep(0.1, 0.9, abs(across))) * vCard.y;`,
    direct: LEAF_LIGHT,
  })
}

/** Grass tufts and small flowers beside the road. */
export function createGrassMaterial(texture: Texture, range: number, tiles: number) {
  const material = new MeshStandardMaterial({
    roughness: 1,
    map: texture,
    side: DoubleSide,
    alphaTest: 0.4,
  })
  return shadeWorld(material, {
    key: 'grass',
    roughness: 'roughnessFactor = 0.7;',
    uniforms: { grassRange: { value: range } },
    vertexPars: /* glsl */ `
      /** Position, then height in centimetres with a random fraction. */
      attribute vec4 place;
      uniform float grassRange;
      uniform float time;
      varying vec2 vTuft;
      varying float vTone;
      varying float vTip;`,
    vertex: /* glsl */ `
      float seed = fract(place.w);
      float tall = floor(place.w) * 0.01;
      // Tufts sink into the ground at the edge of their range instead of popping up.
      tall *= 1.0 - smoothstep(grassRange * 0.62, grassRange, distance(cameraPosition, place.xyz));
      float turn = seed * 6.2832 * 7.0;
      mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
      float sway = (sin(time * 2.1 + place.x * 0.4 + place.z * 0.3) + sin(time * 5.3 + seed * 40.0) * 0.4) * 0.07 * position.y;
      transformed = vec3(spin * position.xz * (0.3 + tall * 0.75), position.y * tall).xzy;
      transformed.x += sway * tall;
      transformed += place.xyz;
      float kind = floor(fract(seed * 13.0) * ${tiles}.0);
      vTuft = vec2((kind + uv.x * 0.98 + 0.01) / ${tiles}.0, uv.y);
      vTone = fract(seed * 29.0);
      vTip = position.y;`,
    fragmentPars: `${LEAF_PARS} varying vec2 vTuft; varying float vTone; varying float vTip;`,
    color: /* glsl */ `
      vec4 blade = texture2D(map, vTuft);
      float dryness = texture2D(noiseMap, vWorld.xz / 413.0).r;
      blade.rgb *= mix(vec3(0.8, 0.92, 0.72), vec3(1.15, 1.02, 0.82), clamp(dryness * 1.5 - 0.5 + vTone * 0.35, 0.0, 1.0));
      diffuseColor = vec4(blade.rgb * (0.45 + 0.55 * vTip), blade.a);`,
    // Lit like the ground it stands on, with the tips a little turned to the sun.
    normal: `normal = normalize(mat3(viewMatrix) * normalize(vec3(0.0, 1.0, 0.0) + ${SUN_VECTOR} * 0.5 * vTip));`,
    light: /* glsl */ `
      vec2 baked = bakedLight(vWorld.xz);
      sunShare = baked.x;
      skyShare = baked.y * (0.6 + 0.4 * vTip);
      gloss = 0.05;
      leafThin = vTip * 0.9;`,
    direct: LEAF_LIGHT,
  })
}
