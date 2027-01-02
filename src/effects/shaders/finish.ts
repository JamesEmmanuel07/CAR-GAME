import { DEPTH_TOOLS } from '../passes.ts'

const number = (value: number) => value.toFixed(4)
const vector = (values: readonly number[]) => `vec3(${values.map(number).join(', ')})`

/** The look of the finished picture. Colours multiply linear light. */
export const GRADE = {
  /** Stops brighter or darker before tone mapping. */
  exposure: 0.12,
  /** Cool shade and warm light, as late sun gives. */
  shadowTint: [0.93, 0.99, 1.1],
  lightTint: [1.05, 1.0, 0.92],
  /** Around a middle grey of 0.18. */
  contrast: 1.07,
  saturation: 1.1,
  /** Lifts the darkest parts and holds back the brightest, each from 0 to 1. */
  shadows: 0.1,
  highlights: 0.14,
  vignette: 0.16,
} as const

/**
 * The last pass: motion blur or edge smoothing, glow, exposure, tone mapping
 * and colour grading.
 *
 * Motion is worked out for each pixel. Its depth gives a point in the world,
 * which is projected again with last frame's camera. Points on the car are
 * first moved back with the car, and those on a wheel also turned back with it,
 * so only what really moves across the picture is blurred.
 */
export const FINISH = /* glsl */ `
${DEPTH_TOOLS}
uniform sampler2D source;
uniform vec2 texel;
uniform float exposure;
#ifdef BLOOM
uniform sampler2D bloomMap;
#endif
#ifdef MOTION
uniform mat4 cameraWorld;
uniform mat4 previousView;
uniform mat4 carInverse;
uniform mat4 carPrevious;
uniform vec4 wheels[4];
uniform vec2 wheelSize;
/** Radians turned in the last frame. */
uniform float wheelTurn;
/** Share of the time between two frames during which the shutter is open. */
uniform float shutter;

vec2 motion(float away, float onCar) {
  vec3 place = (cameraWorld * vec4(viewPosition(vUv, away), 1.0)).xyz;
  if (onCar > 0.5) {
    vec3 local = (carInverse * vec4(place, 1.0)).xyz;
    for (int i = 0; i < 4; i++) {
      vec3 arm = local - wheels[i].xyz;
      if (abs(arm.x) < wheelSize.y && dot(arm.yz, arm.yz) < wheelSize.x * wheelSize.x) {
        local += vec3(0.0, -arm.z, arm.y) * wheelTurn;
        break;
      }
    }
    place = (carPrevious * vec4(local, 1.0)).xyz;
  }
  vec4 before = previousView * vec4(place, 1.0);
  if (before.w <= 0.0) return vec2(0.0);
  vec2 path = (vUv - (before.xy / before.w * 0.5 + 0.5)) * shutter;
  float size = length(path);
  return path * min(1.0, 0.045 / (size + 1e-5));
}
#endif

float luma(vec3 c) { c = c / (1.0 + c); return dot(c, vec3(0.3, 0.59, 0.11)); }

#ifdef FXAA
/** Light is squeezed into 0..1 first, or one glint would outweigh everything around it. */
vec3 squeezed(vec2 uv) {
  vec3 color = texture2D(source, uv).rgb * exposure;
  return color / (1.0 + luma(color));
}

/** A short form of FXAA: looks for an edge, then averages along it. */
vec3 smoothed(vec3 middle) {
  float nw = sqrt(luma(squeezed(vUv + vec2(-1.0, 1.0) * texel * 0.75)));
  float ne = sqrt(luma(squeezed(vUv + vec2(1.0, 1.0) * texel * 0.75)));
  float sw = sqrt(luma(squeezed(vUv + vec2(-1.0, -1.0) * texel * 0.75)));
  float se = sqrt(luma(squeezed(vUv + vec2(1.0, -1.0) * texel * 0.75)));
  float m = sqrt(luma(squeezed(vUv)));
  float low = min(m, min(min(nw, ne), min(sw, se)));
  float high = max(m, max(max(nw, ne), max(sw, se)));
  if (high - low < max(0.035, high * 0.1)) return middle;
  vec2 along = vec2((sw + se) - (nw + ne), (ne + se) - (nw + sw));
  float shorter = min(abs(along.x), abs(along.y)) + max((nw + ne + sw + se) * 0.03, 0.004);
  along = clamp(along / shorter, -6.0, 6.0) * texel;
  vec3 a = 0.5 * (squeezed(vUv - along / 6.0) + squeezed(vUv + along / 6.0));
  vec3 b = a * 0.5 + 0.25 * (squeezed(vUv - along * 0.5) + squeezed(vUv + along * 0.5));
  float l = sqrt(luma(b));
  vec3 result = l < low || l > high ? a : b;
  return result / (max(1.0 - luma(result), 0.002) * exposure);
}
#endif

vec3 tonemap(vec3 color) {
  // The same fit of the ACES film curve that three.js uses.
  const mat3 into = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 back = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  color = into * (color / 0.6);
  color = (color * (color + 0.0245786) - 0.000090537) / (color * (0.983729 * color + 0.4329510) + 0.238081);
  return clamp(back * color, 0.0, 1.0);
}

void main() {
  vec4 middle = texture2D(source, vUv);
  vec3 color = middle.rgb;
  bool blurred = false;
  #ifdef MOTION
  {
    vec2 path = motion(distanceAt(vUv), middle.a);
    float pixels = length(path / texel);
    if (pixels > 1.0) {
      blurred = true;
      vec3 sum = color;
      float total = 1.0;
      float noise = pixelNoise(gl_FragCoord.xy);
      for (int i = 0; i < SAMPLES; i++) {
        float t = (float(i) + noise) / float(SAMPLES) - 0.5;
        vec4 other = texture2D(source, vUv + path * t);
        // The car does not smear over the road, nor the road over the car.
        float weight = abs(other.a - middle.a) < 0.5 ? 1.0 : 0.0;
        sum += other.rgb * weight;
        total += weight;
      }
      color = sum / total;
    }
  }
  #endif
  #ifdef FXAA
  if (!blurred) color = smoothed(color);
  #endif
  #ifdef BLOOM
  color += texture2D(bloomMap, vUv).rgb * 0.085;
  #endif
  color *= exposure;

  #ifdef GRADING
  {
    color *= ${number(2 ** GRADE.exposure)};
    vec2 rim = vUv - 0.5;
    color *= 1.0 - ${number(GRADE.vignette)} * smoothstep(0.1, 0.6, dot(rim, rim) * 1.3);
    float bright = dot(color, vec3(0.2126, 0.7152, 0.0722));
    float tone = bright / (bright + 0.18);
    color *= mix(${vector(GRADE.shadowTint)}, ${vector(GRADE.lightTint)}, smoothstep(0.1, 0.85, tone));
    // Shadows up, highlights down, then contrast around middle grey.
    color *= 1.0 + ${number(GRADE.shadows)} * pow(1.0 - tone, 4.0);
    color /= 1.0 + ${number(GRADE.highlights)} * max(bright - 0.6, 0.0);
    color = 0.18 * pow(max(color, vec3(0.0)) / 0.18, vec3(${number(GRADE.contrast)}));
    color = max(mix(vec3(dot(color, vec3(0.2126, 0.7152, 0.0722))), color, ${number(GRADE.saturation)}), vec3(0.0));
  }
  #endif
  color = tonemap(color);
  color = mix(color * 12.92, 1.055 * pow(color, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, color));
  // Less than one step of noise hides the bands that smooth skies would show.
  color += (pixelNoise(gl_FragCoord.xy + 17.0) - 0.5) / 255.0;
  gl_FragColor = vec4(color, 1.0);
}`
