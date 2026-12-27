import { Color, Group } from 'three';
import { clamp01, lerp, lerpAngle } from '@/core/math';
import { RAY } from '@/sim/powers';
import type { World } from '@/sim/world';
import { FAST_NOISE, noiseUniform } from '../gl/noise';
import { AXIAL, Quads } from '../gl/quads';

const VERTEX = /* glsl */ `
varying vec2 vQ;
varying vec4 vI; // warning 0..1, burning 0..1, seed, tint
varying vec2 vSize;
${AXIAL}
void main() {
  vQ = position.xy;
  vI = q2;
  float warn = 1. - q2.y;
  float w = mix(q1.y * .5 * 2.6, min(q1.y * .5, .5) * 1.1, step(.5, warn) * step(q2.y, .001));
  vSize = vec2(w, q1.x);
  vec3 dir = vec3(-sin(q0.w), 0., -cos(q0.w));
  gl_Position = axial(q0.xyz, dir, position.xy, w, .6, q1.x);
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vQ;
varying vec4 vI;
varying vec2 vSize;
uniform float uTime, uOver;
uniform vec3 uDanger, uFriend, uGold;
${FAST_NOISE}
void main() {
  float y = (vQ.y * .5 + .5) * vSize.y;
  float x = abs(vQ.x);
  bool friend_ = vI.w > .5;
  vec3 tint = friend_ ? mix(uFriend, uGold, max(uOver, step(1.5, vI.w))) : uDanger;
  if (vI.y < .001) {
    // Warning: thin line with running dashes, getting brighter until it fires
    float line = smoothstep(.34, .05, x);
    float dash = smoothstep(.25, .45, fract(y * .22 - uTime * 3.2)) * smoothstep(1., .8, fract(y * .22 - uTime * 3.2));
    float side = smoothstep(.12, .0, abs(x - .82)) * .45;
    float k = .25 + vI.x * vI.x * 1.5 + step(.75, vI.x) * .5 * sin(uTime * 60.);
    float a = (line * (.35 + dash) + side * vI.x) * k * smoothstep(0., 3., y);
    gl_FragColor = vec4(tint * a * 2.2, line * .3 * vI.x);
    return;
  }
  float grow = vI.y;
  float n = vnoise(vec3(y * .55 - uTime * 26., vQ.x * 1.4, vI.z * 40.));
  float f = vnoise(vec3(y * 1.7 - uTime * 48., vQ.x * 3.5, vI.z * 11.));
  float r = x * 2.6 / max(grow, .02);
  float start = smoothstep(0., .8, y);
  float edge = 1. + (n - .5) * .32;
  float body = smoothstep(edge, edge * .72, r);
  float core = smoothstep(.66 + (f - .5) * .3, .12, r);
  float glow = exp(-max(r - .85, 0.) * 2.6) * smoothstep(1., .82, x);
  vec3 col = tint * body * (2.4 + 1.8 * f) + tint * glow * 1.25;
  col = mix(col, vec3(8.5, 7.2, 6.4) * (friend_ ? vec3(.75, 1., .98) : vec3(1.)), core);
  float a = friend_ ? 0. : max(body, glow * .55);
  gl_FragColor = vec4(col * start * smoothstep(0., .35, grow), a * start * smoothstep(0., .3, grow));
}
`;

/** Laser beams of the bosses and needles, the Lance of the player and the Sunray. */
export class BeamsView {
  readonly group = new Group();
  private readonly quads = new Quads(32, 3, {
    name: 'beams',
    vertex: VERTEX,
    fragment: FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uOver: { value: 0 },
      uDanger: { value: new Color(0xff2040) },
      uFriend: { value: new Color(0x4fead6) },
      uGold: { value: new Color(0xffb83e) },
      uNoise: noiseUniform,
    },
    settings: { depthTest: false },
  });
  private lanceOn = 0;

  constructor() {
    this.quads.mesh.renderOrder = 38;
    this.group.add(this.quads.mesh);
  }

  private push(
    x: number,
    y: number,
    z: number,
    heading: number,
    len: number,
    width: number,
    warn: number,
    burn: number,
    seed: number,
    friend: number,
  ): void {
    const o = this.quads.push();
    if (o < 0) return;
    this.quads.data.set([x, y, z, heading, len, width, 0, 0, warn, burn, seed, friend], o);
  }

  update(w: World, alpha: number, time: number, dt: number, muzzleZ: number): void {
    const { quads } = this;
    quads.uniforms.uTime!.value = time % 60;
    quads.uniforms.uOver!.value = w.player.overdriveT > 0 ? 1 : 0;
    quads.begin();
    for (let i = 0; i < w.beams.count; i++) {
      const b = w.beams.items[i]!;
      const burnAge = b.age - b.warm;
      const burn =
        burnAge < 0 ? 0 : burnAge < b.live ? clamp01(burnAge / 0.07 + 0.12) : clamp01(1 - (burnAge - b.live) / 0.18);
      if (burnAge >= b.live && burn <= 0) continue;
      this.push(
        lerp(b.px, b.x, alpha),
        0,
        lerp(b.pz, b.z, alpha),
        lerpAngle(b.pheading, b.heading, alpha),
        b.len,
        b.width,
        clamp01(b.age / b.warm),
        burn,
        (b.id * 0.618) % 1,
        0,
      );
    }
    const p = w.player;
    const on = p.alive && p.lance.active;
    this.lanceOn = on ? Math.min(1, this.lanceOn + dt * 14) : Math.max(0, this.lanceOn - dt * 12);
    if (this.lanceOn > 0 && p.alive) {
      const x = lerp(p.px, p.x, alpha);
      const z = lerp(p.pz, p.z, alpha) + muzzleZ;
      const flicker = 0.92 + Math.sin(time * 71) * 0.08;
      this.push(
        x,
        0,
        z,
        0,
        Math.max(1, Math.min(70, p.lance.len + muzzleZ + 0.6)),
        Math.max(0.3, p.lance.width) * 1.25,
        1,
        this.lanceOn * flicker,
        0.3,
        1,
      );
    }
    const { ray } = w;
    if (ray.left > 0 && p.alive) {
      const x = lerp(p.px, p.x, alpha);
      const z = lerp(p.pz, p.z, alpha) - 0.6;
      const age = ray.life - ray.left;
      const burn = Math.min(clamp01(age / 0.16 + 0.1), clamp01(ray.left / 0.3));
      const pulse = 1 + 0.06 * Math.sin(time * 47);
      this.push(x, -0.2, z, 0, 72, RAY.width * 1.5 * pulse, 1, burn, 0.71, 2);
      this.push(x, 0.1, z, 0, 72, RAY.width * 0.62, 1, burn * pulse, 0.17, 2);
    }
    quads.end();
  }

  dispose(): void {
    this.quads.dispose();
  }
}
