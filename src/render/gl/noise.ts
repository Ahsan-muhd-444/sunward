import { Data3DTexture, LinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType, type IUniform } from 'three';
import { Rng } from '@/core/rng';

const SIZE = 64;

const createNoiseTexture = (): Data3DTexture => {
  const data = new Uint8Array(SIZE ** 3 * 4);
  const rng = new Rng(20260);
  for (let i = 0; i < data.length; i++) data[i] = Math.floor(rng.next() * 256);
  const t = new Data3DTexture(data, SIZE, SIZE, SIZE);
  t.format = RGBAFormat;
  t.type = UnsignedByteType;
  t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
};

/**
 * Random numbers in a 3D texture, shared by all shaders.
 *
 * Shaders used to compute their noise with hash functions. That looked the same, but Windows
 * needed 13 seconds to compile the nebula, because it unrolled every loop. One texture read does
 * the same job as eight hashes.
 */
export const noiseUniform: IUniform<Data3DTexture> = { value: createNoiseTexture() };

/** Smooth noise with four independent channels, and the usual sums of octaves. */
export const NOISE = /* glsl */ `
uniform highp sampler3D uNoise;
/** Values from -1 to 1. */
vec4 noise4(vec3 p) {
  vec3 i = floor(p), f = p - i;
  f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return textureLod(uNoise, (i + f + .5) / 64., 0.) * 2. - 1.;
}
float noise(vec3 p) { return noise4(p).x * .92; }
const mat3 OCT = mat3(.00, .80, .60, -.80, .36, -.48, -.60, -.48, .64);
float fbm(vec3 p, int octaves) {
  float a = .5, s = 0.;
  for (int i = 0; i < octaves; i++) { s += a * noise(p); p = OCT * p * 2.03 + 3.7; a *= .5; }
  return s;
}
vec3 fbm3(vec3 p, int octaves) {
  float a = .46; vec3 s = vec3(0.);
  for (int i = 0; i < octaves; i++) { s += a * noise4(p).xyz; p = OCT * p * 2.03 + 3.7; a *= .5; }
  return s;
}
/** Sharp crests, for mountains, cracks and filaments. */
float ridged(vec3 p, int octaves) {
  float a = .5, s = 0., w = 1.;
  for (int i = 0; i < octaves; i++) {
    float n = 1. - abs(noise(p));
    n *= n * w;
    s += n * a;
    w = clamp(n * 1.8, 0., 1.);
    p = OCT * p * 2.07 + 5.1;
    a *= .5;
  }
  return s;
}
/** Random values that belong to a whole-number position. */
vec4 rand4(vec3 cell) { return texelFetch(uNoise, ivec3(mod(cell, 64.)), 0); }
/** Distance to the closest and second closest cell point. */
vec2 cells(vec3 p) {
  vec3 i = floor(p), f = p - i;
  float a = 9., b = 9.;
  for (int k = 0; k < 27; k++) {
    vec3 g = vec3(k % 3, (k / 3) % 3, k / 9) - 1.;
    vec3 r = g + rand4(i + g).xyz - f;
    float d = dot(r, r);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return sqrt(vec2(a, b));
}
`;

/** Values from 0 to 1, for shaders that run every frame. */
export const FAST_NOISE = /* glsl */ `
uniform highp sampler3D uNoise;
vec4 vnoise4(vec3 p) {
  vec3 i = floor(p), f = p - i;
  f = f * f * (3. - 2. * f);
  return textureLod(uNoise, (i + f + .5) / 64., 0.);
}
float vnoise(vec3 p) { return vnoise4(p).x; }
float vfbm(vec3 p) { return .5 * vnoise(p) + .25 * vnoise(p * 2.03 + 7.1) + .125 * vnoise(p * 4.1 + 3.7); }
float fhash(vec3 cell) { return texelFetch(uNoise, ivec3(mod(floor(cell), 64.)), 0).x; }
`;
