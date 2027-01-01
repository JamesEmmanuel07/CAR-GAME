import { MeshStandardMaterial } from 'three'
import { SUN } from '../environmentConfig.ts'
import { shadeWorld, STRUCTURE_LIGHT } from './worldShading.ts'

const SUN_VECTOR = `vec3(${SUN.direction.map((v) => v.toFixed(5)).join(', ')})`

/** Concrete, steel, paint and timber. What each surface is made of comes from its vertices. */
export function createBuiltMaterial(detailed: boolean) {
  return shadeWorld(new MeshStandardMaterial({ roughness: 1, metalness: 1 }), {
    key: `built-${detailed}`,
    vertexPars: /* glsl */ `
      attribute vec4 tint;
      attribute vec4 finish;
      varying vec2 vPlace;
      varying vec4 vTint;
      varying vec4 vFinish;`,
    vertex: 'vPlace = uv; vTint = tint; vFinish = finish;',
    fragmentPars: /* glsl */ `
      uniform sampler2DArray surfaceColor;
      uniform sampler2DArray surfaceDetail;
      varying vec2 vPlace;
      varying vec4 vTint;
      varying vec4 vFinish;
      vec2 builtTilt;
      float builtRoughness;`,
    color: /* glsl */ `
      float layer = floor(vFinish.x + 0.5);
      float metal = vFinish.z / 255.0;
      vec2 uv = vPlace / 2.4;
      vec2 dx = dFdx(uv);
      vec2 dy = dFdy(uv);
      float mortar = 0.0;
      float dressed = 1.0;
      if (layer == 2.0) {
        // Stone walls are laid in courses of rough blocks, each cut from a different piece of rock.
        vec3 face = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        vec2 level = normalize(vec2(-face.z, face.x) + 1e-5);
        vec2 wall = vec2(dot(vWorld.xz, level), vWorld.y) + (texture2D(noiseMap, vWorld.xz / 5.0 + vWorld.y / 7.0).rg - 0.5) * 0.09;
        vec2 course = vec2(1.15, 0.52);
        float row = floor(wall.y / course.y);
        float shift = fract(sin(row * 12.9898) * 43758.5453);
        vec2 block = vec2(floor(wall.x / course.x + shift), row);
        vec2 within = vec2(fract(wall.x / course.x + shift), fract(wall.y / course.y)) * course;
        vec2 rim = min(within, course - within);
        float pixel = fwidth(wall.x) + fwidth(wall.y);
        mortar = (1.0 - smoothstep(0.015, 0.045 + pixel, min(rim.x, rim.y))) / (1.0 + pixel * 12.0);
        float cut = fract(sin(dot(block, vec2(127.1, 311.7))) * 43758.5453);
        dressed = 0.72 + cut * 0.5;
        uv = wall / 3.4 + vec2(cut * 7.0, fract(cut * 13.0));
        dx = dFdx(wall) / 3.4;
        dy = dFdy(wall) / 3.4;
      }
      vec4 grain = textureGrad(surfaceColor, vec3(uv, layer), dx, dy);
      vec4 detail = ${detailed ? 'textureGrad(surfaceDetail, vec3(uv, layer), dx, dy)' : 'vec4(0.5, 0.5, 0.85, 1.0)'};
      vec4 cloud = texture2D(noiseMap, vPlace / 17.0);
      vec4 stain = texture2D(noiseMap, vec2(vPlace.y / 3.1, vPlace.x / 11.0));
      float light = dot(grain.rgb, vec3(0.3, 0.59, 0.11)) / (layer == 4.0 ? 0.43 : layer == 2.0 ? 0.17 : 0.12);

      vec3 base = vTint.rgb;
      // Curb blocks, chipped and blackened by tyres.
      float block = step(0.5, fract(vPlace.y / 2.4));
      vec3 curb = mix(vec3(0.42, 0.035, 0.022), vec3(0.62, 0.6, 0.55), block);
      float scuff = smoothstep(0.42, 0.72, cloud.r * 0.6 + stain.g * 0.5);
      curb = mix(curb, vec3(0.07), scuff * 0.55);
      base = mix(curb, base, vTint.a);

      base *= mix(light, 1.0, metal * 0.75) * dressed;
      base = mix(base, vec3(0.16, 0.15, 0.135), mortar * 0.8);
      base *= 0.78 + cloud.g * 0.44;
      // Rain streaks and grime.
      base = mix(base, base * vec3(0.5, 0.46, 0.4), smoothstep(0.52, 0.78, stain.r) * 0.5 * (1.0 - vFinish.w / 255.0));
      diffuseColor.rgb = base;
      builtTilt = (detail.xy * 2.0 - 1.0) * (1.0 - metal * 0.8);
      builtRoughness = clamp(vFinish.y / 255.0 + (cloud.b - 0.5) * 0.3, 0.2, 1.0);`,
    roughness: 'roughnessFactor = builtRoughness;',
    metalness: 'metalnessFactor = metal;',
    normal: /* glsl */ `
      vec3 side = normalize(abs(normal.y) > 0.9 ? cross(normal, vec3(1.0, 0.0, 0.0)) : cross(vec3(0.0, 1.0, 0.0), normal));
      normal = normalize(normal + (side * builtTilt.x + cross(normal, side) * builtTilt.y) * 0.7);`,
    light: /* glsl */ `
      ${STRUCTURE_LIGHT}
      float glow = vFinish.w / 255.0;
      // Reflectors shine back at a viewer with the sun behind them.
      float retro = pow(max(dot(normalize(vWorld - cameraPosition), -${SUN_VECTOR}), 0.0), 6.0) * sunShare;
      totalEmissiveRadiance += vTint.rgb * (glow > 0.9 ? 5.0 : glow * (0.5 + retro * 5.0));`,
  })
}
