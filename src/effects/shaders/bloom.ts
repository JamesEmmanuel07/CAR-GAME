/** Keeps what is brighter than white, and averages it so that single bright pixels do not flicker. */
export const BLOOM_START = /* glsl */ `
uniform sampler2D source;
uniform vec2 texel;
vec3 bright(vec2 uv) {
  vec3 c = min(texture2D(source, uv).rgb, vec3(24.0));
  float peak = max(c.r, max(c.g, c.b));
  return c * (max(peak - 1.15, 0.0) / (peak + 1e-4)) / (1.0 + peak * 0.12);
}
void main() {
  gl_FragColor = vec4((bright(vUv + texel) + bright(vUv - texel)
    + bright(vUv + vec2(texel.x, -texel.y)) + bright(vUv + vec2(-texel.x, texel.y))) * 0.25, 1.0);
}`

export const BLOOM_DOWN = /* glsl */ `
uniform sampler2D source;
uniform vec2 texel;
void main() {
  gl_FragColor = texture2D(source, vUv) * 0.5 + 0.125 * (texture2D(source, vUv + texel) + texture2D(source, vUv - texel)
    + texture2D(source, vUv + vec2(texel.x, -texel.y)) + texture2D(source, vUv + vec2(-texel.x, texel.y)));
}`

/** Widens the smaller picture and adds the next larger one. */
export const BLOOM_UP = /* glsl */ `
uniform sampler2D source;
uniform sampler2D larger;
uniform vec2 texel;
void main() {
  vec3 wide = (texture2D(source, vUv + vec2(texel.x, 0.0)) + texture2D(source, vUv - vec2(texel.x, 0.0))
    + texture2D(source, vUv + vec2(0.0, texel.y)) + texture2D(source, vUv - vec2(0.0, texel.y))).rgb * 0.25;
  gl_FragColor = vec4(texture2D(larger, vUv).rgb + wide * 0.85, 1.0);
}`
