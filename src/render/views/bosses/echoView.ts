import { Color, Group, Mesh, ShaderMaterial, Vector3, type BufferGeometry } from 'three';
import { clamp, damp, lerp, smoothstep } from '@/core/math';
import type { Boss, BossPart, ShipId } from '@/sim/types';
import { ADDITIVE } from '../../gl/quads';
import { darkDrone, twinOf, type Twin } from '../../models/bosses/echo';
import { shipModel, type EngineSpot } from '../../models/playerShips';
import type { Flames } from '../flames';
import { alive, BossView, EMBER, HIT, Piece } from './base';

/** How much larger it is than the ship of the player. */
const SCALE = 2.25;
const WING_SCALE = 2.7;
/** It dips its nose, so that the player looks at its back and knows the shape. */
const DIP = 0.5;
const PANELS = 1.9;
const DYING = 3.4;

/** Turned around, with the nose towards the player. */
const pose = (o: Mesh | Group, scale: number): void => {
  o.rotation.set(-DIP, Math.PI, 0, 'YXZ');
  o.scale.setScalar(scale);
};

/** Seconds from one glitch of an image to the next, and how long a glitch is. */
const PAUSE = 1.25;
const GLITCH = 0.24;
/** What happens in the parts of a glitch: how far the image jumps, and 0 for nothing to see at all. */
const JUMPS = [0.8, 0, -1.15, 0.5, 0] as const;

/** How far an image is off its place right now. 0 most of the time, NaN when it is gone for a moment. */
const glitchAt = (time: number, i: number): number => {
  const t = (time + i * 0.61) / PAUSE;
  const inside = (t - Math.floor(t)) * PAUSE;
  if (inside > GLITCH) return 0;
  const step = JUMPS[Math.floor((inside / GLITCH) * JUMPS.length) % JUMPS.length]!;
  return step === 0 ? Number.NaN : step * (Math.floor(t) % 2 === 0 ? 1 : -1);
};

const GHOST_VERTEX = /* glsl */ `
varying vec3 vN;
varying vec3 vView;
void main() {
  vN = normalMatrix * normal;
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;
const GHOST_FRAGMENT = /* glsl */ `
varying vec3 vN;
varying vec3 vView;
uniform vec3 uColor;
uniform float uPower;
void main() {
  float edge = pow(clamp(1. - abs(dot(normalize(vN), normalize(vView))), 0., 1.), 1.6);
  gl_FragColor = vec4(uColor * (.1 + edge * 1.5) * uPower, 1.);
}
`;

/** What stays behind for a moment when it dashes. */
const GHOSTS = 3;
const GHOST_DELAY = 0.055;

const drift = new Vector3();

/** The ship of the player in a broken mirror. */
export class EchoView extends BossView {
  private readonly twin: Twin;
  private readonly engines: EngineSpot[];
  /** The real one. */
  private readonly ship = new Group();
  private readonly inside: Piece;
  private readonly shards: { mesh: Piece; at: Vector3; way: Vector3; axis: Vector3 }[];
  private readonly images: { key: string; mesh: Piece }[];
  private readonly wings: { key: string; mesh: Piece }[];
  private readonly ghosts: Mesh<BufferGeometry, ShaderMaterial>[];
  /** Where it was in the last moments, x and z in turn. */
  private readonly trail = new Float32Array(64);
  private head = 0;
  private last = 0;
  private apart = 0;
  /** How clearly one sees the copies behind it, 0 to 1. */
  private haste = 0;

  constructor(size: number, ship: ShipId) {
    super(size);
    this.twin = twinOf(ship);
    this.engines = shipModel(ship).engines;
    this.inside = new Piece(this.twin.inside, this.ship, 3, PANELS);
    pose(this.ship, SCALE);
    this.body.add(this.ship);
    this.pieces.set('echo', this.ship);
    this.shards = this.twin.shards.map((g, i) => {
      const at = this.twin.places[i]!;
      const way = new Vector3(at.x, 0.12, at.z);
      if (way.lengthSq() < 0.1) way.set(0.1, 1, 0);
      return {
        mesh: new Piece(g, this.ship, 3, PANELS),
        at,
        way: way.normalize(),
        axis: new Vector3(Math.sin(i * 2.4 + 1), Math.cos(i * 1.7), Math.sin(i * 3.1)).normalize(),
      };
    });
    this.ghosts = Array.from({ length: GHOSTS }, () => {
      const mesh = new Mesh(
        this.twin.whole,
        new ShaderMaterial({
          name: 'dark-ghost',
          vertexShader: GHOST_VERTEX,
          fragmentShader: GHOST_FRAGMENT,
          uniforms: { uColor: { value: new Color(1, 0.09, 0.08) }, uPower: { value: 0 } },
          ...ADDITIVE,
        }),
      );
      pose(mesh, SCALE);
      this.group.add(mesh);
      return mesh;
    });
    this.images = ['image0', 'image1'].map((key) => {
      const mesh = new Piece(this.twin.whole, this.group, 3, PANELS);
      pose(mesh, SCALE);
      this.pieces.set(key, mesh);
      return { key, mesh };
    });
    this.wings = ['wing0', 'wing1'].map((key) => {
      const mesh = new Piece(darkDrone(), this.group, 3, PANELS);
      pose(mesh, WING_SCALE);
      this.pieces.set(key, mesh);
      return { key, mesh };
    });
  }

  protected animate(b: Boss, alpha: number, time: number, flames: Flames | null): void {
    const dt = clamp(time - this.last, 0, 0.1);
    this.last = time;
    const me = this.part(b, 'echo');
    const dying = b.state === 'dying';
    const { ship } = this;
    ship.visible = alive(me) || dying;
    this.ride(ship, me, b, alpha);

    // The cracks get wider with every phase. Before an attack the shards pull apart, then they snap back.
    const calm = 0.02 + (b.phase - 1) * 0.028 + b.rage * 0.05;
    this.apart = damp(this.apart, calm + me.charge * 0.09, 14, dt);
    const burst = dying ? (b.stateT / DYING) ** 1.4 * 3.2 : 0;
    const hurt = 1 - me.hp / me.maxHp;
    for (let i = 0; i < this.shards.length; i++) {
      const { mesh, at, way, axis } = this.shards[i]!;
      const wave = Math.sin(time * 1.9 + i * 1.7);
      const far = this.apart * (1 + wave * 0.45) + me.flash * 0.02 + burst;
      mesh.position.copy(at).add(drift.copy(way).multiplyScalar(far));
      mesh.quaternion.setFromAxisAngle(axis, this.apart * wave * 0.5 + burst * (0.6 + i * 0.13));
      mesh.look.fx.set(me.flash * HIT, hurt * 0.55, me.charge + b.rage * 0.2, 0);
    }
    this.inside.look.fx.set(me.flash * HIT, 0, me.charge * 0.9 + b.rage * 0.35 + (dying ? 1 : 0), 0);
    this.inside.scale.setScalar(dying ? Math.max(0.05, 1 - burst * 0.3) : 1);

    const pulse = 1 + 0.1 * Math.sin(time * 37);
    if (!dying) this.fire(flames, ship, (2.5 + b.rage * 1.9) * pulse);
    this.animateGhosts(b, me, alpha, dt, dying);

    const bank = this.body.rotation.z;
    for (let i = 0; i < 2; i++) {
      const { key, mesh } = this.images[i]!;
      const p = this.part(b, key);
      // A hit makes the picture shake as well.
      const off = p.flash > 0.55 ? 0.7 : dying ? glitchAt(time * 0.25, 0.2) : glitchAt(time, i + 1);
      // Without the ship there is nothing left to show.
      mesh.visible = alive(p) && !Number.isNaN(off) && !(dying && b.stateT > 0.5);
      mesh.position.set(lerp(p.px, p.x, alpha) + (off || 0), lerp(p.py, p.y, alpha), lerp(p.pz, p.z, alpha));
      if (!mesh.visible) continue;
      mesh.rotation.z = -bank;
      mesh.look.fx.set(Math.max(p.flash * HIT, Math.abs(off) * 0.5), hurt * 0.55, Math.max(p.charge, me.charge), 0);
      if (off === 0) this.fire(flames, mesh, 1.7 * pulse);
    }
    for (let i = 0; i < 2; i++) {
      const { key, mesh } = this.wings[i]!;
      const p = this.part(b, key);
      mesh.visible = alive(p);
      if (!mesh.visible) continue;
      mesh.position.set(lerp(p.px, p.x, alpha), lerp(p.py, p.y, alpha), lerp(p.pz, p.z, alpha));
      mesh.rotation.z = -bank * 0.7 + Math.sin(time * 2.2 + i * 3) * 0.12;
      mesh.show(p);
      this.burn(flames, mesh, 0, 0, 0.38, 1, 1.5 * pulse, 0.2, EMBER);
    }
  }

  private fire(flames: Flames | null, from: Group | Mesh, length: number): void {
    for (const e of this.engines)
      this.burn(flames, from, e.x, e.y, e.z, 1, length * (0.55 + e.r * 1.9), e.r * SCALE * 0.95, EMBER);
  }

  /** Copies that stay behind when it is fast. While the images are out they only show in Overdrive. */
  private animateGhosts(b: Boss, me: BossPart, alpha: number, dt: number, dying: boolean): void {
    const x = lerp(me.px, me.x, alpha);
    const z = lerp(me.pz, me.z, alpha);
    const { trail } = this;
    const n = trail.length / 2;
    const old = ((this.head - 1 + n) % n) * 2;
    const speed = dt > 0 ? Math.hypot(x - trail[old]!, z - trail[old + 1]!) / dt : 0;
    trail[this.head * 2] = x;
    trail[this.head * 2 + 1] = z;
    this.head = (this.head + 1) % n;
    const alone = !alive(this.part(b, 'image0')) && !alive(this.part(b, 'image1'));
    this.haste = damp(this.haste, alone ? smoothstep(9, 30, speed) : 0, 12, dt);
    const power = dying ? 0 : Math.max(this.haste, b.rage * 0.45);
    const frame = clamp(dt, 1 / 240, 1 / 20);
    for (let i = 0; i < GHOSTS; i++) {
      const mesh = this.ghosts[i]!;
      const back = Math.min(n - 2, Math.round(((i + 1) * GHOST_DELAY) / frame));
      const o = ((this.head - 1 - back + n * 2) % n) * 2;
      mesh.material.uniforms.uPower!.value = power * (1 - i / (GHOSTS + 1));
      mesh.visible = me.state !== 'hidden' && power > 0.05;
      // In Overdrive the copies stand behind it, even when it does not move.
      mesh.position.set(trail[o]!, lerp(me.py, me.y, alpha) + 0.1, trail[o + 1]! - (i + 1) * 0.7 * b.rage);
      mesh.rotation.z = -this.body.rotation.z;
    }
  }
}
