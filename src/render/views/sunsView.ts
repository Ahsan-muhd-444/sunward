import { AdditiveBlending, Color, Group, Mesh, PlaneGeometry, ShaderMaterial, type Scene } from 'three';
import { clamp01, easeOutCubic, lerp } from '@/core/math';
import { STASIS } from '@/sim/powers';
import { rankOf } from '@/sim/cards';
import type { World } from '@/sim/world';
import { FAST_NOISE, noiseUniform } from '../gl/noise';
import { PREMULTIPLIED } from '../gl/quads';

const FLAT_VERTEX = /* glsl */ `
varying vec2 vP;
void main() {
  vP = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

/** Always looks at the camera. */
const FACING_VERTEX = /* glsl */ `
varying vec2 vP;
uniform float uSize;
void main() {
  vP = position.xy;
  vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.);
  mv.xy += position.xy * uSize;
  gl_Position = projectionMatrix * mv;
  // It covers smoke and light, but as if it was a bit further away: ships stay visible in front of it.
  vec4 back = projectionMatrix * (mv - vec4(0., 0., uSize, 0.));
  gl_Position.z = back.z / back.w * gl_Position.w;
}
`;

/** Light that falls into the hole in long spirals. */
const DISC = /* glsl */ `
varying vec2 vP;
uniform float uTime, uPower, uCore, uReach;
uniform vec3 uHot, uCold;
${FAST_NOISE}
void main() {
  float r = length(vP) * uReach;
  float a = atan(vP.y, vP.x);
  float k = r / uCore;
  float fall = log(max(k, .05)) * 2.4 + uTime * 3.2;
  float arms = .5 + .5 * cos(a * 3. + fall * 2.);
  float fine = vnoise(vec3(cos(a + fall) * 5., sin(a + fall) * 5., k * 3. + uTime * 2.6));
  float grain = vnoise(vec3(cos(a + fall * .8) * 14., sin(a + fall * .8) * 14., k * 5.));
  float disc = exp(-pow(k - 1.05, 2.) * 1.7) * smoothstep(.42, .75, k);
  float far = exp(-(k - 1.) * .85) * smoothstep(1., 1.8, k) * smoothstep(1., .72, length(vP));
  vec3 col = mix(uCold, uHot, clamp(disc * 1.3 + fine * .3, 0., 1.)) * disc * (.5 + fine * 1.7 + grain) * 1.9;
  col += uCold * far * (pow(arms, 4.) * (.35 + fine) + grain * .22) * 1.5;
  gl_FragColor = vec4(col * uPower, disc * .5 * uPower);
}
`;

/** The hole itself: nothing, with a thin line of light that has made it around. */
const HOLE = /* glsl */ `
varying vec2 vP;
uniform float uPower, uTime;
uniform vec3 uHot, uCold;
void main() {
  float r = length(vP) * 1.8;
  float dark = smoothstep(1., .95, r);
  float ring = exp(-abs(r - 1.02) * 26.);
  float halo = exp(-max(r - 1., 0.) * 5.) * smoothstep(1.8, 1.2, r) * (1. - dark);
  float side = .75 + .25 * sin(atan(vP.y, vP.x) * 2. + uTime * 5.);
  vec3 col = mix(uHot, vec3(1.), .5) * ring * 3.4 * side + uCold * halo * .6;
  // Less than no light: it swallows the glow of the ring around it as well.
  col -= vec3(.4) * smoothstep(.99, .86, r);
  gl_FragColor = vec4(col * uPower, dark * uPower);
}
`;

/** Bends the picture around the hole, like a lens. */
const LENS = /* glsl */ `
varying vec2 vP;
uniform float uPower, uTime;
void main() {
  float r = length(vP);
  // Nothing bends inside the hole, otherwise one could look through it.
  float k = smoothstep(1., .2, r) * smoothstep(.15, .36, r);
  vec2 dir = vP / max(r, .001);
  vec2 turn = vec2(-dir.y, dir.x);
  vec2 bend = dir * k * .055 + turn * k * .03 * sin(uTime * 2. + r * 9.);
  gl_FragColor = vec4(bend * uPower, 0., 1.);
}
`;

/** A clock on the field: sixty strokes that go out one after the other until time runs again. */
const CLOCK = /* glsl */ `
varying vec2 vP;
uniform float uLeft, uPower, uTime, uWave;
uniform vec3 uCold;
void main() {
  float r = length(vP);
  float a = fract(atan(vP.x, vP.y) / 6.28318 + 1.);
  float n = a * 60.;
  float five = step(abs(fract(n / 5. + .5) - .5), .09);
  float stroke = smoothstep(.5, .32, abs(fract(n + .5) - .5) * mix(5.4, 3.2, five));
  float band = smoothstep(mix(.27, .255, five), mix(.275, .26, five), r) * smoothstep(.305, .3, r);
  float on = step(a, uLeft);
  float hand = exp(-abs(a - uLeft) * 260.) * smoothstep(.2, .21, r) * smoothstep(.31, .3, r);
  float ring = exp(-abs(r - .315) * 420.) * on;
  // The wave that freezes everything runs over the field once.
  float d = r - uWave;
  float wave = exp(-d * d * 900.) + exp(-max(-d, 0.) * 16.) * step(d, 0.) * .22;
  wave *= smoothstep(1., .75, uWave);
  vec3 col = uCold * (stroke * band * mix(.12, 1.7, on) + ring * .8 + hand * 2.6 + wave * 1.6);
  gl_FragColor = vec4(col * uPower, 0.);
}
`;

const flat = new PlaneGeometry(2, 2);

/** What the Nova key can do besides the Nova: the black hole and the time stop. The Sunray is a beam. */
export class SunsView {
  readonly group = new Group();
  private readonly time = { value: 0 };
  private readonly power = { value: 0 };
  private readonly core = { value: 1 };
  private readonly reach = { value: 1 };
  private readonly size = { value: 1 };
  private readonly lensSize = { value: 1 };
  private readonly clockUniforms = {
    uLeft: { value: 1 },
    uPower: { value: 0 },
    uTime: this.time,
    uWave: { value: 2 },
    uCold: { value: new Color(0x9fe6ff) },
  };
  private readonly holeUniforms = {
    uTime: this.time,
    uPower: this.power,
    uCore: this.core,
    uReach: this.reach,
    uSize: this.size,
    uHot: { value: new Color(0xffd08a) },
    uCold: { value: new Color(0x3fd8c6) },
    uNoise: noiseUniform,
  };
  private readonly disc = this.make('hole-disc', FLAT_VERTEX, DISC, this.holeUniforms, 14);
  private readonly hole = this.make('hole', FACING_VERTEX, HOLE, this.holeUniforms, 21, true);
  private readonly clock = this.make('clock', FLAT_VERTEX, CLOCK, this.clockUniforms, 14);
  private readonly lens = new Mesh(
    flat,
    new ShaderMaterial({
      name: 'lens',
      vertexShader: FACING_VERTEX,
      fragmentShader: LENS,
      uniforms: { uPower: this.power, uTime: this.time, uSize: this.lensSize },
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    }),
  );
  private stillAge = 9;

  constructor(private readonly warp: Scene) {
    this.disc.rotation.x = this.clock.rotation.x = -Math.PI / 2;
    this.lens.frustumCulled = false;
    this.lens.visible = false;
    this.group.add(this.disc, this.hole, this.clock);
    warp.add(this.lens);
  }

  private make(
    name: string,
    vertexShader: string,
    fragmentShader: string,
    uniforms: Record<string, { value: unknown }>,
    order: number,
    depthTest = false,
  ): Mesh<PlaneGeometry, ShaderMaterial> {
    const mesh = new Mesh(
      flat,
      new ShaderMaterial({ name, vertexShader, fragmentShader, uniforms, side: 2, depthTest, ...PREMULTIPLIED }),
    );
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    mesh.visible = false;
    return mesh;
  }

  /** How cold the picture gets while time stands still. 0..1 */
  static frost(w: World): number {
    if (w.stillT > 0) return clamp01(w.stillT / 0.4);
    return clamp01(w.slowT / 0.25) * 0.45;
  }

  update(w: World, alpha: number, time: number, dt: number): void {
    this.time.value = time % 100;
    const { hole, player: p } = w;
    const on = hole.left > 0;
    this.disc.visible = this.hole.visible = this.lens.visible = on;
    if (on) {
      const age = hole.life - hole.left;
      // It falls together at the end.
      const grow = easeOutCubic(clamp01(age / 0.45)) * clamp01(hole.left / 0.3) ** 0.6;
      const breath = 1 + 0.03 * Math.sin(time * 9);
      this.power.value = clamp01(age / 0.15) * clamp01(hole.left / 0.12);
      this.core.value = Math.max(0.05, hole.core * 0.78 * grow * breath);
      this.reach.value = hole.reach;
      this.size.value = Math.max(0.05, hole.core * 0.5 * grow * breath) * 1.8;
      this.lensSize.value = hole.reach * 0.75 * grow;
      this.disc.scale.set(hole.reach, hole.reach, 1);
      this.disc.position.set(hole.x, -0.4, hole.z);
      this.hole.position.set(hole.x, 0, hole.z);
      this.lens.position.copy(this.hole.position);
    }

    const still = w.stillT > 0;
    this.stillAge = still ? this.stillAge + dt : 0;
    this.clock.visible = still;
    if (still) {
      const u = this.clockUniforms;
      const full = STASIS[Math.max(1, rankOf(p, 'stasis')) as 1 | 2 | 3];
      u.uLeft.value = clamp01(w.stillT / full);
      u.uPower.value = clamp01(w.stillT / 0.25);
      u.uWave.value = this.stillAge * 2.1;
      this.clock.position.set(lerp(p.px, p.x, alpha), -0.5, lerp(p.pz, p.z, alpha));
      this.clock.scale.set(17, 17, 1);
    }
  }

  dispose(): void {
    this.warp.remove(this.lens);
    for (const m of [this.disc, this.hole, this.clock, this.lens]) m.material.dispose();
  }
}
