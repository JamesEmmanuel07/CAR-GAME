/**
 * Lookups into the pictures drawn by `effects/Reflections.ts`. A mirrored
 * picture is taken by a camera below the surface, so a point in the world finds
 * its place in the picture by being projected through that camera.
 */

/** `roadReflection(position, blur)`: rgb, and in alpha how far the picture applies here. */
export const ROAD_MIRROR_PARS = /* glsl */ `
uniform sampler2D roadMirror;
uniform sampler2D carMirror;
uniform mat4 roadMirrorMatrix;
uniform mat4 carMirrorMatrix;
uniform vec4 roadPlane;
vec4 roadReflection(vec3 position, float blur) {
  if (roadPlane.y == 0.0) return vec4(0.0);
  // The road bends away from the mirror plane, which touches it under the car.
  float off = abs(dot(position, roadPlane.xyz) + roadPlane.w);
  float share = 1.0 - smoothstep(0.25, 0.9, off);
  if (share <= 0.0) return vec4(0.0);
  vec4 place = roadMirrorMatrix * vec4(position, 1.0);
  vec3 around = textureLod(roadMirror, place.xy / place.w, blur).rgb;
  place = carMirrorMatrix * vec4(position, 1.0);
  vec4 car = textureLod(carMirror, place.xy / place.w, blur * 0.75);
  return vec4(around * (1.0 - car.a) + car.rgb, share);
}`

export const LAKE_MIRROR_PARS = /* glsl */ `
uniform sampler2D lakeMirror;
uniform mat4 lakeMirrorMatrix;
uniform float lakeMirrored;
vec4 lakeReflection(vec3 position, vec2 ripple, float blur) {
  if (lakeMirrored == 0.0) return vec4(0.0);
  vec4 place = lakeMirrorMatrix * vec4(position, 1.0);
  return vec4(textureLod(lakeMirror, place.xy / place.w + ripple * vec2(0.22, 0.5), blur).rgb, lakeMirrored);
}`

export const CAR_MIRROR_PARS = /* glsl */ `
uniform samplerCube surroundings;
uniform float surroundingsShare;
uniform sampler2D roadMirror;
uniform mat4 roadMirrorMatrix;
uniform vec4 roadPlane;
vec3 carSurroundings(vec3 position, vec3 ray, vec3 facing, float rough) {
  vec3 seen = textureLod(surroundings, ray, rough * 6.0).rgb;
  float upward = smoothstep(0.35, 0.7, facing.y);
  if (upward > 0.0 && roadPlane.y != 0.0) {
    // Scenery is far enough away for one distance to stand for all of it.
    vec4 place = roadMirrorMatrix * vec4(position + ray * 45.0, 1.0);
    if (place.w > 0.0) {
      vec2 uv = place.xy / place.w;
      vec2 rim = min(uv, 1.0 - uv);
      upward *= smoothstep(0.0, 0.12, min(rim.x, rim.y));
      if (upward > 0.0) seen = mix(seen, textureLod(roadMirror, uv, rough * 8.0).rgb, upward);
    }
  }
  return seen;
}`
