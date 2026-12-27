import { Color, MeshStandardMaterial, type IUniform } from 'three';
import type { SectorLook } from '../backdrop/looks';
import { CALM, calmShared } from '../calm';
import { FAST_NOISE, noiseUniform } from '../gl/noise';
import { hullShared } from './hull';

export const rockShared = {
  uBase: { value: new Color() },
  uLight: { value: new Color() },
  uVein: { value: new Color() },
  uVeinGlow: { value: 0 },
  uIce: { value: 0 },
  uMetal: { value: 0 },
} satisfies Record<string, IUniform>;

/** Gives all rocks the stone of a sector: blue ice, rusty metal or basalt with lava in the cracks. */
export const setRockLook = (look: SectorLook['rock']): void => {
  rockShared.uBase.value.set(look.base);
  rockShared.uLight.value.set(look.light);
  rockShared.uVein.value.set(look.vein);
  rockShared.uVeinGlow.value = look.veinGlow;
  rockShared.uIce.value = look.ice;
  rockShared.uMetal.value = look.metal;
};

const VERTEX_HEAD = /* glsl */ `
#include <common>
attribute float aCavity;
attribute vec4 iFx; // flash, damage, seed, size
varying float vCavity;
varying vec3 vObj;
varying vec3 vWorldN;
varying vec4 vFx;
`;
const VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
vCavity = aCavity;
vObj = position;
vFx = iFx;
vWorldN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
`;
const FRAGMENT_HEAD = /* glsl */ `
#include <common>
varying float vCavity;
varying vec3 vObj;
varying vec3 vWorldN;
varying vec4 vFx;
uniform vec3 uBase, uLight, uVein, uRimColor;
uniform float uVeinGlow, uIce, uMetal, uTime, uRim, uHaze;
${CALM}
${FAST_NOISE}
vec3 rockBump(vec3 view, vec3 n, float height, float face) {
  vec3 sx = dFdx(view), sy = dFdy(view);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * face;
  vec3 g = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
  return normalize(abs(det) * n - g);
}
`;
const COLOR = /* glsl */ `
vec3 rp = vObj * (1.6 + vFx.w * .55) + vFx.z * 23.;
vec4 rn = vnoise4(rp * 2.2);
float grain = vfbm(rp * 7.);
float layers = vnoise(vec3(rp.x * .8, rp.y * 7. + rn.x * 2.5, rp.z * .8));
float tone = clamp(vCavity * .95 + (rn.y - .5) * .55 + (grain - .43) * .9 + (layers - .5) * .3, 0., 1.);
// Rocks that can hit something have no black holes, so they stay one bright shape in front of the dark sky.
vec3 stone = mix(uBase * (uHaze > 0. ? .34 : .56), uBase, smoothstep(.12, .5, tone));
stone = mix(stone, uLight, smoothstep(.55, 1., tone) * .85);
// Frost settles on everything that faces up.
float frost = uIce * smoothstep(.05, .75, vWorldN.y + (rn.z - .5) * .9 + (tone - .5) * .5);
stone = mix(stone, vec3(.78, .93, .96), frost * .75);
// Clear blue ice in the deep places.
float deep = uIce * smoothstep(.42, .12, tone);
stone = mix(stone, vec3(.03, .2, .27), deep * .7);
diffuseColor.rgb = stone;
float scorch = vFx.y;
diffuseColor.rgb *= 1. - scorch * .45 * smoothstep(.3, .7, rn.x);
`;
const ROUGHNESS = /* glsl */ `
float roughnessFactor = clamp(.92 - deep * .75 - frost * .3 - uMetal * smoothstep(.55, .8, tone) * .5 + (grain - .45) * .25, .08, 1.);
`;
const METALNESS = /* glsl */ `
float metalnessFactor = clamp(uMetal * smoothstep(.45, .8, tone + rn.w * .3), 0., 1.);
`;
const NORMAL = /* glsl */ `
#include <normal_fragment_maps>
normal = rockBump(-vViewPosition, normal, (grain * .09 + rn.y * .1) * (.35 + vFx.w * .3), faceDirection);
`;
const EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
float veinN = abs(vfbm(rp * 1.7 + 3.3) * 2.28 - 1.);
float vein = smoothstep(.075, .0, veinN) * smoothstep(.75, .3, tone);
float pulse = .75 + .25 * sin(uTime * 1.9 + vFx.z * 40.);
// Only rocks that can hit something glow, and their dark side gets a little light. Scenery is just stone.
totalEmissiveRadiance += (uVein * uVeinGlow * vein * pulse + stone * .05) * step(uHaze, 0.);
// Damage opens hot cracks.
totalEmissiveRadiance += vec3(3.4, .9, .16) * smoothstep(.09 * scorch, .0, abs(vfbm(rp * 2.6 + 9.) * 2.28 - 1.)) * scorch;
`;
const FINAL = /* glsl */ `
float rimEdge = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
outgoingLight += uRimColor * uRim * rimEdge * (.25 + .75 * saturate(vWorldN.y * .5 + .5)) * mix(1.7, .2, uHaze);
outgoingLight = mix(outgoingLight, vec3(2.2, 1.9, 1.6), vFx.x * (.12 + .5 * rimEdge));
#ifdef USE_FOG
if (uHaze > 0.) outgoingLight = calm(mix(outgoingLight, fogColor, uHaze));
#endif
#include <opaque_fragment>
`;

/**
 * Procedural stone, ice and ore. Used with instancing only.
 * `haze` fades scenery into the background, so it is never mistaken for a rock you can hit.
 */
export const createRockMaterial = (haze = 0): MeshStandardMaterial => {
  const m = new MeshStandardMaterial({ name: 'rock', metalness: 1, roughness: 1 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, rockShared, {
      uTime: hullShared.uTime,
      uRim: hullShared.uRim,
      uRimColor: hullShared.uRimColor,
      uNoise: noiseUniform,
      ...calmShared,
      uHaze: { value: haze },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_HEAD)
      .replace('#include <begin_vertex>', VERTEX_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_HEAD)
      .replace('#include <color_fragment>', COLOR)
      .replace('#include <roughnessmap_fragment>', ROUGHNESS)
      .replace('#include <metalnessmap_fragment>', METALNESS)
      .replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <emissivemap_fragment>', EMISSIVE)
      .replace('#include <opaque_fragment>', FINAL);
  };
  m.customProgramCacheKey = () => 'rock';
  return m;
};
