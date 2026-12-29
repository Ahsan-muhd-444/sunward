import { Color, MeshStandardMaterial, Vector4, type IUniform } from 'three';
import { CALM, calmShared } from '../calm';
import { FAST_NOISE, noiseUniform } from '../gl/noise';

/** Uniforms shared by all hulls. The stage changes them once per frame for everything. */
export const hullShared: Record<string, IUniform> = {
  uTime: { value: 0 },
  uRimColor: { value: new Color(0x9fd8e0) },
  uRim: { value: 0.6 },
  uGlow: { value: 1 },
  uNoise: noiseUniform,
  ...calmShared,
};

const VERTEX_HEAD = /* glsl */ `
#include <common>
attribute vec4 aMat;
varying vec4 vMat;
varying vec3 vObj;
varying vec3 vObjN;
varying vec4 vFx;
#ifdef USE_INSTANCING
attribute vec4 iFx;
#else
uniform vec4 uFx;
#endif
`;

const VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
vMat = aMat;
vObj = position;
vObjN = normal;
#ifdef USE_INSTANCING
vFx = iFx;
#else
vFx = uFx;
#endif
`;

const FRAGMENT_HEAD = /* glsl */ `
#include <common>
varying vec4 vMat;
varying vec3 vObj;
varying vec3 vObjN;
varying vec4 vFx;
uniform float uTime;
uniform vec3 uRimColor;
uniform float uRim;
uniform float uGlow;
uniform float uPanelScale;
uniform float uHaze;
uniform float uSelf;
${CALM}
${FAST_NOISE}
float h2(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }

/**
 * Panel lines. Every cell of a coarse grid is cut into smaller plates at random positions, the way
 * real aircraft skins look. The pattern is the same left and right.
 * x: groove, y: random value per plate, z: how close the edge of the plate is, w: rivets along the edge.
 */
vec4 plates(vec3 p, vec3 n) {
  vec3 an = abs(n);
  p.x = abs(p.x);
  vec2 uv = an.y >= an.x && an.y >= an.z ? p.xz : (an.x > an.z ? p.zy : p.xy);
  float scale = uPanelScale * .4;
  vec2 g = uv * scale + 31.;
  vec2 org = floor(g), size = vec2(1.);
  vec2 f = g - org;
  for (int i = 0; i < 4; i++) {
    float k = float(i) * 5.3;
    vec2 id = org * 7.13 + k;
    if (i > 0 && h2(id + 1.7) < .3) break;
    float s = mix(.3, .7, h2(id + 3.1));
    if (size.x * mix(.75, 1.7, h2(id + 9.4)) > size.y) {
      float c = size.x * s;
      if (f.x < c) size.x = c; else { f.x -= c; org.x += c; size.x -= c; }
    } else {
      float c = size.y * s;
      if (f.y < c) size.y = c; else { f.y -= c; org.y += c; size.y -= c; }
    }
  }
  vec2 d = min(f, size - f) / scale;
  float e = min(d.x, d.y);
  float aa = max(fwidth(uv.x), fwidth(uv.y));
  float width = .015 / uPanelScale;
  float line = 1. - smoothstep(width * .4, width + aa * .7, e);
  line *= clamp(width * 2.2 / max(aa, 1e-5), 0., 1.);
  // One rivet every little way along the edge. Too far away to see, they fade instead of flickering.
  float pitch = .085 / uPanelScale, dot2 = .011 / uPanelScale;
  vec2 along = d.x < d.y ? vec2(d.x, f.y / scale) : vec2(d.y, f.x / scale);
  float rivet = length(vec2(along.x - .04 / uPanelScale, (fract(along.y / pitch) - .5) * pitch));
  rivet = (1. - smoothstep(dot2 * .6, dot2 + aa * .5, rivet)) * clamp(dot2 * 1.6 / max(aa, 1e-5) - .5, 0., 1.);
  return vec4(line, h2(org * 13.7 + 3.7), 1. - smoothstep(0., .11 / uPanelScale, e), rivet);
}
vec3 bump(vec3 view, vec3 n, float height, float face) {
  vec3 sx = dFdx(view), sy = dFdy(view);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * face;
  vec2 dh = vec2(dFdx(height), dFdy(height));
  vec3 g = sign(det) * (dh.x * r1 + dh.y * r2);
  return normalize(abs(det) * n - g);
}
`;

const COLOR = /* glsl */ `
#include <color_fragment>
vec4 plate = plates(vObj, vObjN);
float panel = vMat.w * (1. - step(.001, vMat.z));
float grime = vfbm(vObj * 2.3 * uPanelScale);
// Long streaks left by the air stream.
float streak = vnoise(vec3(vObj.x * 9., vObj.y * 9., vObj.z * .9) * uPanelScale * .4);
diffuseColor.rgb *= 1. + (plate.y - .5) * .2 * panel;
diffuseColor.rgb *= 1. - plate.x * .55 * panel;
diffuseColor.rgb *= 1. - plate.w * .3 * panel;
// Dirt collects at the joints, and the paint wears off there first: bare metal shines through in small chips.
float fine = vnoise(vObj * vec3(17., 17., 11.) * uPanelScale);
diffuseColor.rgb *= 1. - plate.z * smoothstep(.35, .75, grime) * .3 * panel;
float chip = smoothstep(.77, .82, fine * .46 + grime * .62 + plate.z * .17) * panel * (1. - vMat.x);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46, .47, .48), chip * .85);
diffuseColor.rgb *= mix(1., .74 + grime * .42 + streak * .16, panel * .8);
// Damage: soot spreads over the hull and embers glow in the cracks.
float soot = smoothstep(.62 - vFx.y * .5, .8 - vFx.y * .35, vfbm(vObj * 1.6 + 4.)) * step(.01, vFx.y);
diffuseColor.rgb *= 1. - soot * .85;
// Elite ships are on fire: bright paint turns orange, the dark gaps stay dark.
float paint = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .055, .0) * (.85 + .5 * grime), vFx.w * .94 * step(vMat.z, .001) * smoothstep(.03, .1, paint));
`;

const ROUGHNESS = /* glsl */ `
float roughnessFactor = clamp(vMat.y + (plate.y - .5) * .16 * panel + plate.x * .15 * panel + (grime - .45) * .42 * panel - chip * .22 + soot * .4, .06, 1.);
`;
const METALNESS = /* glsl */ `
float metalnessFactor = clamp(vMat.x + chip * .8 - soot * .5, 0., 1.);
`;
const NORMAL = /* glsl */ `
#include <normal_fragment_maps>
if (panel > .01) normal = bump(-vViewPosition, normal, (plate.w * .0016 - plate.x * .003 - chip * .0009) * panel / uPanelScale, faceDirection);
`;
const EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
float lit = step(.001, vMat.z);
totalEmissiveRadiance += mix(vColor.rgb, vec3(1., .72, .3), vFx.w * .7) * vMat.z * uGlow * (.75 + vFx.z * 2.4) * lit;
// Lamps are hottest where they face the camera, so they look round and not like stickers.
float facing = saturate(dot(normal, normalize(vViewPosition)));
totalEmissiveRadiance *= mix(1., mix(.32, 1.25, facing * facing), lit);
totalEmissiveRadiance += vec3(1., .8, .55) * vMat.z * uGlow * pow(facing, 6.) * .16 * lit;
diffuseColor.rgb *= 1. - lit * .85;
float crack = smoothstep(.06, .0, abs(vfbm(vObj * 3.1 + 9.) - .43)) * soot;
totalEmissiveRadiance += vec3(3.2, .75, .12) * crack * (.6 + .4 * sin(uTime * 7. + vObj.x * 9.));
`;
const RIM = /* glsl */ `
vec3 viewN = normalize(vViewPosition);
float edge = pow(1. - saturate(dot(normal, viewN)), 3.2);
outgoingLight += uRimColor * uRim * edge * (1. - lit) * (.35 + .65 * saturate(normal.y * .5 + .5));
// Dangerous things give off a little light of their own, so no shadow can hide them.
outgoingLight += diffuseColor.rgb * uSelf * (1. - lit);
// Charging enemies heat up, hit enemies flash.
outgoingLight += vec3(1., .26, .16) * vFx.z * edge * 2.2;
outgoingLight = mix(outgoingLight, vec3(2.4, 2.1, 1.7), vFx.x * (.06 + .5 * edge));
#ifdef USE_FOG
if (uHaze > 0.) outgoingLight = calm(mix(outgoingLight, fogColor, uHaze));
#endif
#include <opaque_fragment>
`;

/**
 * The metal of every ship. Based on the standard PBR material, with paint, panel lines, dirt,
 * battle damage, hit flashes and a coloured rim that keeps dark ships readable.
 */
export const createHullMaterial = (
  options: { panelScale?: number; envMapIntensity?: number; haze?: number; self?: number } = {},
): HullMaterial =>
  new HullMaterial(options.panelScale ?? 1, options.envMapIntensity ?? 1, options.haze ?? 0, options.self ?? 0);

export class HullMaterial extends MeshStandardMaterial {
  /** flash, damage, charge, elite. Only used when the mesh is not instanced. */
  readonly fx = new Vector4(0, 0, 0, 0);
  private readonly panelScale: number;
  /** 0..1, how much the thing fades into the haze. For scenery far below the fight. */
  private readonly haze: number;
  /** How much light it gives off by itself. For everything that can hurt the player. */
  private readonly self: number;

  constructor(panelScale: number, envMapIntensity: number, haze = 0, self = 0) {
    super({ name: 'hull', vertexColors: true, metalness: 1, roughness: 1, envMapIntensity });
    this.panelScale = panelScale;
    this.haze = haze;
    this.self = self;
    const own = {
      uFx: { value: this.fx },
      uPanelScale: { value: panelScale },
      uHaze: { value: haze },
      uSelf: { value: self },
    };
    this.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, hullShared, own);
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
        .replace('#include <opaque_fragment>', RIM);
    };
    this.customProgramCacheKey = () => 'hull';
  }

  /** Copy with its own damage and flash values, sharing the compiled shader. */
  variant(): HullMaterial {
    return new HullMaterial(this.panelScale, this.envMapIntensity, this.haze, this.self);
  }
}
