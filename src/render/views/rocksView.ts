import { Group, Quaternion, Vector3 } from 'three';
import { clamp01, lerp } from '@/core/math';
import { farSize, LIMITS } from '@/sim/config';
import type { World } from '@/sim/world';
import { createEdge } from '../gl/edge';
import { Instances } from '../gl/instances';
import { createHullMaterial } from '../materials/hull';
import { createRockMaterial } from '../materials/rock';
import { crystalGeometry, ROCK_VARIANTS, rockGeometry } from '../models/rocks';

const turn = new Quaternion();
const axis = new Vector3();

/** Asteroids. Eight shapes, each with a finer version for the two largest sizes. */
export class RocksView {
  readonly group = new Group();
  private readonly material = createRockMaterial();
  private readonly edge = createEdge({ stone: true });
  private readonly gold = createHullMaterial({ panelScale: 2 });
  private readonly small = Array.from(
    { length: ROCK_VARIANTS },
    (_, i) => new Instances(rockGeometry(i, false), this.material, LIMITS.rocks, { edge: this.edge }),
  );
  private readonly large = Array.from(
    { length: ROCK_VARIANTS },
    (_, i) => new Instances(rockGeometry(i, true), this.material, LIMITS.rocks, { edge: this.edge }),
  );
  private readonly crystals = new Instances(crystalGeometry(), this.gold, 12);

  constructor() {
    for (const s of [...this.small, ...this.large, this.crystals]) {
      this.group.add(s.mesh);
      if (s.edge) this.group.add(s.edge);
    }
  }

  update(w: World, alpha: number): void {
    const all = [...this.small, ...this.large];
    for (const s of all) s.begin();
    this.crystals.begin();
    for (let i = 0; i < w.rocks.count; i++) {
      const r = w.rocks.items[i]!;
      if (r.hp <= 0) continue;
      const x = lerp(r.px, r.x, alpha);
      const y = lerp(r.py, r.y, alpha);
      const z = lerp(r.pz, r.z, alpha);
      turn.setFromAxisAngle(axis.set(r.axisX, r.axisY, r.axisZ), lerp(r.pangle, r.angle, alpha));
      const s = r.r * farSize(z);
      const set = r.size >= 2 ? this.large : this.small;
      set[r.variant % ROCK_VARIANTS]!.add(
        x,
        y,
        z,
        turn,
        s,
        s,
        s,
        r.flash * 0.8,
        clamp01(1 - r.hp / r.maxHp),
        (r.id * 0.618) % 1,
        r.size,
      );
      if (r.rich) this.crystals.add(x, y, z, turn, s, s, s, r.flash * 0.4, 0, 0, 0);
    }
    for (const s of all) s.end();
    this.crystals.end();
  }

  dispose(): void {
    for (const s of [...this.small, ...this.large, this.crystals]) s.dispose();
    this.material.dispose();
    this.edge.dispose();
    this.gold.dispose();
  }
}
