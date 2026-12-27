import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  ShaderMaterial,
  type Object3D,
} from 'three';
import { clamp, damp, lerp } from '@/core/math';
import type { Boss } from '@/sim/types';
import { FAST_NOISE, noiseUniform } from '../../gl/noise';
import { SILL } from '../../models/bosses/pharos';
import { alive, BossView, CoreGlow, HIT, lerpAngle, openAt, Piece, SOFT } from './base';

const LIGHT_VERTEX = /* glsl */ `
varying float vAlong;
varying vec3 vN;
varying vec3 vView;
varying vec3 vAt;
void main() {
  vAlong = uv.y;
  // Both in the space of the model. There the cone is round, no matter how flat it is drawn.
  vN = normal;
  vView = (inverse(modelViewMatrix) * vec4(0., 0., 0., 1.)).xyz - position;
  vAt = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;
const LIGHT_FRAGMENT = /* glsl */ `
varying float vAlong;
varying vec3 vN;
varying vec3 vView;
varying vec3 vAt;
uniform float uPower, uTime;
uniform vec3 uColor;
${FAST_NOISE}
void main() {
  // Brightest in the middle, where one looks through the most of it. At its sides it ends in nothing.
  float deep = pow(min(abs(dot(normalize(vN), normalize(vView))), 1.), 2.4);
  float fade = pow(clamp(1. - vAlong, 0., 1.), 2.2) * smoothstep(0., .04, vAlong);
  float dust = .55 + .9 * vfbm(vec3(vAt.xy * .5, vAt.z * .22 - uTime * 1.1));
  gl_FragColor = vec4(uColor * deep * fade * dust * uPower, 1.);
}
`;

/** Length and radius of the cone of light, before BOSS_SIZE. */
const REACH = 13;
const beamModel = (): CylinderGeometry => {
  const g = new CylinderGeometry(3.6, 1.25, REACH, 40, 1, true);
  // The narrow end is at the lamp, the wide one far in front of it.
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, REACH / 2);
  return g;
};
let model: CylinderGeometry | null = null;

/** The light that a lamp throws through the dust. It only shows where the lamp looks. */
class LightCone {
  readonly mesh: Mesh<CylinderGeometry, ShaderMaterial>;

  constructor(parent: Object3D) {
    this.mesh = new Mesh(
      (model ??= beamModel()),
      new ShaderMaterial({
        name: 'light-cone',
        vertexShader: LIGHT_VERTEX,
        fragmentShader: LIGHT_FRAGMENT,
        uniforms: {
          uPower: { value: 1 },
          uTime: { value: 0 },
          uColor: { value: new Color(1, 0.6, 0.26) },
          uNoise: noiseUniform,
        },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    this.mesh.name = 'light';
    this.mesh.renderOrder = 13;
    parent.add(this.mesh);
  }

  set(power: number, time: number): void {
    this.mesh.visible = power > 0.01;
    this.mesh.material.uniforms.uPower!.value = power;
    this.mesh.material.uniforms.uTime!.value = time % 100;
  }
}

const KEYS = ['lens0', 'lens1', 'lens2'] as const;
/** How far the roof rises when the lamp opens. */
const LIFT = 0.8;

/** A lighthouse in the deep. The jaws on its head point to where it looks. */
export class PharosView extends BossView {
  private readonly tower = new Piece('pharosTower', this.body, 1.1);
  private readonly ring = new Piece('pharosRing', this.body);
  /** Everything that turns with the lamp. */
  private readonly turning = new Group();
  private readonly roof = new Piece('pharosRoof', this.turning);
  private readonly head = new Piece('pharosHead', this.turning);
  private readonly core = new CoreGlow(2.5, this.turning);
  private readonly blinds = [1, -1].map((side) => {
    const blind = new Piece('pharosBlind', this.turning);
    blind.scale.x = side;
    return blind;
  });
  private readonly bolt = new Piece('pharosBolt', this.turning);
  private readonly cone = new LightCone(this.turning);
  /** The second arm of its light. It only burns while the lamp goes round. */
  private readonly back = new LightCone(this.turning);
  private readonly lenses = KEYS.map((key) => {
    const piece = this.loose('pharosLens');
    this.pieces.set(key, piece);
    return piece;
  });
  private round = 0;
  private last = 0;

  constructor(size: number) {
    super(size);
    this.body.add(this.turning);
    this.pieces.set('lamp', this.core.mesh);
    this.cone.mesh.position.z = 2.4;
    this.back.mesh.position.z = -2.4;
    this.back.mesh.rotation.y = Math.PI;
  }

  protected animate(b: Boss, alpha: number, time: number): void {
    const dt = clamp(time - this.last, 0, 0.1);
    this.last = time;
    const lamp = this.part(b, 'lamp');
    const open = openAt(b, alpha);
    const hurt = clamp(1 - b.hp / b.maxHp, 0, 1);
    this.tower.look.fx.set(0, hurt * 0.7, b.rage * 0.3, 0);
    this.head.look.fx.set(lamp.flash * 0.16, (1 - lamp.hp / lamp.maxHp) * 0.8, lamp.charge * 0.7 + b.rage * 0.2, 0);
    this.ring.look.fx.set(0, hurt * 0.6, b.rage * 0.3, 0);
    this.ring.rotation.y = lerp(b.pspin, b.spin, alpha);

    this.ride(this.turning, lamp, b, alpha);
    this.turning.rotation.y = lerpAngle(lamp.pangle, lamp.angle, alpha);
    this.core.mesh.visible = alive(lamp) || b.state === 'dying';
    this.core.set(0.35 + open * 0.42 + lamp.charge * 0.5 + b.rage * 0.12, lamp.flash * SOFT, time);
    this.roof.look.fx.copy(this.head.look.fx);
    this.roof.position.y = open * LIFT;
    // The blinds fold up on the floor. A little light gets out between them when the lamp warms up.
    const height = 1 - open * 0.86;
    for (let i = 0; i < 2; i++) {
      const blind = this.blinds[i]!;
      const s = i === 0 ? 1 : -1;
      blind.scale.y = height;
      blind.position.set(s * lamp.charge * (1 - open) * 0.08, SILL * (1 - height), 0);
      blind.look.fx.set(lamp.flash * HIT, 0, lamp.charge * 0.8 * (1 - open), 0);
    }
    // The bolt turns, then it slides up under the roof.
    this.bolt.position.set(0, open * (2.35 + LIFT), 3.3 + open * 0.75);
    this.bolt.rotation.set(-open * 0.9, 0, clamp(open * 3, 0, 1) * Math.PI);
    this.bolt.look.fx.copy(this.blinds[0]!.look.fx);

    // Closed, the light only finds its way through the gap between the blinds.
    const lit = lamp.state === 'dead' ? 0 : 1;
    this.round = damp(this.round, b.vars.turn === 0 ? 0 : 1, 6, dt);
    this.cone.mesh.scale.x = lerp(0.16, 1, open);
    this.cone.set((0.3 + open * 0.35 + lamp.charge * 1.3 + b.rage * 0.25) * lit, time);
    this.back.set((this.round * (0.5 + lamp.charge) + b.rage * 0.35) * open * lit, time);

    for (let i = 0; i < 3; i++) {
      const p = this.part(b, KEYS[i]!);
      const piece = this.lenses[i]!;
      piece.visible = alive(p);
      piece.follow(p, alpha);
      piece.show(p);
    }
  }
}
