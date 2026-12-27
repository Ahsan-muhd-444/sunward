import { Color, Group, ShaderMaterial, Vector2 } from 'three';
import { CALM, calmShared } from '../calm';
import { FAST_NOISE, noiseUniform } from '../gl/noise';
import { ADDITIVE } from '../gl/quads';
import { hang, release, type Marvel } from './common';
import type { MarvelLook } from './looks';

const DEG = Math.PI / 180;
/** Seconds for a whole turn. Two beams mean that light passes every half of it. */
const TURN = 15;
/** Where the planet is, as an angle in the plane of the rings. */
const TARGET = 1.05;

const VERTEX = /* glsl */ `
uniform float uReach;
varying vec2 vP;
void main() { vP = position.xy * uReach; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
`;

/** Lengths are measured in radii of the outermost ring of dust. */
const FRAGMENT = /* glsl */ `
varying vec2 vP;
uniform float uTime, uPhase, uPower, uFree;
uniform vec2 uHigh, uLean; // cos and sin of the height above the rings, and of their lean
uniform vec3 uDust, uSteel, uIce, uWhite;
${CALM}
${FAST_NOISE}
const float TAU = 6.2831853;

/** One thin ring. It never gets thinner than a pixel, it only gets fainter. */
float hoop(float r, float at, float width, float px) {
  float w = max(width, px);
  float d = (r - at) / w;
  return exp(-d * d) * width / w;
}

/** A cone of light that starts at the star. t is the way along it, off the distance from its middle. */
float cone(float t, float off, float px) {
  float w = .0035 + t * .021;
  float wide = max(w, px);
  float d = off / wide;
  return exp(-d * d) * (w / wide) / (.05 + t * 1.15);
}

void main() {
  vec2 p = vec2(vP.x * uLean.x + vP.y * uLean.y, vP.y * uLean.x - vP.x * uLean.y);
  float d = length(p);
  float px = fwidth(d) * .75;
  // The same place in the flat plane of the rings.
  vec2 q = vec2(p.x, -p.y / uHigh.y);
  float r = length(q);
  float pr = max(fwidth(r), px);
  float ang = atan(q.y, q.x);

  // The beam goes around like the light of a lighthouse, and the dust glows on for a while after it.
  float since = mod(uPhase - ang, TAU * .5);
  float glow = exp(-since * 2.1) * smoothstep(0., .05, since) + exp(-pow(min(since, TAU * .5 - since) * 13., 2.)) * 2.;
  // Dust between us and the star is brighter than the dust behind it.
  float front = .55 + .45 * q.y / max(r, 1e-3);

  float grain = .55 + .9 * vnoise(vec3(q * 9. / max(r, .3) * .55, r * 3.));
  float rings = hoop(r, .34, .0032, pr) * 1.1 + hoop(r, .36, .0016, pr) * .6 + hoop(r, .585, .004, pr) + hoop(r, .61, .0018, pr) * .7
    + hoop(r, .632, .0012, pr) * .5 + hoop(r, .985, .0045, pr) * .9 + hoop(r, 1.02, .002, pr) * .55;
  // A fine haze of dust fills the plane between the rings.
  float fine = smoothstep(.03, .004, pr);
  float sheet = (.45 + (vnoise(vec3(r * 31., 1., 1.)) - .5) * .9 + (vnoise(vec3(r * 97., 5., 1.)) - .5) * .7 * fine) * smoothstep(.12, .3, r) * smoothstep(1.35, .7, r);
  sheet = max(sheet, 0.);
  // A star that burns again shines on all of it at once, and its light is warm.
  vec3 day = vec3(1., .82, .56);
  float lit = .1 / (r * r + .12) * (1. + 5. * uFree) + glow * .85 / (r + .25) * (1. - .5 * uFree);
  float hit = clamp(glow * .8, 0., 1.);
  vec3 col = mix(uSteel, uIce, hit) * rings * grain * 1.5 + mix(uDust, uIce, hit * .7) * sheet * .1;
  col = mix(col, day * dot(col, vec3(.4)) * 1.5, uFree * .75) * lit * front * uPower;

  // Two beams, one towards each side.
  vec2 dir = vec2(cos(uPhase), sin(uPhase));
  vec2 b = vec2(dir.x, -dir.y * uHigh.y);
  float len2 = dot(b, b);
  float t = dot(p, b) / len2;
  float off = abs(p.x * b.y - p.y * b.x) * inversesqrt(len2);
  float way = abs(t);
  // The beam that points towards us shines much brighter, because the dust throws light forward.
  float toUs = sign(t) * dir.y * uHigh.x;
  float dust = .5 + .75 * vfbm(vec3(p * 7. - b * sign(t) * uTime * .12, uTime * .03));
  float beam = cone(way, off, px) * dust * (1.05 + .85 * toUs) * inversesqrt(len2 + .08);
  beam += cone(way, off * .22, px) * .05;
  col += mix(mix(uIce, uWhite, exp(-way * 3.)), day, uFree * .6) * beam * .21 * (1. - .55 * uFree) * smoothstep(2.6, .3, way) * uPower;

  // The star itself: no larger than a point, and too bright to look at.
  float swell = 1. + .3 * pow(abs(dir.y), 6.);
  float core = .0062 * (1. + 2. * uFree);
  float disc = smoothstep(core + px, core - px * .5, d);
  float halo = .00042 / (d * d + .0006) + .0065 / (d + .03) * exp(-d * 3.4);
  halo += uFree * (.0016 / (d * d + .002) + .03 / (d + .06) * exp(-d * 2.6));
  col += mix(uWhite, day, uFree * .7) * (disc * 26. + halo * swell) * uPower;
  col += mix(uSteel, day, uFree) * .035 * (1. + uFree) * exp(-d * 2.2) * uPower;
  gl_FragColor = vec4(calm(max(col, 0.)), 1.);
}
`;

/** A dead star, no larger than a point, whose two beams sweep over rings of dust. */
export class Pulsar implements Marvel {
  readonly group = new Group();
  readonly shines = true;
  flash = 0;
  private readonly material: ShaderMaterial;
  /** Whoever arrives sees a beam pass over the planet right away. */
  private phase = TARGET - 0.45;
  private last = NaN;

  constructor(look: MarvelLook) {
    const [dust, steel, ice, white] = look.colors;
    const [high, lean] = look.tilt;
    this.material = new ShaderMaterial({
      name: 'pulsar',
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uReach: { value: 1 },
        uHigh: { value: new Vector2(Math.cos(high * DEG), Math.sin(high * DEG)) },
        uLean: { value: new Vector2(Math.cos(lean * DEG), Math.sin(lean * DEG)) },
        uDust: { value: new Color(dust) },
        uSteel: { value: new Color(steel) },
        uIce: { value: new Color(ice) },
        uWhite: { value: new Color(white) },
        uTime: { value: 0 },
        uPhase: { value: 0 },
        uPower: { value: 1 },
        uFree: { value: 0 },
        uNoise: noiseUniform,
        ...calmShared,
      },
      ...ADDITIVE,
    });
    const { mesh, reach } = hang(this.material, look.yaw, look.pitch, look.size);
    this.material.uniforms.uReach!.value = reach;
    mesh.renderOrder = -70;
    this.group.add(mesh);
  }

  /** When the stars come back, this one begins to burn again: warm, and in all directions. */
  get burst(): number {
    return this.material.uniforms.uFree!.value;
  }

  set burst(v: number) {
    this.material.uniforms.uFree!.value = v;
  }

  update(time: number, light: number, calm: number): void {
    // Its own clock, because it turns more slowly while somebody has to aim.
    const dt = Number.isNaN(this.last) ? 0 : Math.max(0, Math.min(0.1, time - this.last));
    this.last = time;
    this.phase += ((dt * Math.PI * 2) / TURN) * (1 - 0.6 * calm);
    // A beam lies over the dead planet when it points down to the right.
    const off = Math.abs(((this.phase - TARGET + Math.PI / 2) % Math.PI) - Math.PI / 2);
    this.flash = Math.max(Math.exp(-((off / 0.42) ** 2)) * (1 - 0.8 * calm), this.burst * 0.7);
    const u = this.material.uniforms;
    u.uTime!.value = time;
    u.uPhase!.value = this.phase;
    u.uPower!.value = light;
  }

  dispose(): void {
    release(this.group);
  }
}
