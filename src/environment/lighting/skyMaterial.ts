import { BackSide, ShaderMaterial, type Texture } from 'three'
import { SKY, SUN } from '../environmentConfig.ts'
import { SKY_LIGHT } from './atmosphere.ts'

const list = (values: readonly number[]) => values.map((v) => v.toFixed(4)).join(', ')

/**
 * The sky: the shared gradient, thin high cloud lit from below by the sun, and
 * the sun itself. `forLighting` leaves out the sun, which has its own light, and
 * adds the ground.
 */
export function createSkyMaterial(noise: Texture, forLighting = false) {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: !forLighting,
    defines: forLighting ? { FOR_LIGHTING: '' } : {},
    uniforms: { noiseMap: { value: noise } },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        // Always centred on the camera and behind everything else.
        gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
        gl_Position.z = gl_Position.w * 0.999999;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D noiseMap;
      varying vec3 vDirection;
      ${SKY_LIGHT}
      void main() {
        vec3 direction = normalize(vDirection);
        vec3 color = skyLight(direction);
        float toSun = max(dot(direction, SUN_DIRECTION), 0.0);

        if (direction.y > 0.0) {
          vec2 plane = direction.xz / (direction.y + 0.16);
          vec2 drift = vec2(plane.x * 0.05 + plane.y * 0.02, plane.y * 0.11);
          vec4 broad = texture2D(noiseMap, drift * 0.7);
          vec4 wisps = texture2D(noiseMap, drift * 2.3 + broad.rg * 0.12);
          vec4 fine = texture2D(noiseMap, drift * 7.0 + wisps.ba * 0.1);
          float cloud = broad.r * 0.55 + wisps.g * 0.33 + fine.b * 0.17;
          float cover = smoothstep(0.5, 0.76, cloud) * smoothstep(0.02, 0.2, direction.y);
          float thick = smoothstep(0.58, 0.86, cloud);
          vec3 lit = mix(vec3(0.66, 0.62, 0.64), vec3(1.5, 0.92, 0.55), pow(toSun, 2.5) * 0.9 + 0.1);
          lit = mix(lit, vec3(0.4, 0.4, 0.46), thick * 0.5);
          color = mix(color, lit, cover * 0.72);
        }
        #ifdef FOR_LIGHTING
          color = mix(color, vec3(${list(SKY.ground)}), smoothstep(0.02, -0.06, direction.y));
        #else
          color += vec3(${list(SUN.color)}) * (smoothstep(0.99989, 0.99996, toSun) * 30.0 + pow(toSun, 1400.0) * 2.2);
        #endif
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}
