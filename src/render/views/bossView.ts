import { AdditiveBlending, Color, Group, Mesh, PlaneGeometry, ShaderMaterial, type Object3D } from 'three';
import { clamp, lerp, TAU } from '@/core/math';
import { BOSS_SIZE } from '@/sim/config';
import type { Boss, BossId, ShipId } from '@/sim/types';
import { FAST_NOISE, noiseUniform } from '../gl/noise';
import { alive, BossView, CoreGlow, EMBER, find, HIT, openAt, PALE, Piece } from './bosses/base';
import { EchoView } from './bosses/echoView';
import { LoomView } from './bosses/loomView';
import { MatriarchView } from './bosses/matriarchView';
import { NyxView } from './bosses/nyxView';
import { PharosView } from './bosses/pharosView';
import type { Flames } from './flames';

export type { BossView } from './bosses/base';

class HarrowView extends BossView {
  private readonly hull = new Piece('harrowHull', this.body);
  private readonly pods = (['podL', 'podR'] as const).map((key) => {
    const mesh = new Piece('harrowPod', this.body);
    mesh.position.set(key === 'podL' ? -7 : 7, 0.45, 1.6);
    this.pieces.set(key, mesh);
    return { key, mesh };
  });
  private readonly core = new CoreGlow(2.1, this.body);
  private readonly petals = Array.from({ length: 4 }, (_, i) => {
    const pivot = new Group();
    pivot.position.set(0, 0.62, 2.4);
    pivot.rotation.y = (i / 4) * TAU + Math.PI / 4;
    this.body.add(pivot);
    return new Piece('harrowPetal', pivot);
  });

  constructor(size: number) {
    super(size);
    this.pieces.set('core', this.core.mesh);
  }

  protected animate(b: Boss, alpha: number, time: number, flames: Flames | null): void {
    const core = find(b, 'core');
    const open = openAt(b, alpha);
    this.hull.look.fx.set(core.flash * 0.12, clamp(1 - b.hp / b.maxHp, 0, 1) * 0.8, core.charge * 0.6, 0);
    for (const { key, mesh } of this.pods) {
      const p = find(b, key);
      mesh.visible = alive(p);
      mesh.rotation.y = lerp(p.pangle, p.angle, alpha);
      mesh.show(p);
    }
    for (const petal of this.petals) {
      petal.rotation.x = open * 0.95;
      petal.position.z = open * 1.25;
      petal.position.y = -open * 0.5;
      petal.look.fx.set(core.flash * HIT, 0, core.charge, 0);
    }
    this.core.mesh.position.set(0, 0.7, 2.4);
    this.core.set(0.35 + open * 0.75 + core.charge * 0.6, core.flash, time);
    const pulse = 1 + 0.12 * Math.sin(time * 31);
    for (const s of [-1, 1]) {
      this.burn(flames, this.body, s * 0.85, 0.2, -6.4, -1, 5.2 * pulse, 0.55, EMBER);
      this.burn(flames, this.body, s * 2.1, 0.15, -5, -1, 3.4 * pulse, 0.38, EMBER);
    }
  }
}

class LeviathanView extends BossView {
  private readonly head = this.loose('leviathanHead');
  private readonly jaws = [1, -1].map((side) => {
    const jaw = new Piece('leviathanJaw', this.head);
    jaw.scale.x = side;
    // A mirrored mesh needs its triangles turned around as well.
    return jaw;
  });
  private readonly segments: Piece[] = [];

  protected animate(b: Boss, alpha: number, time: number): void {
    const p = find(b, 'head');
    const open = openAt(b, alpha);
    this.head.follow(p, alpha);
    this.head.rotation.order = 'YXZ';
    this.head.rotation.z = lerp(b.pbank, b.bank, alpha);
    this.head.rotation.x = open * 0.12;
    this.head.show(p, open * 0.5);
    this.jaws.forEach((jaw, i) => {
      jaw.rotation.set(-open * 0.35, (i === 0 ? -1 : 1) * open * 0.42, 0);
      jaw.position.y = -open * 0.25;
      jaw.look.fx.copy(this.head.look.fx);
    });
    const list = b.parts.filter((q) => q.key.startsWith('seg'));
    if (this.segments.length === 0) {
      list.forEach((_, i) =>
        this.segments.push(this.loose(i === list.length - 1 ? 'leviathanTail' : 'leviathanSegment')),
      );
      this.pieces.set('head', this.head);
      list.forEach((q, i) => this.pieces.set(q.key, this.segments[i]!));
    }
    list.forEach((q, i) => {
      const mesh = this.segments[i]!;
      mesh.visible = alive(q);
      mesh.follow(q, alpha);
      mesh.rotation.z = Math.sin(time * 2.2 - i * 0.55) * 0.12;
      mesh.show(q);
    });
  }
}

class AnvilView extends BossView {
  private readonly core = new Piece('anvilCore', this.body);
  private readonly ring = new Piece('anvilRing', this.body);
  private readonly covers = Array.from({ length: 8 }, (_, i) => {
    const pivot = new Group();
    pivot.rotation.y = (i / 8) * TAU;
    this.body.add(pivot);
    return new Piece('anvilCover', pivot);
  });
  private readonly emitters: Piece[] = [];

  protected animate(b: Boss, alpha: number): void {
    const core = find(b, 'core');
    const open = openAt(b, alpha);
    const spin = lerp(b.pspin, b.spin, alpha);
    this.core.show(core, open * 0.35);
    this.core.rotation.y = -spin * 0.6;
    this.ring.rotation.y = spin;
    this.ring.look.fx.set(0, clamp(1 - b.hp / b.maxHp, 0, 1) * 0.8, b.rage * 0.4, 0);
    for (const cover of this.covers) {
      cover.position.z = open * 1.0;
      cover.position.y = -open * 0.75;
      cover.rotation.x = open * 0.5;
      cover.look.fx.set(core.flash * HIT, 0, core.charge * 0.7, 0);
    }
    const list = b.parts.filter((p) => p.key.startsWith('emitter'));
    if (this.emitters.length === 0) {
      for (const _ of list) this.emitters.push(this.loose('anvilEmitter'));
      this.pieces.set('core', this.core);
      list.forEach((p, i) => this.pieces.set(p.key, this.emitters[i]!));
    }
    list.forEach((p, i) => {
      const mesh = this.emitters[i]!;
      mesh.visible = alive(p);
      mesh.follow(p, alpha);
      mesh.show(p);
    });
  }
}

class TwinsView extends BossView {
  private readonly ships = {
    ash: this.loose('twinAsh'),
    ember: this.loose('twinEmber'),
  };

  constructor(size: number) {
    super(size);
    this.pieces.set('ash', this.ships.ash).set('ember', this.ships.ember);
  }

  protected animate(b: Boss, alpha: number, time: number, flames: Flames | null): void {
    for (const who of ['ash', 'ember'] as const) {
      const p = find(b, who);
      const mesh = this.ships[who];
      mesh.visible = alive(p);
      mesh.follow(p, alpha);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.z = b.vars[`${who}Bank`] ?? 0;
      mesh.show(p, b.rage * 0.3);
      const run = Math.hypot(p.x - p.px, p.z - p.pz) * 120;
      const length = (2 + Math.min(run, 50) * 0.09) * (1 + 0.08 * Math.sin(time * 47 + p.id));
      for (const s of [-1, 1])
        this.burn(flames, mesh, s * 0.24, 0.1, 2.15, 1, length, 0.22, who === 'ash' ? PALE : EMBER);
    }
  }
}

class EclipseView extends BossView {
  private readonly core = new CoreGlow(2.3, this.body);
  private readonly corona = new Corona(this.body);
  private readonly shards = Array.from({ length: 4 }, (_, i) => {
    const pivot = new Group();
    pivot.rotation.y = (i / 4) * TAU + Math.PI / 4;
    this.body.add(pivot);
    return new Piece('eclipseShard', pivot);
  });
  private readonly halo = new Piece('eclipseHalo', this.body);
  private readonly shutters: Piece[] = [];

  protected animate(b: Boss, alpha: number, time: number): void {
    const core = find(b, 'core');
    const open = openAt(b, alpha);
    const spin = lerp(b.pspin, b.spin, alpha);
    this.core.set(0.4 + open * 0.6 + core.charge * 0.7 + b.rage * 0.4, core.flash, time);
    this.corona.set(0.35 + open * 0.45 + b.rage * 0.7 + core.charge * 0.35, time);
    this.shards.forEach((shard, i) => {
      const beat = Math.sin(time * 1.7 + i * 1.6) * 0.06;
      shard.position.z = open * (0.55 + beat + b.rage * 0.35);
      shard.rotation.x = open * 0.12 * (i % 2 ? 1 : -1);
      shard.look.fx.set(core.flash * HIT, 1 - core.hp / core.maxHp, core.charge * 0.6, 0);
    });
    this.halo.rotation.set(Math.sin(time * 0.6) * 0.07, -spin * 1.5, Math.cos(time * 0.5) * 0.07);
    this.halo.scale.setScalar(1 + open * 0.12);
    this.halo.look.fx.set(0, 0, core.charge, 0);
    const list = b.parts.filter((p) => p.key.startsWith('shutter'));
    if (this.shutters.length === 0) {
      for (const _ of list) this.shutters.push(this.loose('eclipseShutter'));
      this.pieces.set('core', this.core.mesh);
      list.forEach((p, i) => this.pieces.set(p.key, this.shutters[i]!));
    }
    list.forEach((p, i) => {
      const mesh = this.shutters[i]!;
      mesh.visible = alive(p);
      mesh.follow(p, alpha);
      mesh.show(p);
    });
  }
}

const CORONA_FRAGMENT = /* glsl */ `
varying vec2 vUv2;
uniform float uPower, uTime;
uniform vec3 uColor;
${FAST_NOISE}
void main() {
  vec2 p = vUv2 * 2. - 1.;
  float r = length(p) * 3.;
  float a = atan(p.y, p.x);
  float ray = vfbm(vec3(cos(a) * 3.5, sin(a) * 3.5, uTime * .16)) * 1.5;
  float fine = vfbm(vec3(cos(a) * 11., sin(a) * 11., uTime * .3 + 4.));
  float h = max(r - .92, 0.);
  float glow = exp(-h / (.1 + ray * .34)) * (.6 + fine * 1.1) + exp(-h * 2.2) * .22;
  glow *= smoothstep(.86, .95, r) * smoothstep(3., 1.7, r);
  gl_FragColor = vec4(uColor * glow * uPower * 3.4, 1.);
}
`;

/** Ring of light behind the black sphere. Always faces the camera. */
class Corona {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor(parent: Object3D) {
    this.mesh = new Mesh(
      new PlaneGeometry(1, 1),
      new ShaderMaterial({
        name: 'corona',
        vertexShader: /* glsl */ `
          varying vec2 vUv2;
          void main() {
            vUv2 = uv;
            vec4 center = modelViewMatrix * vec4(0., 0., 0., 1.);
            center.xy += position.xy * 18.6;
            center.z -= 1.5;
            gl_Position = projectionMatrix * center;
          }`,
        fragmentShader: CORONA_FRAGMENT,
        uniforms: {
          uPower: { value: 1 },
          uTime: { value: 0 },
          uColor: { value: new Color(1, 0.62, 0.24) },
          uNoise: noiseUniform,
        },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }

  set(power: number, time: number): void {
    this.mesh.material.uniforms.uPower!.value = power;
    this.mesh.material.uniforms.uTime!.value = time;
  }
}

/** `ship` is the one that the player flies: Echo has learned what it looks like. */
export const createBossView = (id: BossId, ship: ShipId = 'kestrel'): BossView => {
  switch (id) {
    case 'harrow':
      return new HarrowView(BOSS_SIZE[id]);
    case 'leviathan':
      return new LeviathanView(BOSS_SIZE[id]);
    case 'anvil':
      return new AnvilView(BOSS_SIZE[id]);
    case 'twins':
      return new TwinsView(BOSS_SIZE[id]);
    case 'eclipse':
      return new EclipseView(BOSS_SIZE[id]);
    case 'loom':
      return new LoomView(BOSS_SIZE[id]);
    case 'pharos':
      return new PharosView(BOSS_SIZE[id]);
    case 'matriarch':
      return new MatriarchView(BOSS_SIZE[id]);
    case 'echo':
      return new EchoView(BOSS_SIZE[id], ship);
    case 'nyx':
      return new NyxView(BOSS_SIZE[id]);
  }
};
