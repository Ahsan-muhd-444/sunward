import { Euler, Group, Quaternion } from 'three';
import { clamp, lerp, lerpAngle } from '@/core/math';
import { ENEMIES } from '@/content/enemies';
import { LIMITS } from '@/sim/config';
import type { EnemyId } from '@/sim/types';
import type { World } from '@/sim/world';
import { Instances } from '../gl/instances';
import { createHullMaterial } from '../materials/hull';
import { ENEMY_ORDER, enemyGeometry } from '../models/enemyShips';
import type { Flames } from './flames';
import type { ShieldView } from './shieldView';

/** Where the engines sit: x, y, z, radius. Mirrored when x is not 0. */
const ENGINES: Partial<Record<EnemyId, readonly [number, number, number, number]>> = {
  mite: [0, 0.05, 0.92, 0.12],
  dart: [0.14, 0.05, 1.08, 0.1],
  hornet: [0.2, 0.06, 1.32, 0.15],
  sower: [0.42, 0.06, 1.36, 0.17],
  needle: [0, 0.06, 1.34, 0.18],
  bulwark: [0.42, 0.08, 1.74, 0.24],
  brood: [0.5, 0.1, 2.86, 0.33],
};

const turn = new Quaternion();
const euler = new Euler(0, 0, 0, 'YXZ');

/** All normal enemies: one draw call per type. */
export class EnemiesView {
  readonly group = new Group();
  private readonly material = createHullMaterial({ panelScale: 1.5 });
  private readonly sets = Object.fromEntries(
    ENEMY_ORDER.map((id) => [id, new Instances(enemyGeometry(id), this.material, id === 'brood' ? 8 : LIMITS.enemies)]),
  ) as Record<EnemyId, Instances>;

  constructor() {
    for (const s of Object.values(this.sets)) this.group.add(s.mesh);
  }

  update(w: World, alpha: number, time: number, flames: Flames, shields: ShieldView): void {
    const { sets } = this;
    for (const s of Object.values(sets)) s.begin();
    for (let i = 0; i < w.enemies.count; i++) {
      const e = w.enemies.items[i]!;
      if (e.dead) continue;
      const x = lerp(e.px, e.x, alpha);
      const y = lerp(e.py, e.y, alpha);
      const z = lerp(e.pz, e.z, alpha);
      const heading = lerpAngle(e.pheading, e.heading, alpha);
      const bank = lerp(e.pbank, e.bank, alpha);
      const dy = e.y - e.py;
      const run = Math.hypot(e.x - e.px, e.z - e.pz);
      const pitch = Math.abs(dy) > 1e-4 ? clamp(Math.atan2(dy, run + 1e-4), -0.9, 0.9) : 0;
      const scale = e.r / ENEMIES[e.kind].r;
      const phase = e.id * 2.39;
      if (e.kind === 'mine') turn.setFromEuler(euler.set(Math.sin(time * 0.9 + phase) * 0.35, time * 1.1 + phase, 0));
      else turn.setFromEuler(euler.set(pitch, heading, bank));
      sets[e.kind].add(
        x,
        y,
        z,
        turn,
        scale,
        scale,
        scale,
        e.flash,
        clamp(1 - e.hp / e.maxHp, 0, 1),
        e.charge,
        e.elite ? 1 : 0,
      );

      const engine = ENGINES[e.kind];
      if (engine) {
        const [ex, ey, ez, er] = engine;
        const s = Math.sin(heading);
        const c = Math.cos(heading);
        const speed = clamp(run * 120, 6, 60);
        const length = er * (4 + speed * 0.24) * (0.92 + 0.08 * Math.sin(time * 40 + phase));
        for (let side = ex === 0 ? 0 : -1; side <= 1; side += 2) {
          const lx = ex * side * scale;
          const lz = ez * scale;
          flames.add(
            x + lx * c + lz * s,
            y + ey * scale,
            z - lx * s + lz * c,
            s,
            0,
            c,
            length,
            er * scale,
            1,
            0.3,
            0.07,
            0.85,
          );
          if (ex === 0) break;
        }
      }
      if (e.shieldMax > 0 && e.shield > 0) {
        const left = e.shield / e.shieldMax;
        shields.add(x, y, z, e.r * 1.32, 0.35 + left * 0.45, e.flash * 0.75, Math.sin(phase) * 0.8, true);
      }
    }
    for (const s of Object.values(sets)) s.end();
  }

  dispose(): void {
    for (const s of Object.values(this.sets)) s.dispose();
    this.material.dispose();
  }
}
