import { DEPTH_TOOLS } from '../passes.ts'

/**
 * Joins the picture of the scene with ambient occlusion, light in the haze and
 * smoke. Alpha becomes 1 on the car, which motion blur needs to know.
 */
export const COMBINE = /* glsl */ `
${DEPTH_TOOLS}
uniform sampler2D sceneMap;
#ifdef OCCLUSION
uniform sampler2D occlusionMap;
uniform vec2 occlusionSize;
#endif
#ifdef VOLUMETRIC
uniform sampler2D volumetricMap;
uniform vec2 volumetricSize;
#endif
#ifdef PARTICLES
uniform sampler2D particleMap;
#endif
#ifdef MOTION
uniform mat4 cameraWorld;
uniform mat4 carInverse;
uniform vec3 carMiddle;
uniform vec3 carHalf;
#endif

/** Weights for the four nearest texels of a smaller picture that leave out those of other surfaces. */
vec4 joinSmall(sampler2D small, vec2 size, float away, int depthChannel) {
  vec2 place = vUv * size - 0.5;
  vec2 corner = floor(place);
  vec2 f = place - corner;
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 step_ = vec2(i & 1, i >> 1);
    vec4 texel = texture2D(small, (corner + step_ + 0.5) / size);
    vec2 near = mix(1.0 - f, f, step_);
    float weight = (near.x * near.y + 0.002) / (0.02 + abs(texel[depthChannel] - away) / away);
    sum += texel * weight;
    total += weight;
  }
  return sum / total;
}

void main() {
  vec4 scene = texture2D(sceneMap, vUv);
  vec3 color = max(scene.rgb, vec3(0.0));
  float away = distanceAt(vUv);
  #ifdef OCCLUSION
  {
    vec2 open = away < 130.0 ? joinSmall(occlusionMap, occlusionSize, away, 2).rg : vec2(1.0);
    // Corners are lit by the sky less, but the sun reaches them as before.
    float ambient = clamp(scene.a, 0.0, 1.0);
    color *= ambient * open.r + (1.0 - ambient) * open.g;
  }
  #endif
  #ifdef VOLUMETRIC
  color += joinSmall(volumetricMap, volumetricSize, away, 3).rgb;
  #endif
  #ifdef PARTICLES
  {
    vec4 smoke = texture2D(particleMap, vUv);
    color = color * (1.0 - smoke.a) + smoke.rgb;
  }
  #endif
  float onCar = 0.0;
  #ifdef MOTION
  if (away < 60.0) {
    vec3 local = (carInverse * (cameraWorld * vec4(viewPosition(vUv, away), 1.0))).xyz - carMiddle;
    vec3 inside = carHalf - abs(local);
    onCar = step(0.0, min(inside.x, min(inside.y, inside.z)));
  }
  #endif
  gl_FragColor = vec4(color, onCar);
}`
