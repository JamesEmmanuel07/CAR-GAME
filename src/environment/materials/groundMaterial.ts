import { MeshStandardMaterial } from 'three'
import { LAKE } from '../environmentConfig.ts'
import { LAKE_CENTER } from '../terrain/heightField.ts'
import { SURFACE } from './surfaceTextures.ts'
import { shadeWorld } from './worldShading.ts'

/**
 * Grass, forest floor, rock and gravel, blended by the `cover` of each vertex.
 * The height in each texture decides the order in which materials show through,
 * so pebbles and grass tufts stand out of the soil instead of fading evenly.
 */
export function createGroundMaterial(detailed: boolean) {
  return shadeWorld(new MeshStandardMaterial({ roughness: 1 }), {
    key: `ground-${detailed}`,
    vertexPars: /* glsl */ `
      attribute vec4 cover;
      varying vec4 vCover;
      varying vec3 vUp;`,
    vertex: 'vCover = cover; vUp = normal;',
    fragmentPars: /* glsl */ `
      uniform sampler2DArray surfaceColor;
      uniform sampler2DArray surfaceDetail;
      varying vec4 vCover;
      varying vec3 vUp;
      vec2 groundTilt;
      vec3 groundSide;
      float groundRoughness;
      float groundOcclusion;
      float groundGloss;

      /**
       * Noise projected from above and from both sides, so that it does not run down cliffs as
       * stripes. The level of detail is worked out once, which is cheap and allowed in conditions.
       */
      vec4 groundNoise(vec3 planes, float pixel, float size) {
        vec3 p = vWorld / size;
        float level = max(log2(pixel / size * 256.0), 0.0);
        vec4 sum = vec4(0.0);
        if (planes.y > 0.02) sum += planes.y * textureLod(noiseMap, p.xz, level);
        if (planes.x > 0.02) sum += planes.x * textureLod(noiseMap, p.zy, level);
        if (planes.z > 0.02) sum += planes.z * textureLod(noiseMap, p.xy, level);
        return sum;
      }

      struct Ground { vec4 color; vec4 detail; };
      /** Gradients are passed in, because this runs inside conditions. */
      Ground sampleGround(float layer, vec2 uv, vec2 dx, vec2 dy, float far) {
        Ground g;
        // The same pattern much larger breaks up repetition, and is all that is left in the distance.
        float level = log2(max(length(dx), length(dy)) * 0.137 * 512.0);
        g.color = textureLod(surfaceColor, vec3(uv * 0.137 + 0.31, layer), max(level, 0.0));
        g.detail = vec4(0.5, 0.5, 0.9, 1.0);
        if (far < 0.99) {
          level = max(level + 2.87, 0.0);
          vec4 near = ${detailed ? 'textureGrad(surfaceColor, vec3(uv, layer), dx, dy)' : 'textureLod(surfaceColor, vec3(uv, layer), level - 0.5)'};
          g.color = mix(near, g.color, 0.25 + 0.75 * far);
          ${detailed ? 'g.detail = mix(textureLod(surfaceDetail, vec3(uv, layer), level - 0.5), g.detail, far);' : ''}
        }
        return g;
      }

      /** One material with its own colour variation: 0 grass, 1 forest floor, 2 rock, 3 gravel. */
      Ground groundLayer(int kind, vec3 up, vec3 dx, vec3 dy, float far, vec4 coarse, vec4 medium, vec4 close, float band) {
        Ground g;
        if (kind == 0) {
          g = sampleGround(${SURFACE.grass}.0, vWorld.xz / 3.6, dx.xz / 3.6, dy.xz / 3.6, far);
          // Dry, sunlit slopes turn to straw; damp hollows stay green.
          float dry = clamp(coarse.r * 1.5 - 0.5 + (medium.g - 0.5) * 0.7, 0.0, 1.0);
          g.color.rgb *= mix(vec3(0.8, 0.92, 0.72), vec3(1.75, 1.36, 0.95), dry);
        } else if (kind == 1) {
          g = sampleGround(${SURFACE.litter}.0, vWorld.xz / 3.6, dx.xz / 3.6, dy.xz / 3.6, far);
          g.color.rgb *= mix(vec3(0.82, 0.86, 0.72), vec3(1.25, 1.1, 0.95), medium.b);
        } else if (kind == 2) {
          // Rock is projected from the side where it is steep, so it does not stretch.
          vec3 facing = abs(up);
          if (facing.y > 0.72 + (close.g - 0.5) * 0.2) {
            g = sampleGround(${SURFACE.rock}.0, vWorld.xz / 6.5, dx.xz / 6.5, dy.xz / 6.5, far);
          } else if (facing.x > facing.z) {
            g = sampleGround(${SURFACE.rock}.0, vWorld.zy / 6.5, dx.zy / 6.5, dy.zy / 6.5, far);
          } else {
            g = sampleGround(${SURFACE.rock}.0, vWorld.xy / 6.5, dx.xy / 6.5, dy.xy / 6.5, far);
          }
          g.color.rgb *= mix(0.72, 1.14, band * 0.6 + coarse.g * 0.4);
          // Moss and grass hold on to ledges.
          g.color.rgb = mix(g.color.rgb, vec3(0.09, 0.1, 0.035), smoothstep(0.78, 0.93, up.y + (close.r - 0.5) * 0.3) * 0.55);
        } else {
          g = sampleGround(${SURFACE.gravel}.0, vWorld.xz / 2.4, dx.xz / 2.4, dy.xz / 2.4, far);
        }
        return g;
      }`,
    color: /* glsl */ `
      vec3 up = normalize(vUp);
      float away = length(vViewPosition);
      float far = smoothstep(15.0, 160.0, away);
      vec3 worldDx = dFdx(vWorld);
      vec3 worldDy = dFdy(vWorld);
      vec3 planes = pow(abs(up), vec3(5.0));
      planes /= planes.x + planes.y + planes.z;
      float pixel = max(length(worldDx), length(worldDy));
      vec4 massif = groundNoise(planes, pixel, 1170.0);
      vec4 coarse = groundNoise(planes, pixel, 413.0);
      vec4 medium = groundNoise(planes, pixel, 61.0);
      vec4 close = texture2D(noiseMap, vWorld.xz / 9.0);

      vec4 share = vec4(0.0, vCover.xyz);
      share.yzw += (medium.rgb - 0.5) * 0.5 * share.yzw * (1.0 - share.yzw) * 4.0;
      share.yzw += (close.gbr - 0.5) * 0.7 * share.yzw * (1.0 - share.yzw) * 4.0;
      // Steep faces are bare rock, however coarse the terrain is.
      share.z = max(share.z, smoothstep(0.74, 0.62, up.y + (medium.a - 0.5) * 0.2) * (1.0 - share.w));
      share = clamp(share, 0.0, 1.0);
      share.x = max(1.0 - share.y - share.z - share.w, 0.0);

      // Only the two strongest materials are drawn. Taking the third one's share away from
      // both makes each fade out before another takes its place.
      int first = 0;
      for (int i = 1; i < 4; i++) if (share[i] > share[first]) first = i;
      int second = first == 0 ? 1 : 0;
      for (int i = 0; i < 4; i++) if (i != first && share[i] > share[second]) second = i;
      float third = 0.0;
      for (int i = 0; i < 4; i++) if (i != first && i != second) third = max(third, share[i]);
      float a = share[first] - third;
      float b = share[second] - third;

      float band = sin(vWorld.y * mix(0.42, 0.07, smoothstep(300.0, 900.0, away)) + medium.r * 6.0 + massif.g * 20.0) * 0.5 + 0.5;
      Ground ground = groundLayer(first, up, worldDx, worldDy, far, coarse, medium, close, band);
      if (b > 0.01) {
        Ground other = groundLayer(second, up, worldDx, worldDy, far, coarse, medium, close, band);
        float soft = mix(0.16, 0.4, far);
        float heightA = a + ground.color.a * 0.45;
        float heightB = b + other.color.a * 0.45 * min(b * 6.0, 1.0) - 0.3 * (1.0 - min(b * 6.0, 1.0));
        float highest = max(heightA, heightB) - soft;
        float weight = max(heightB - highest, 0.0);
        weight /= weight + max(heightA - highest, 0.0);
        ground.color = mix(ground.color, other.color, weight);
        ground.detail = mix(ground.detail, other.detail, weight);
      }
      vec3 groundColor = ground.color.rgb;
      vec4 groundDetail = ground.detail;
      groundColor *= mix(vec3(1.0), vec3(0.58, 0.56, 0.57), smoothstep(250.0, 1200.0, away) * share.z);
      // Broad patches of lighter and darker ground.
      groundColor *= 0.72 + coarse.b * 0.34 + medium.a * 0.24;
      // Forest seen from far away, where single trees are no longer drawn.
      float canopy = smoothstep(900.0, 1700.0, away) * vCover.x * 1.3;
      groundColor = mix(groundColor, vec3(0.032, 0.042, 0.022) * (0.6 + medium.r * 0.9), clamp(canopy, 0.0, 0.92));
      // Snow lies on high ledges.
      float snow = smoothstep(560.0, 760.0, vWorld.y + (massif.r - 0.5) * 420.0 + (coarse.r - 0.5) * 200.0 + (medium.g - 0.5) * 70.0) * smoothstep(0.58, 0.78, up.y + (coarse.b - 0.5) * 0.35);
      groundColor = mix(groundColor, vec3(0.55, 0.58, 0.63), snow);
      // Ground at the water's edge is wet. Other low ground is dry.
      float wet = smoothstep(${(LAKE.level + 1).toFixed(1)}, ${LAKE.level.toFixed(1)}, vWorld.y) * step(0.3, vCover.z)
        * step(distance(vWorld.xz, vec2(${LAKE_CENTER.x.toFixed(1)}, ${LAKE_CENTER.z.toFixed(1)})), 700.0);
      groundColor *= 1.0 - wet * 0.5;
      diffuseColor.rgb = groundColor;

      groundTilt = (groundDetail.xy * 2.0 - 1.0) * 1.25;
      groundSide = up;
      // Ridges and gullies of the far mountains, which their geometry is too coarse for.
      float craggy = smoothstep(350.0, 1100.0, away) * smoothstep(0.96, 0.75, up.y);
      vec2 crag = (abs(massif.rb - 0.5) * 2.4 - 0.35) + (abs(coarse.gr - 0.5) * 2.4 - 0.35) * 0.9 + (medium.ba - 0.5) * 0.7;
      groundSide = normalize(groundSide + vec3(crag.x, 0.0, crag.y) * craggy * 0.95);
      groundGloss = 0.12 + 0.88 * wet;
      groundRoughness = mix(groundDetail.z, 0.35, wet * 0.7);
      groundOcclusion = groundDetail.a * vCover.a;`,
    roughness: 'roughnessFactor = groundRoughness;',
    normal: /* glsl */ `
      vec3 along = abs(groundSide.y) > 0.6 ? vec3(groundTilt.x, 0.0, groundTilt.y)
        : (abs(groundSide.x) > abs(groundSide.z) ? vec3(0.0, groundTilt.y, groundTilt.x) : vec3(groundTilt.x, groundTilt.y, 0.0));
      normal = normalize(mat3(viewMatrix) * normalize(groundSide + along));`,
    light: /* glsl */ `
      vec2 baked = bakedLight(vWorld.xz);
      sunShare = baked.x;
      skyShare = baked.y * groundOcclusion;
      gloss = groundGloss;`,
  })
}
