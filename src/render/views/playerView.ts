import { Color, Group, Mesh, ShaderMaterial, Vector3 } from 'three';
import { MAX_RANK } from '@/content/powers';
import { clamp01, damp, easeOutCubic, lerp, TAU } from '@/core/math';
import { planeKey, rankOf } from '@/sim/cards';
import type { SimEvent } from '@/sim/events';
import { STAR } from '@/sim/powers';
import type { Card, Player, ShipId } from '@/sim/types';
import type { World } from '@/sim/world';
import { ADDITIVE } from '../gl/quads';
import { retire } from '../gl/retire';
import { createHullMaterial } from '../materials/hull';
import { gearEngines, gearGeometry, gearOf, type GearId } from '../models/gear';
import { droneGeometry, shipModel, type EngineSpot, type ShipModel } from '../models/playerShips';
import type { Fx } from '../fx/fx';
import type { Flames } from './flames';
import type { ShieldView } from './shieldView';
import { Trail } from './trails';

const GHOST_VERTEX = /* glsl */ `
varying vec3 vN;
varying vec3 vView;
void main() {
  vN = normalize(normalMatrix * normal);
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
  float edge = pow(1. - abs(dot(normalize(vN), normalize(vView))), 1.6);
  gl_FragColor = vec4(uColor * (.16 + edge * 1.7) * uPower, 1.);
}
`;

interface Ghost {
  mesh: Mesh<ShipModel['geometry'], ShaderMaterial>;
  life: number;
}

/** Something a power has mounted on the ship. */
interface Part {
  mesh: Mesh;
  rank: number;
  age: number;
  engines: EngineSpot[];
}

const ghostMaterial = (tint: Color): ShaderMaterial =>
  new ShaderMaterial({
    name: 'ghost',
    vertexShader: GHOST_VERTEX,
    fragmentShader: GHOST_FRAGMENT,
    uniforms: { uColor: { value: tint.clone() }, uPower: { value: 0 } },
    ...ADDITIVE,
  });

const GHOSTS = 5;
/** Place of the drones next to the ship. */
const DRONE_X = 2.9;
const DRONE_Z = 1.1;
const MINT = new Color(0x54efd4);
const GOLD = new Color(0xffb648);
/** Seconds a new part needs to grow out of the ship. */
const GROW = 0.7;
const tmp = new Vector3();
const back = new Vector3();
const color = new Color();

/** The ship of the player with its engines, trails, drones, shield and dash effect. */
export class PlayerView {
  readonly group = new Group();
  readonly ship: Mesh;
  model: ShipModel;
  private readonly hull = createHullMaterial({ panelScale: 2.6 });
  private readonly droneHull = createHullMaterial({ panelScale: 3 });
  private readonly drones = [0, 1].map(() => {
    const m = new Mesh(droneGeometry(), this.droneHull);
    m.castShadow = true;
    m.visible = false;
    return m;
  });
  private readonly dronePos = [new Vector3(), new Vector3()];
  private readonly droneOn = [0, 0];
  private readonly trails: Trail[];
  private readonly ghosts: Ghost[];
  private ghostT = 0;
  private hitT = 0;
  private hitAngle = 0;
  private flash = 0;
  private smokeT = 0;
  private charge = 0;
  private back = false;
  private readonly parts = new Map<GearId, Part>();
  private worn = -1;
  /** Parts that may be needed soon. Built one per picture, so none of them can be felt. */
  private ahead: (() => void)[] = [];
  /** Light around the ship while it is a star. */
  private readonly blaze: Mesh<ShipModel['geometry'], ShaderMaterial>;
  private sparkT = 0;

  constructor(id: ShipId) {
    this.model = shipModel(id);
    this.ship = new Mesh(this.model.geometry, this.hull);
    this.ship.castShadow = this.ship.receiveShadow = true;
    this.ship.rotation.order = 'YXZ';
    this.trails = this.model.tips.map(() => new Trail(MINT.clone().multiplyScalar(0.85), 0.05));
    this.ghosts = Array.from({ length: GHOSTS }, () => {
      const mesh = new Mesh(this.model.geometry, ghostMaterial(MINT));
      mesh.rotation.order = 'YXZ';
      mesh.visible = false;
      mesh.renderOrder = 13;
      return { mesh, life: 0 };
    });
    this.blaze = new Mesh(this.model.geometry, ghostMaterial(GOLD));
    this.blaze.scale.setScalar(1.09);
    this.blaze.renderOrder = 19;
    this.blaze.visible = false;
    this.ship.add(this.blaze);
    this.group.add(this.ship, ...this.drones, ...this.trails.map((t) => t.mesh), ...this.ghosts.map((g) => g.mesh));
  }

  /** Forgets hits, dashes and trails of the last flight. Drones that `w` already has are there at once. */
  reset(w: World): void {
    const p = w.player;
    this.hitT = this.flash = this.charge = this.ghostT = this.smokeT = 0;
    this.back = false;
    this.ahead = [];
    this.wear(p, GROW);
    for (const t of this.trails) t.reset();
    for (const g of this.ghosts) g.life = 0;
    this.dronePos.forEach((at, i) => {
      this.droneOn[i] = p.alive && p.drones > i ? 1 : 0;
      at.set(p.x + (i === 0 ? -1 : 1) * DRONE_X, 0, p.z + DRONE_Z);
    });
  }

  handle(e: SimEvent): void {
    if (e.t === 'shieldHit') {
      this.hitT = 1;
      this.hitAngle = Math.atan2(e.dirX, e.dirZ);
    } else if (e.t === 'hullHit') {
      this.flash = 1;
    } else if (e.t === 'respawn') {
      for (const t of this.trails) t.reset();
      this.back = true;
    } else if ((e.t === 'pickup' && e.kind !== 'salvage') || e.t === 'power') {
      this.charge = 1;
    }
  }

  /** Models the parts of all cards that are on offer, long before one of them is taken. */
  prepare(p: Player, cards: readonly Card[]): void {
    const { ship } = p.stats;
    for (const card of cards) {
      const powers = { ...p.powers };
      if (card.kind === 'power') powers[card.id] = Math.min(MAX_RANK, rankOf(p, card.id) + card.ranks);
      const fused = card.kind === 'fusion' ? card.id : p.fused;
      for (const [id, rank] of gearOf({ powers, fused, weapon: p.weapon }))
        this.ahead.push(() => gearGeometry(ship, id, rank));
    }
  }

  /** Puts on what the powers bring along. New parts grow out of the ship, `age` tells how far they are. */
  private wear(p: Player, age = 0): void {
    this.worn = planeKey(p);
    const list = gearOf(p);
    for (const [id, part] of this.parts) {
      if (list.get(id) === part.rank) continue;
      this.ship.remove(part.mesh);
      this.parts.delete(id);
    }
    for (const [id, rank] of list) {
      if (this.parts.has(id)) continue;
      const geometry = gearGeometry(p.stats.ship, id, rank);
      if (!geometry) continue;
      const mesh = new Mesh(geometry, this.hull);
      mesh.castShadow = mesh.receiveShadow = true;
      this.ship.add(mesh);
      this.parts.set(id, { mesh, rank, age, engines: gearEngines(p.stats.ship, id, rank) });
    }
    this.growParts(0);
  }

  private growParts(dt: number): void {
    for (const part of this.parts.values()) {
      if (part.age >= GROW && dt > 0) continue;
      part.age += dt;
      const k = clamp01(part.age / GROW);
      // A little too far, and back into place.
      const size = k >= 1 ? 1 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
      part.mesh.scale.setScalar(Math.max(0.01, size));
    }
  }

  update(
    w: World,
    alpha: number,
    time: number,
    dt: number,
    drift: number,
    flames: Flames,
    shields: ShieldView,
    fx: Fx,
  ): void {
    const p = w.player;
    const { ship, hull } = this;
    const x = lerp(p.px, p.x, alpha);
    const y = lerp(p.py, p.y, alpha);
    const z = lerp(p.pz, p.z, alpha);
    ship.visible = p.alive;
    ship.position.set(x, y + Math.sin(time * 1.7) * 0.05, z);

    // Barrel roll while dashing.
    const spinning = p.dashSpin > 0;
    const side = p.dashX >= 0 ? -1 : 1;
    const roll = spinning ? easeOutCubic(1 - p.dashSpin) * TAU * side : 0;
    ship.rotation.set(lerp(p.ppitch, p.pitch, alpha), -p.vx * 0.0042, lerp(p.pbank, p.bank, alpha) + roll);
    ship.updateMatrixWorld();

    this.ahead.pop()?.();
    if (planeKey(p) !== this.worn) this.wear(p);
    this.growParts(dt);

    this.flash = Math.max(0, this.flash - dt * 6);
    this.hitT = Math.max(0, this.hitT - dt * 1.7);
    this.charge = Math.max(0, this.charge - dt * 2.4);
    const star = p.alive && p.starT > 0;
    const over = p.overdriveT > 0 || star;
    const damage = 1 - p.hull / p.stats.hull;
    hull.fx.set(this.flash, damage > 0.35 ? (damage - 0.35) * 0.9 : 0, (over ? 0.35 : 0) + this.charge * 0.5, 0);

    this.updateStar(star ? p.starT : 0, x, z, time, dt, fx);
    this.updateEngines(p.alive, p.thrust, over, time, flames);
    this.updateTrails(p.alive, dt, drift, over, Math.abs(p.vx) / p.stats.speed);
    this.updateGhosts(dt, spinning && p.alive, over);
    this.updateDrones(w, alpha, dt, time, flames, over);

    if (p.alive) {
      const r = p.stats.bodyR * 1.75;
      // Fresh from the hangar: the safe time after a respawn is visible.
      const safe = this.back && p.invuln > 0 ? 0.35 + 0.25 * Math.sin(time * 14) : 0;
      if (this.back && p.invuln <= 0) this.back = false;
      const charging = p.shield < p.stats.shield && p.sinceHit > p.stats.shieldDelay ? 0.09 : 0;
      shields.add(x, y, z, r, Math.max(safe, charging, 0.012), this.hitT, this.hitAngle, false);
      this.smokeFrom(damage, x, z, dt, fx);
    }
  }

  /** Made of light: nothing can hurt the ship, and everything that touches it burns. */
  private updateStar(left: number, x: number, z: number, time: number, dt: number, fx: Fx): void {
    this.blaze.visible = left > 0;
    if (left <= 0) {
      this.hull.emissive.setRGB(0, 0, 0);
      return;
    }
    // It flickers in the last second and a half, so the end comes as no surprise.
    const last = left < 1.5 ? 0.45 + 0.55 * Math.abs(Math.sin(left * 14)) : 1;
    const k = last * clamp01((STAR.time - left) / 0.2 + 0.3);
    this.hull.emissive.setRGB(0.95 * k, 0.5 * k, 0.11 * k);
    this.blaze.material.uniforms.uPower!.value = k * (2.1 + 0.5 * Math.sin(time * 19));
    this.sparkT -= dt;
    if (this.sparkT > 0) return;
    this.sparkT = 0.03;
    fx.starDust(x, z, k);
  }

  private updateEngines(alive: boolean, thrust: number, over: boolean, time: number, flames: Flames): void {
    if (!alive) return;
    const m = this.ship.matrixWorld;
    back.set(0, 0, 1).transformDirection(m);
    color.copy(MINT).lerp(GOLD, over ? 1 : 0);
    const burn = (e: EngineSpot): void => {
      tmp.set(e.x, e.y, e.z + 0.16).applyMatrix4(m);
      const flicker = 0.94 + 0.06 * Math.sin(time * 53 + e.x * 9);
      const length = e.r * (3.2 + thrust * 5.4) * flicker * (over ? 1.25 : 1);
      flames.add(
        tmp.x,
        tmp.y,
        tmp.z,
        back.x,
        back.y,
        back.z,
        length,
        e.r * (0.86 + thrust * 0.12),
        color.r * 0.8,
        color.g,
        color.b,
        0.62 + thrust * 0.4,
      );
    };
    this.model.engines.forEach(burn);
    for (const part of this.parts.values()) part.engines.forEach(burn);
  }

  private updateTrails(alive: boolean, dt: number, drift: number, over: boolean, strafe: number): void {
    const m = this.ship.matrixWorld;
    this.model.tips.forEach((tip, i) => {
      tmp.set(tip[0], tip[1], tip[2]).applyMatrix4(m);
      const t = this.trails[i]!;
      t.mesh.material.uniforms.uColor!.value.copy(over ? GOLD : MINT);
      t.update(tmp.x, tmp.y, tmp.z, dt, drift, alive ? 0.03 + strafe * 1.1 + (over ? 0.5 : 0) : 0);
    });
  }

  private updateGhosts(dt: number, dashing: boolean, over: boolean): void {
    this.ghostT -= dt;
    if (dashing && this.ghostT <= 0) {
      this.ghostT = 0.035;
      const g = this.ghosts.reduce((a, b) => (a.life <= b.life ? a : b));
      g.life = 1;
      g.mesh.position.copy(this.ship.position);
      g.mesh.rotation.copy(this.ship.rotation);
    }
    for (const g of this.ghosts) {
      g.life = Math.max(0, g.life - dt * 3.6);
      g.mesh.visible = g.life > 0;
      g.mesh.position.z += dt * 9;
      const u = g.mesh.material.uniforms;
      u.uPower!.value = g.life * g.life * 0.75;
      u.uColor!.value.copy(over ? GOLD : MINT);
    }
  }

  private updateDrones(w: World, alpha: number, dt: number, time: number, flames: Flames, over: boolean): void {
    const p = w.player;
    const x = lerp(p.px, p.x, alpha);
    const z = lerp(p.pz, p.z, alpha);
    color.copy(MINT).lerp(GOLD, over ? 1 : 0);
    this.drones.forEach((mesh, i) => {
      const side = i === 0 ? -1 : 1;
      const on = p.alive && p.drones > i;
      const before = this.droneOn[i]!;
      this.droneOn[i] = damp(before, on ? 1 : 0, 6, dt);
      const k = this.droneOn[i]!;
      const at = this.dronePos[i]!;
      if (before < 0.02 && on) at.set(x + side * 9, 0, z + 14);
      // Follows with a little delay, like a wingman.
      at.x = damp(at.x, x + side * DRONE_X, 16, dt);
      at.y = Math.sin(time * 2.3 + i * 2) * 0.16;
      at.z = damp(at.z, z + DRONE_Z, 14, dt);
      mesh.visible = k > 0.03;
      if (!mesh.visible) return;
      mesh.position.copy(at);
      mesh.rotation.set(0, 0, p.bank * 0.8 + Math.sin(time * 1.9 + i) * 0.05);
      const last = p.drones === i + 1 && p.droneT < 4 ? (Math.sin(time * 16) > 0 ? 1 : 0.35) : 1;
      mesh.scale.setScalar(clamp01(k) * (0.9 + 0.1 * last));
      flames.add(at.x, at.y, at.z + 0.72, 0, 0, 1, 1.3 * k, 0.12, color.r, color.g, color.b, 0.9 * last);
    });
  }

  private smokeFrom(damage: number, x: number, z: number, dt: number, fx: Fx): void {
    if (damage < 0.6) return;
    this.smokeT -= dt * (0.5 + damage);
    if (this.smokeT > 0) return;
    this.smokeT = 0.055;
    fx.smoke(x + (Math.random() - 0.5) * 0.8, 0.15, z + 0.6, 0, 17, 0.62, 0.65, [0.1, 0.09, 0.09], 0.5);
    if (Math.random() < 0.3) fx.sparks(x, 0.2, z + 0.4, 3, 9, [6, 2.4, 0.6], 0.03, 0.35);
  }

  dispose(): void {
    for (const t of this.trails) t.dispose();
    for (const g of this.ghosts) retire(g.mesh.material);
    retire(this.blaze.material);
    this.hull.dispose();
    this.droneHull.dispose();
  }
}
