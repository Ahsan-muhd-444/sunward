import { Mesh, ShaderMaterial, SphereGeometry, Vector3, type Object3D } from 'three';
import { clamp, lerp } from '@/core/math';
import type { Boss } from '@/sim/types';
import { FAST_NOISE, noiseUniform } from '../../gl/noise';
import { EGG, HEART, NECK, RIB_HINGE, SHOULDER, WAIST } from '../../models/bosses/matriarch';
import { alive, BossView, CoreGlow, HIT, openAt, Piece, SOFT } from './base';
import { facing, Limbs } from './limb';

const EGG_VERTEX = /* glsl */ `
varying vec3 vN;
varying vec3 vP;
varying vec3 vView;
void main() {
  vP = position;
  vN = normalMatrix * normal;
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;
const EGG_FRAGMENT = /* glsl */ `
varying vec3 vN;
varying vec3 vP;
varying vec3 vView;
uniform float uHeat, uFlash, uTime, uSeed;
${FAST_NOISE}
void main() {
  vec3 n = normalize(vN), v = normalize(vView);
  float ndv = clamp(dot(n, v), 0., 1.);
  // The place on the round picture that the egg is on the screen
  vec3 right = normalize(cross(vec3(0., 1., 0.), v));
  vec2 d = vec2(dot(n, right), dot(n, cross(v, right)));
  // Something is curled up in there, and it moves.
  float t = uTime * (1. + uHeat * 1.6) + uSeed * 7.;
  float turn = uSeed * 2.4 + sin(t * 1.3) * .5 + sin(t * 3.7) * .16;
  vec2 e = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * (d + vec2(sin(t * .9), cos(t * 1.1)) * .06);
  float a = atan(e.y, e.x);
  float body = abs(length(e) - .3) - mix(.05, .2, smoothstep(-2.6, 2.2, a)) * step(-2.6, a);
  float head = length(e - vec2(-.2, .27)) - .23;
  float inside = 1. - smoothstep(-.05, .09, min(body, head));
  float eye = 1. - smoothstep(.02, .06, length(e - vec2(-.3, .3)));
  // Veins in the skin
  vec3 w = vnoise4(vP * 2. + uSeed).xyz - .5;
  float veins = pow(1. - abs(vfbm(vP * 2.6 + w * 1.4 + uSeed * 3.) * 2.28 - 1.), 9.);
  vec3 col = mix(vec3(.42, .006, .012), vec3(1., .085, .03), smoothstep(.05, .62, ndv));
  col = mix(col, vec3(1., .27, .075), smoothstep(.5, 1., ndv) * (.7 + uHeat * .3));
  col *= 1. - veins * .75;
  col = mix(col, vec3(.09, .003, .004), inside * (.92 - uHeat * .25));
  col = mix(col, vec3(1., .8, .5) * 2., eye * inside);
  col *= 1.7 + uHeat * 2.6 + sin(t * 2.6) * .18;
  // Wet skin
  col += vec3(1., .85, .75) * pow(clamp(dot(n, normalize(v + vec3(-.35, .8, .2))), 0., 1.), 60.) * 1.3;
  gl_FragColor = vec4(mix(col, vec3(4., 3.4, 2.8), uFlash * .45), 1.);
}
`;

let ball: SphereGeometry | null = null;

/** An egg with something alive in it. */
class Egg {
  private readonly mesh: Mesh;
  private readonly material: ShaderMaterial;

  constructor(seed: number, parent: Object3D) {
    this.material = new ShaderMaterial({
      name: 'egg',
      vertexShader: EGG_VERTEX,
      fragmentShader: EGG_FRAGMENT,
      uniforms: {
        uHeat: { value: 0 },
        uFlash: { value: 0 },
        uTime: { value: 0 },
        uSeed: { value: seed },
        uNoise: noiseUniform,
      },
    });
    this.mesh = new Mesh((ball ??= new SphereGeometry(1, 30, 20)), this.material);
    parent.add(this.mesh);
  }

  /** `heat` is how close it is to hatching. */
  set(heat: number, flash: number, time: number): void {
    const { uniforms } = this.material;
    uniforms.uHeat!.value = heat;
    uniforms.uFlash!.value = flash;
    uniforms.uTime!.value = time;
    const r = EGG * (1 + heat * 0.14 + Math.sin(time * 2.3 + uniforms.uSeed!.value * 5) * 0.025);
    this.mesh.scale.set(r, r * (1.06 - heat * 0.04), r);
  }
}

const hinge = new Vector3();
const swung = new Vector3();
const shoulder = new Vector3();
const wrist = new Vector3();
const SIDES = [-1, 1] as const;

/** An insect queen. Her ribs open like a trap as soon as nobody is left to protect her. */
export class MatriarchView extends BossView {
  private readonly torso = new Piece('matriarchBody', this.body);
  private readonly head = new Piece('matriarchHead', this.body);
  private readonly tail = new Piece('matriarchTail', this.body, 1.4);
  private readonly core = new CoreGlow(2.5, this.body);
  private readonly ribs = SIDES.flatMap((side) =>
    [0, 1, 2, 3].map((row) => {
      const mesh = new Piece(row === 0 || row === 3 ? 'matriarchRibEnd' : 'matriarchRib', this.body);
      const up = row < 2 ? 1 : -1;
      mesh.scale.set(side, up, 1);
      mesh.rotation.order = 'YXZ';
      const [x, y, z] = RIB_HINGE[row === 0 || row === 3 ? 0 : 1];
      return { mesh, side, row, hinge: new Vector3(x * side, y * up, z) };
    }),
  );
  /** Two on each side, one points up, one down. */
  private readonly legs = SIDES.flatMap((side) =>
    [0, 1].map((row) => {
      const mesh = new Piece('matriarchLeg', this.body, 1.8);
      mesh.scale.set(side, 1, 1);
      mesh.position.set(side * 1.7, -1.9 + row * 0.5, -0.9 - row * 0.8);
      mesh.rotation.order = 'YZX';
      return { mesh, side, row };
    }),
  );
  private readonly sacs = [0, 1, 2, 3].map((i) => {
    const mesh = new Piece('matriarchSac', this.body);
    this.pieces.set(`sac${i}`, mesh);
    return { key: `sac${i}`, mesh, egg: new Egg(i * 0.37 + 0.1, mesh) };
  });
  private readonly arms = new Limbs('matriarchLink', 2, 7, this.group);
  private readonly claws = SIDES.map((side, i) => {
    const mesh = this.loose('matriarchClaw');
    this.pieces.set(`claw${i}`, mesh);
    const fingers = SIDES.map((s) => {
      const finger = new Piece('matriarchFinger', mesh);
      finger.scale.x = s;
      finger.position.set(s * 0.62, 0, -0.35);
      return finger;
    });
    return { key: `claw${i}`, side, mesh, fingers };
  });

  constructor(size: number) {
    super(size);
    this.pieces.set('heart', this.core.mesh);
    this.head.position.set(...NECK);
    this.head.rotation.order = 'YXZ';
    this.tail.position.set(...WAIST);
  }

  protected animate(b: Boss, alpha: number, time: number): void {
    const heart = this.part(b, 'heart');
    const open = openAt(b, alpha);
    const { rage } = b;
    const hurt = clamp(1 - b.hp / b.maxHp, 0, 1);
    this.torso.look.fx.set(heart.flash * 0.12, hurt * 0.75, heart.charge * 0.5 + rage * 0.3, 0);
    this.head.look.fx.copy(this.torso.look.fx);
    this.tail.look.fx.set(heart.flash * 0.1, hurt * 0.65, rage * 0.35, 0);

    // She keeps an eye on the ship and throws her head back when she takes a deep breath.
    const to = Math.atan2(this.prey.x - b.x, Math.max(4, this.prey.z - b.z));
    this.head.rotation.set(
      0.24 - heart.charge * 0.3 - open * 0.42 + Math.sin(time * 1.7) * 0.05,
      clamp(to, -0.6, 0.6) + Math.sin(time * 0.9) * 0.08,
      Math.sin(time * 1.3) * 0.05,
    );
    // Nothing may be in the way of her heart when it is open.
    this.head.position.set(NECK[0], NECK[1] + open * 0.35, NECK[2] - open * 0.5);
    this.tail.rotation.set(Math.sin(time * 1.15) * 0.09, Math.sin(time * 0.8) * 0.16, 0);

    // Two beats, then a pause
    const pulse = (time * (1.1 + rage * 0.9)) % 1;
    const beat = Math.exp(-pulse * 9) + 0.6 * Math.exp(-Math.abs(pulse - 0.28) * 14);
    this.core.mesh.visible = alive(heart) || b.state === 'dying';
    this.ride(this.core.mesh, heart, b, alpha);
    this.core.mesh.scale.setScalar((2.5 / 2.15) * (0.97 + beat * 0.055 + heart.charge * 0.08));
    this.core.set(0.4 + open * 0.4 + beat * 0.25 + heart.charge * 0.5 + rage * 0.1, heart.flash * SOFT, time);

    for (const { mesh, side, row, hinge: at } of this.ribs) {
      const high = 1.5 - row;
      const shiver = Math.sin(time * 23 + row * 2 + side) * (heart.charge * 0.02 + rage * 0.012);
      const breath = Math.sin(time * 1.9 + row * 0.5) * 0.04;
      mesh.rotation.set(
        open * high * -0.16,
        side * (open * (1.12 - Math.abs(high) * 0.1 + breath) + shiver + 0.012 * beat),
        0,
      );
      hinge.copy(at);
      swung.copy(at).applyQuaternion(mesh.quaternion);
      mesh.position.set(HEART[0] + hinge.x - swung.x, HEART[1] + hinge.y - swung.y, HEART[2] + hinge.z - swung.z);
      mesh.look.fx.set(heart.flash * HIT, hurt * 0.5, heart.charge * 0.8 + rage * 0.25, 0);
    }

    for (const { mesh, side, row } of this.legs) {
      const step = Math.sin(time * (1.4 + row * 0.3) + side + row * 2);
      mesh.rotation.set(
        0,
        side * (row === 0 ? 0.42 : -0.3) + step * 0.05,
        side * (row === 0 ? -0.34 : 0.3) + step * 0.045,
      );
      mesh.look.fx.set(0, hurt * 0.7, rage * 0.3, 0);
    }

    for (let i = 0; i < 4; i++) {
      const { key, mesh, egg } = this.sacs[i]!;
      const p = this.part(b, key);
      mesh.visible = alive(p);
      if (!mesh.visible) continue;
      this.ride(mesh, p, b, alpha);
      mesh.rotation.set(
        Math.sin(time * 1.3 + i) * 0.07,
        Math.sin(time * 0.7 + i) * 0.2,
        Math.sin(time * 1.1 + i * 2) * 0.09,
      );
      mesh.show(p);
      egg.set(p.charge, p.flash, time);
    }

    this.animateArms(b, alpha, time);
  }

  private animateArms(b: Boss, alpha: number, time: number): void {
    this.body.updateMatrix();
    this.arms.begin();
    for (const { key, side, mesh, fingers } of this.claws) {
      const p = this.part(b, key);
      mesh.visible = alive(p);
      if (!mesh.visible) continue;
      const reach = lerp(p.pangle, p.angle, alpha);
      shoulder.set(side * SHOULDER[0], SHOULDER[1], SHOULDER[2]).applyMatrix4(this.body.matrix);
      mesh.position.set(lerp(p.px, p.x, alpha), lerp(p.py, p.y, alpha), lerp(p.pz, p.z, alpha));
      // The wrist is behind the middle of the claw.
      wrist.copy(mesh.position);
      this.arms.add(
        shoulder,
        wrist,
        (2.6 + reach * 2.4) * this.size,
        side * (0.9 - reach * 0.5) * this.size,
        1.25 * this.size,
        0.8 * this.size,
        p.flash * HIT,
        1 - p.hp / p.maxHp,
        p.charge,
      );
      mesh.quaternion.copy(facing(this.arms.tip));
      mesh.show(p);
      // Opens on the way and snaps shut at the end.
      const wide = 0.16 + p.charge * 0.5 + Math.sin(clamp(reach * 1.15, 0, 1) * Math.PI) * 0.6;
      for (let i = 0; i < 2; i++) {
        const finger = fingers[i]!;
        finger.rotation.y = SIDES[i]! * (wide + Math.sin(time * 2.1 + side) * 0.05);
        finger.look.fx.copy(mesh.look.fx);
      }
    }
    this.arms.end();
  }
}
