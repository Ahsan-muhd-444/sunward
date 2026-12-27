import { Color, Euler, Group, Mesh, PlaneGeometry, Quaternion, ShaderMaterial } from 'three';
import { clamp01, damp, easeOutCubic, lerp, smoothstep, TAU } from '@/core/math';
import { rankOf } from '@/sim/cards';
import { wingmanSpots } from '@/sim/guns';
import { MOON, moonSpot } from '@/sim/powers';
import type { World } from '@/sim/world';
import { Instances } from '../gl/instances';
import { ADDITIVE } from '../gl/quads';
import { createHullMaterial } from '../materials/hull';
import { moonGeometry, wingmanGeometry } from '../models/friends';
import type { Flames } from './flames';

const VERTEX = /* glsl */ `
varying vec2 vP;
void main() {
  vP = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

/** The tails lie a bit lower than the moons, moved along the line of sight, so they never shine through them. */
const LOWER = { y: -1, z: -1.28 };

/** The way of the moons: every one pulls a tail of light behind it. */
const ORBIT = /* glsl */ `
varying vec2 vP;
uniform float uTurned, uCount, uPower, uRadius;
uniform vec3 uTint;
void main() {
  float r = length(vP) * uRadius;
  float a = atan(-vP.y, vP.x);
  float gap = 6.28318 / max(uCount, 1.);
  float behind = mod(uTurned - a, gap);
  float tail = exp(-behind * 1.9) * smoothstep(gap, gap * .7, behind);
  float d = abs(r - ${MOON.distance.toFixed(2)});
  float wide = mix(.05, .5, tail);
  float line = exp(-d * d / (wide * wide));
  gl_FragColor = vec4(uTint * (line * tail * 1.5 + exp(-d * 26.) * .1) * uPower, 1.);
}
`;

/** Size of the moons for a camera that is right next to the plane. Bigger ones would hide it. */
const CLOSE_UP = 0.5;

const MINT = new Color(0x54efd4);
const GOLD = new Color(0xffb648);
const turn = new Quaternion();
const euler = new Euler();

/** Whoever flies with the ship for good: wingmen and moons. */
export class FriendsView {
  readonly group = new Group();
  private readonly hull = createHullMaterial({ panelScale: 3 });
  private readonly wingmen = new Instances(wingmanGeometry(), this.hull, 4, { receive: false });
  private readonly moons = new Instances(moonGeometry(), this.hull, 3, { receive: false });
  private readonly orbit = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      name: 'orbit',
      vertexShader: VERTEX,
      fragmentShader: ORBIT,
      uniforms: {
        uTurned: { value: 0 },
        uCount: { value: 0 },
        uPower: { value: 0 },
        uRadius: { value: MOON.distance + 1.6 },
        uTint: { value: MINT.clone() },
      },
      side: 2,
      ...ADDITIVE,
    }),
  );
  private readonly at = Array.from({ length: 4 }, () => ({ x: 0, z: 0, on: 0 }));
  /** How far each moon has come out of the ship. */
  private readonly out = [0, 0, 0];

  constructor() {
    this.orbit.rotation.x = -Math.PI / 2;
    this.orbit.renderOrder = 13;
    this.orbit.frustumCulled = false;
    this.group.add(this.wingmen.mesh, this.moons.mesh, this.orbit);
  }

  /** Everybody the plane already has is there at once. */
  reset(w: World): void {
    const p = w.player;
    const spots = wingmanSpots(p);
    this.at.forEach((it, i) => {
      const spot = spots[i];
      it.on = spot && p.alive ? 1 : 0;
      it.x = p.x + (spot?.[0] ?? 0);
      it.z = p.z + (spot?.[1] ?? 0);
    });
    for (let i = 0; i < 3; i++) this.out[i] = i < rankOf(p, 'moons') && p.alive ? 1 : 0;
  }

  /** `height` is how high the camera is above the field. */
  update(w: World, alpha: number, dt: number, time: number, flames: Flames, height: number): void {
    const p = w.player;
    const x = lerp(p.px, p.x, alpha);
    const z = lerp(p.pz, p.z, alpha);
    const over = p.overdriveT > 0 || p.starT > 0;
    const tint = over ? GOLD : MINT;

    const spots = wingmanSpots(p);
    this.wingmen.begin();
    this.at.forEach((it, i) => {
      const spot = spots[i];
      const on = p.alive && spot !== undefined;
      if (on && it.on < 0.02) {
        it.x = x + Math.sign(spot[0]) * 12;
        it.z = z + 16;
      }
      it.on = damp(it.on, on ? 1 : 0, on ? 5 : 9, dt);
      if (spot) {
        // A little late, like somebody who flies by eye.
        it.x = damp(it.x, x + spot[0], 17 - i, dt);
        it.z = damp(it.z, z + spot[1], 15 - i, dt);
      }
      if (it.on < 0.03) return;
      const y = Math.sin(time * 2.1 + i * 1.7) * 0.16 - 0.1;
      const bank = p.bank * 0.75 + Math.sin(time * 1.6 + i) * 0.05;
      turn.setFromEuler(euler.set(0, 0, bank));
      this.wingmen.add(it.x, y, it.z, turn, it.on, it.on, it.on, 0, 0, over ? 0.3 : 0, 0);
      flames.add(it.x, y, it.z + 0.9, 0, 0, 1, 1.7 * it.on, 0.15, tint.r * 0.8, tint.g, tint.b, 0.95);
    });
    this.wingmen.end();

    const above = smoothstep(4, 11, height);
    const count = rankOf(p, 'moons');
    const turned = lerp(p.pmoonA, p.moonA, alpha);
    this.moons.begin();
    for (let i = 0; i < 3; i++) {
      this.out[i] = damp(this.out[i]!, i < count && p.alive ? 1 : 0, 4, dt);
      const k = this.out[i]!;
      if (k < 0.02 || count === 0) continue;
      const spot = moonSpot(p, i, turned);
      const { hitT, restT } = p.moons[i]!;
      const pop = 1 + 0.25 * clamp01(hitT / MOON.again) + 0.12 * Math.sin(k * Math.PI);
      const size = easeOutCubic(k) * pop * lerp(CLOSE_UP, 1, above);
      turn.setFromEuler(euler.set(0.5, time * 1.4 + i * 2, 0.3));
      // Dark while it digests a shot, so everybody sees when it is ready again.
      const ready = 1 - clamp01(restT / MOON.pause);
      this.moons.add(
        x + spot.x * k,
        0,
        z + spot.z * k,
        turn,
        size,
        size,
        size,
        hitT > 0.2 ? 0.7 : 0,
        0,
        ready * 0.5,
        0,
      );
    }
    this.moons.end();

    const u = this.orbit.material.uniforms;
    // The tails lie flat on the field. From the side one would only see the edge of the plane that they are drawn on.
    this.orbit.visible = count > 0 && this.out[0]! * above > 0.02;
    if (this.orbit.visible) {
      const size = u.uRadius!.value as number;
      this.orbit.position.set(x, LOWER.y, z + LOWER.z);
      this.orbit.scale.set(size, size, 1);
      u.uTurned!.value = turned % TAU;
      u.uCount!.value = count;
      u.uPower!.value = this.out[0]! * above;
      u.uTint!.value.copy(tint);
    }
  }

  dispose(): void {
    this.wingmen.dispose();
    this.moons.dispose();
    this.orbit.geometry.dispose();
    this.orbit.material.dispose();
    this.hull.dispose();
  }
}
