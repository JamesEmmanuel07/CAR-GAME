import { MeshStandardMaterial } from 'three'
import { START_DISTANCE } from '../../race/TimeTrial.ts'
import { ROUTE } from '../../track/route.ts'
import { SURFACE } from './surfaceTextures.ts'
import { ROAD_MIRROR_PARS } from './mirrors.ts'
import { shadeWorld, STRUCTURE_LIGHT } from './worldShading.ts'

/**
 * Worn asphalt with painted lines. Everything is drawn from the position on the
 * road, so lines stay sharp at any distance and never flicker against the road.
 */
export function createRoadMaterial(detailed: boolean) {
  return shadeWorld(new MeshStandardMaterial({ roughness: 1 }), {
    key: `road-${detailed}`,
    vertexPars: 'attribute vec4 road; varying vec4 vRoad; varying vec3 vUp;',
    vertex: 'vRoad = road; vUp = normal;',
    fragmentPars: /* glsl */ `
      uniform sampler2DArray surfaceColor;
      uniform sampler2DArray surfaceDetail;
      varying vec4 vRoad;
      varying vec3 vUp;
      vec2 roadTilt;
      float roadRoughness;
      float roadPaint;
      float roadPolish;
      ${ROAD_MIRROR_PARS}
      /** 1 inside a band of this half-width, with edges smoothed over one pixel. */
      float band(float position, float halfWidth, float pixel) {
        return smoothstep(halfWidth + pixel, halfWidth - pixel, abs(position)) * min(1.0, halfWidth * 2.0 / pixel);
      }`,
    color: /* glsl */ `
      float offset = vRoad.x;
      float along = vRoad.y;
      float fromStart = along > ${(ROUTE.length / 2).toFixed(1)} ? along - ${ROUTE.length.toFixed(3)} : along;
      float pixelX = fwidth(offset) * 0.7 + 1e-4;
      float pixelY = fwidth(along) * 0.7 + 1e-4;
      float away = length(vViewPosition);
      float far = smoothstep(12.0, 110.0, away);

      vec4 broad = texture2D(noiseMap, vWorld.xz / 173.0);
      vec4 patchy = texture2D(noiseMap, vWorld.xz / 27.0);
      vec4 close = texture2D(noiseMap, vWorld.xz / 3.7);
      // Streaks run along the road.
      vec4 streak = texture2D(noiseMap, vec2(offset / 7.0, along / 190.0));

      vec2 uv = vWorld.xz / 1.9;
      vec4 stone = texture(surfaceColor, vec3(uv, ${SURFACE.asphalt}.0));
      vec4 detail = ${detailed ? `texture(surfaceDetail, vec3(uv, ${SURFACE.asphalt}.0))` : 'vec4(0.5, 0.5, 0.88, 1.0)'};
      vec3 color = mix(stone.rgb, vec3(0.085, 0.084, 0.083), far * 0.8);
      float rough = detail.z;

      // Each stretch was laid at a different time, in two lanes with a seam between them.
      float stretch = floor(along / 46.0 + broad.r * 0.6);
      float lane = step(0.0, offset);
      float age = fract(sin(stretch * 12.9898 + lane * 4.1) * 43758.5453);
      color *= 0.86 + age * 0.3 + (broad.g - 0.5) * 0.35 + (patchy.r - 0.5) * 0.28;
      color = mix(color, color * vec3(1.14, 1.06, 0.95), patchy.g);
      float seam = band(offset + (close.r - 0.5) * 0.05, 0.022, pixelX) * smoothstep(0.35, 0.6, patchy.b);
      float joint = band((fract(along / 46.0 + broad.r * 0.6) - 0.02) * 46.0 + (close.g - 0.5) * 0.12, 0.03, pixelY);

      // Repaired rectangles, darker and smoother than the road around them.
      vec2 cell = vec2(floor(along / 31.0), lane);
      float chance = fract(sin(dot(cell, vec2(91.7, 37.3))) * 15731.743);
      vec2 middle = vec2((cell.x + 0.3 + chance * 0.4) * 31.0, (lane - 0.5) * 7.0 + (chance - 0.5) * 2.0);
      vec2 extent = vec2(2.0 + chance * 6.0, 0.9 + fract(chance * 7.0) * 1.1);
      vec2 inside = extent - abs(vec2(along, offset) - middle);
      float repair = step(0.66, chance) * smoothstep(-pixelY, pixelY, inside.x) * smoothstep(-pixelX, pixelX, inside.y);
      float rim = repair * (1.0 - smoothstep(0.03, 0.07 + pixelX, min(inside.x, inside.y)));
      color = mix(color, color * 0.66, repair);
      rough = mix(rough, 0.8, repair);

      // Cracks sealed with tar wander across older stretches.
      float wander = abs(patchy.a - 0.5 + (close.b - 0.5) * 0.12);
      float crack = smoothstep(0.012 + pixelX * 0.03, 0.004, wander) * smoothstep(0.55, 0.8, age) * (1.0 - far);
      float tar = max(max(seam, joint * 0.8), max(crack, rim * 0.8));
      color = mix(color, vec3(0.016), tar * 0.8);
      rough = mix(rough, 0.8, tar * 0.7);

      // Rubber and polish along the racing line.
      float line = offset - vRoad.z;
      float tyres = exp(-pow((abs(line) - 0.78) / 0.62, 2.0)) * 0.75 + exp(-pow(line / 1.9, 2.0)) * 0.55;
      float rubber = tyres * (0.42 + min(vRoad.w, 1.2) * 0.42) * (0.7 + streak.r * 0.6);
      color *= 1.0 - clamp(rubber, 0.0, 0.85) * 0.55;
      rough -= clamp(rubber, 0.0, 1.0) * 0.17;

      // Dust and grit collect at the edges.
      float edge = smoothstep(5.7, 7.0, abs(offset) + (patchy.b - 0.5) * 1.3 + (close.a - 0.5) * 0.5);
      color = mix(color, vec3(0.2, 0.165, 0.115), edge * 0.5);

      // Painted lines, worn through to the stone.
      float worn = smoothstep(0.1, 0.62, stone.a * 0.5 * (1.0 - far) + close.g * 0.55 + 0.16 + rubber * 0.25);
      float paint = band(abs(offset) - 6.6, 0.09, pixelX);
      float dashes = band((fract(along / 12.0) - 0.15) * 12.0, 1.8, pixelY);
      paint = max(paint, band(offset, 0.065, pixelX) * dashes);
      paint *= 1.0 - worn * 0.5;
      // The start line, and the box the car starts from.
      float line0 = band(fromStart - 0.45, 0.45, pixelY);
      vec2 check = step(0.5, fract(vec2(offset, fromStart) / 0.9));
      float checked = abs(check.x - check.y);
      float nose = fromStart - ${(START_DISTANCE + 2.5).toFixed(2)};
      float box = max(
        band(nose, 0.08, pixelY) * band(offset, 1.35, pixelX),
        band(abs(offset) - 1.3, 0.06, pixelX) * band(nose + 0.7, 0.75, pixelY)
      );
      paint = max(paint, max(line0, box) * (1.0 - worn * 0.3));
      vec3 paintColor = mix(vec3(0.6, 0.585, 0.54), vec3(0.03), line0 * (1.0 - checked));
      color = mix(color, paintColor, paint);
      rough = mix(rough, 0.6, paint);

      diffuseColor.rgb = color;
      roadRoughness = rough;
      roadPaint = paint;
      // Worn and tarred patches are smooth enough to mirror light that arrives nearly level.
      roadPolish = clamp(0.1 + rubber * 0.55 + repair * 0.35 + tar * 0.3, 0.0, 0.8) * (1.0 - paint * 0.8) * (1.0 - edge * 0.8);
      roadTilt = (detail.xy * 2.0 - 1.0) * (1.0 - far) * (1.0 - paint * 0.7) * 0.8;`,
    roughness: 'roughnessFactor = clamp(roadRoughness, 0.3, 1.0);',
    normal: 'normal = normalize(mat3(viewMatrix) * normalize(vUp + vec3(roadTilt.x, 0.0, roadTilt.y)));',
    light: /* glsl */ `
      ${STRUCTURE_LIGHT}
      // Glass beads in the paint send light back to where it came from.
      gloss = 0.55;
      extraLight += vec3(0.25, 0.2, 0.15) * roadPaint * skyShare;`,
    reflection: /* glsl */ `
      {
        vec3 tilt = vec3(roadTilt.x, 0.0, roadTilt.y) * 0.35;
        vec4 seen = roadReflection(vWorld + tilt, 1.0 + 4.5 * material.roughness);
        mirrored = seen.a;
        radiance = mix(radiance, seen.rgb, seen.a);
        float level = pow(1.0 - clamp(dot(normalize((viewMatrix * vec4(vUp, 0.0)).xyz), geometryViewDir), 0.0, 1.0), 5.0);
        mirrorLight += seen.rgb * seen.a * roadPolish * (0.02 + 0.9 * level);
      }`,
  })
}

