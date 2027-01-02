import { LIGHT_MAP_PARS, STRUCTURE_PARS } from '../../environment/materials/worldShading.ts'
import { DEPTH_TOOLS } from '../passes.ts'

/**
 * Sunlight scattered towards the camera by haze. Every pixel walks along its
 * line of sight, and at each step asks the shadow map whether the sun reaches
 * that point of the air. Shafts and dark gaps between trees come out of that.
 * Alpha holds the distance to the surface, for joining this small picture to
 * the full-size one.
 */
export const VOLUMETRIC_LIGHT = /* glsl */ `
precision highp sampler2DShadow;
${DEPTH_TOOLS}
uniform sampler2DShadow shadowMap;
uniform mat4 shadowMatrix;
uniform sampler2D noiseMap;
uniform float time;
uniform mat4 cameraWorld;
uniform vec3 sunDirection;
uniform vec3 sunColor;
uniform float reach;
uniform float ground;
${LIGHT_MAP_PARS}
${STRUCTURE_PARS}

/** How strongly haze scatters forwards: most of all when looking towards the sun. */
float phase(float cosine) {
  const float g = 0.74;
  float forward = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosine, 1.5);
  return mix(1.0, forward, 0.72) / (4.0 * PI);
}

void main() {
  float away = distanceAt(vUv);
  vec3 view = viewPosition(vUv, 1.0);
  float stretch = length(view);
  vec3 direction = mat3(cameraWorld) * (view / stretch);
  vec3 eye = cameraWorld[3].xyz;
  float end = min(away * stretch, reach);
  float towards = phase(dot(direction, sunDirection));

  float light = 0.0;
  float through = 1.0;
  float before = 0.0;
  float noise = pixelNoise(gl_FragCoord.xy);
  for (int i = 0; i < STEPS; i++) {
    // Steps grow with distance, because near shafts are seen in more detail.
    float t = (float(i) + noise) / float(STEPS);
    float along = end * t * mix(1.0, t, 0.5);
    float size = along - before;
    before = along;
    vec3 p = eye + direction * along;

    float sun, sky;
    vec3 lamps;
    structureLight(p, sun, sky, lamps);
    // The baked light belongs to the ground. High above it, only hills count.
    sun = mix(sun, 1.0, smoothstep(ground + 12.0, ground + 40.0, p.y));
    vec4 place = shadowMatrix * vec4(p, 1.0);
    if (place.x > 0.0 && place.x < 1.0 && place.y > 0.0 && place.y < 1.0 && place.z < 1.0 && shadowArea.z > 0.0) {
      sun *= texture(shadowMap, place.xyz);
    }
    vec2 drift = p.xz / 47.0 + p.y / 19.0 + vec2(time * 0.012, time * 0.007);
    float density = 0.0023 * exp(-max(p.y - ground, 0.0) / 16.0) * (0.45 + 1.1 * textureLod(noiseMap, drift, 0.0).r);
    through *= exp(-density * size);
    light += sun * density * size * through;
  }
  gl_FragColor = vec4(sunColor * light * towards, away);
}`
