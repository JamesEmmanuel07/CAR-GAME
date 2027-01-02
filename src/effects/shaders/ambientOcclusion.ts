import { DEPTH_TOOLS } from '../passes.ts'

/**
 * Ground-truth ambient occlusion (Jimenez et al. 2016): from every pixel it
 * searches the depth buffer for the horizon on both sides and integrates the
 * open part of the sky between them.
 *
 * Green holds contact shadows: a short walk towards the sun through the same
 * depth buffer, which catches what is too small for the shadow map. Blue holds
 * the distance, which later passes use to keep edges sharp.
 */
export const AMBIENT_OCCLUSION = /* glsl */ `
${DEPTH_TOOLS}
uniform vec2 texel;
uniform vec3 sunDirection;
uniform mat4 projection;
#define HALF_PI 1.57079633
const float RADIUS = 1.1;
const float FADE_FROM = 60.0;
const float FADE_TO = 130.0;

void main() {
  float away = distanceAt(vUv);
  gl_FragColor = vec4(1.0, 1.0, away, 1.0);
  if (away > FADE_TO) return;
  vec3 place = viewPosition(vUv, away);

  // The surface's direction, from whichever neighbours lie on the same surface.
  float l = distanceAt(vUv - vec2(texel.x, 0.0)), r = distanceAt(vUv + vec2(texel.x, 0.0));
  float d = distanceAt(vUv - vec2(0.0, texel.y)), u = distanceAt(vUv + vec2(0.0, texel.y));
  vec3 across = abs(l - away) < abs(r - away)
    ? place - viewPosition(vUv - vec2(texel.x, 0.0), l)
    : viewPosition(vUv + vec2(texel.x, 0.0), r) - place;
  vec3 upwards = abs(d - away) < abs(u - away)
    ? place - viewPosition(vUv - vec2(0.0, texel.y), d)
    : viewPosition(vUv + vec2(0.0, texel.y), u) - place;
  vec3 normal = normalize(cross(across, upwards));
  vec3 toEye = normalize(-place);

  float noise = pixelNoise(gl_FragCoord.xy);
  float noise2 = fract(noise * 7.13 + gl_FragCoord.x * 0.5);
  // The radius in the picture, limited so that close surfaces do not search half the screen.
  vec2 reach = min(vec2(RADIUS / away) / viewScale * 0.5, vec2(0.11) * vec2(viewScale.y / viewScale.x, 1.0));
  float radius = reach.y * 2.0 * viewScale.y * away;
  float open = 0.0;
  for (int k = 0; k < DIRECTIONS; k++) {
    float angle = (float(k) + noise) * PI / float(DIRECTIONS);
    vec3 line = vec3(cos(angle), sin(angle), 0.0);
    vec3 level = line - dot(line, toEye) * toEye;
    vec3 axis = normalize(cross(level, toEye));
    vec3 flatNormal = normal - axis * dot(normal, axis);
    float size = length(flatNormal) + 1e-5;
    float cosine = clamp(dot(flatNormal, toEye) / size, 0.0, 1.0);
    float tilt = sign(dot(level, flatNormal)) * acos(cosine);
    for (int side = 0; side < 2; side++) {
      float way = side == 0 ? -1.0 : 1.0;
      float lowest = cos(tilt + way * HALF_PI);
      float horizon = lowest;
      for (int j = 0; j < STEPS; j++) {
        float t = (float(j) + noise2) / float(STEPS);
        vec2 uv = vUv + way * line.xy * reach * (t * t + 0.02);
        vec3 gap = viewPosition(uv, distanceAt(uv)) - place;
        float far = dot(gap, gap);
        float found = dot(gap, toEye) * inversesqrt(far + 1e-6);
        // Things farther away than the radius count for less and less.
        horizon = max(horizon, mix(lowest, found, clamp(1.5 - 1.5 * far / (radius * radius), 0.0, 1.0)));
      }
      float h = tilt + clamp(way * acos(clamp(horizon, -1.0, 1.0)) - tilt, -HALF_PI, HALF_PI);
      open += size * (cosine + 2.0 * h * sin(tilt) - cos(2.0 * h - tilt)) * 0.25;
    }
  }
  open = clamp(open / float(DIRECTIONS), 0.0, 1.0);
  float fade = smoothstep(FADE_TO, FADE_FROM, away);
  gl_FragColor.r = mix(1.0, open, fade);

  // Contact shadows, for surfaces that face the sun and are close enough to see them.
  float near = smoothstep(45.0, 25.0, away);
  if (near > 0.0 && dot(normal, sunDirection) > 0.02) {
    float blocked = 0.0;
    vec3 from = place + normal * (0.01 + away * 0.0015);
    for (int j = 0; j < 7; j++) {
      vec3 p = from + sunDirection * (float(j) + noise) / 7.0 * 0.45;
      vec4 clip = projection * vec4(p, 1.0);
      vec2 uv = clip.xy / clip.w * 0.5 + 0.5;
      float behind = -p.z - distanceAt(uv);
      if (behind > 0.006 + away * 0.001 && behind < 0.25) { blocked = 1.0 - float(j) / 9.0; break; }
    }
    gl_FragColor.g = 1.0 - blocked * near * 0.85;
  }
}`

/** Smooths the noise away along one direction, without crossing from one object to another. */
export const OCCLUSION_BLUR = /* glsl */ `
uniform sampler2D source;
uniform vec2 stride;
void main() {
  vec4 middle = texture2D(source, vUv);
  vec2 sum = middle.rg;
  float total = 1.0;
  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    vec4 other = texture2D(source, vUv + stride * float(i));
    float weight = exp(-float(i * i) * 0.12) * max(0.0, 1.0 - abs(other.b - middle.b) / (0.05 + middle.b * 0.025));
    sum += other.rg * weight;
    total += weight;
  }
  gl_FragColor = vec4(sum / total, middle.ba);
}`
