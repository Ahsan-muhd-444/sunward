import { Group, Vector3 } from 'three';
import { clamp, damp, lerp, smoothstep } from '@/core/math';
import { BOSS_INTRO_TIME } from '@/sim/config';
import type { Boss } from '@/sim/types';
import { alive, BossView, HIT, lerpAngle, openAt, Piece } from './base';
import { facing, Limbs } from './limb';
import { Skin } from './nyxSkin';

const ARMS = 8;
const LINKS = 7;
/** The face leans back, so that it looks at the camera and not at the ground. */
const LEAN = -0.36;
/** The face hangs a little below the plane of the fight. So shots end in it, and its horns stay on the screen. */
const SINK = 0.5;
/** Where the arms begin: in the dark below the eye. */
const ROOT = { radius: 2.1, y: -3.6, z: -0.8 };
/** Seconds that a dead boss needs to fall apart. */
const DYING = 3.4;

const root = new Vector3();

/** The Shroud itself: night with an eye in it. It grows and gets darker with every phase. */
export class NyxView extends BossView {
  private readonly gloom = new Skin('gloom', this.body);
  private readonly cloak = new Skin('cloak', this.body);
  /** Everything around the eye. */
  private readonly face = new Group();
  private readonly crown = new Piece('nyxCrown', this.face, 2.2);
  private readonly socket = new Piece('nyxSocket', this.face);
  private readonly eye = new Skin('eye', this.face);
  private readonly top = new Piece('nyxLidTop', this.face);
  private readonly low = new Piece('nyxLidLow', this.face);
  private readonly arms = new Limbs('nyxLink', ARMS, LINKS, this.group);
  private readonly hands = Array.from({ length: ARMS }, (_, i) => {
    const mesh = this.loose('nyxTip');
    this.pieces.set(`arm${i}`, mesh);
    return { key: `arm${i}`, mesh };
  });
  private yaw = 0;
  private last = 0;

  constructor(size: number) {
    super(size);
    this.body.add(this.face);
    this.face.rotation.x = LEAN;
    this.pieces.set('eye', this.eye.mesh);
    this.cloak.mesh.position.y = -SINK;
    this.gloom.mesh.position.set(0, -1.6, -6.4);
    this.gloom.mesh.rotation.x = -0.38;
  }

  protected animate(b: Boss, alpha: number, time: number): void {
    const dt = clamp(time - this.last, 0, 0.1);
    this.last = time;
    const eye = this.part(b, 'eye');
    const open = openAt(b, alpha);
    const { rage } = b;
    const end = b.state === 'dying' ? clamp(b.stateT / DYING, 0, 1) : 0;
    const hurt = clamp(1 - b.hp / b.maxHp, 0, 1);
    const here = alive(eye) || b.state === 'dying';
    // It was there the whole time. Now it turns around.
    if (b.state === 'intro') this.body.rotation.y += Math.PI * (1 - smoothstep(0.3, 0.86, b.stateT / BOSS_INTRO_TIME));

    const grow = 1 + rage * 0.17 + Math.sin(time * 0.9) * 0.012;
    this.gloom.mesh.scale.setScalar(15.5 * grow);
    this.gloom
      .set('uTime', time)
      .set('uDark', (0.86 + rage * 0.12) * (1 - end))
      .set('uGlow', 0.26 + rage * 0.55 + eye.charge * 0.4);
    this.cloak.mesh.scale.setScalar(grow);
    this.cloak
      .set('uTime', time)
      .set('uRage', rage)
      .set('uBurn', end)
      .set('uGlow', rage * 0.6 + end);

    this.ride(this.face, eye, b, alpha);
    this.face.position.y -= SINK;
    this.crown.scale.setScalar(grow);
    this.crown.look.fx.set(eye.flash * 0.05, Math.max(rage * 0.8, hurt * 0.5, end), rage * 0.12 + eye.charge * 0.4, 0);
    this.socket.look.fx.set(eye.flash * 0.1, hurt * 0.4 + end, rage * 0.12 + eye.charge * 0.6, 0);

    // The light in there finds its way out as soon as it gets angry.
    const strain = (1 - open) * (eye.charge * 0.1 + rage * 0.05) + Math.sin(time * 1.3) * 0.008;
    this.top.rotation.x = -(open * 1.12 + strain) + eye.flash * 0.05 + end * 0.5;
    this.low.rotation.x = open * 0.9 + strain - eye.flash * 0.04 - end * 0.35;
    this.top.look.fx.set(eye.flash * HIT * (1 - open * 0.8), hurt * 0.4, eye.charge * 0.6 + rage * 0.1, 0);
    this.low.look.fx.copy(this.top.look.fx);

    this.eye.mesh.visible = here;
    const to = Math.atan2(this.prey.x - b.x, Math.max(6, this.prey.z - b.z)) * 1.75;
    // It follows the ship in small steps, the way eyes do.
    const jump = Math.sin(Math.floor(time * 1.7) * 12.9) * 0.05 * (1 - eye.charge);
    this.yaw = damp(this.yaw, clamp(to, -0.62, 0.62) + jump, 13, dt);
    this.eye.look(this.yaw, -0.2 + Math.sin(Math.floor(time * 1.3) * 7.7) * 0.03);
    this.eye
      .set('uTime', time)
      .set('uPower', 0.75 + open * 0.55 + rage * 0.15)
      .set('uFlash', eye.flash)
      .set('uRage', rage)
      .set('uFocus', eye.charge)
      .set('uShut', clamp(1 - open * 6, 0, 1))
      .set('uEnd', end);

    this.reach(b, alpha, time);
  }

  private reach(b: Boss, alpha: number, time: number): void {
    const { size, arms } = this;
    const { x, y, z } = this.body.position;
    arms.begin();
    for (let i = 0; i < ARMS; i++) {
      const { key, mesh } = this.hands[i]!;
      const p = this.part(b, key);
      mesh.visible = alive(p);
      if (!mesh.visible) continue;
      const a = lerpAngle(p.pangle, p.angle, alpha);
      const side = Math.sin(a);
      const front = Math.max(0, Math.cos(a));
      const strike = b.vars.arm === i ? b.vars.reach! : 0;
      root.set(x + side * ROOT.radius * size, y + ROOT.y * size, z + (Math.cos(a) * ROOT.radius + ROOT.z) * size);
      mesh.position.set(lerp(p.px, p.x, alpha), lerp(p.py, p.y, alpha), lerp(p.pz, p.z, alpha));
      // Those at the side bend upwards like the legs of a spider. In front they stay below the eye.
      const lift = (0.7 + side * side * 2.4 - front * front * 2.6) * (1 - strike) + strike * 2.8;
      arms.add(
        root,
        mesh.position,
        (lift + Math.sin(time * 1.7 + i * 2.1) * 0.25) * size,
        Math.sin(time * 1.1 + i * 1.3) * 0.5 * size,
        1.45 * size,
        0.95 * size,
        p.flash * HIT,
        1 - p.hp / p.maxHp,
        p.charge,
      );
      mesh.quaternion.copy(facing(arms.tip));
      mesh.rotateZ(Math.sin(time * 0.9 + i) * 0.35 + strike * 2);
      mesh.show(p, b.rage * 0.2);
    }
    arms.end();
  }
}
