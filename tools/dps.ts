/** Prints the real damage per second of every weapon and level against one big target. */
import { test } from 'vitest';
import { MAX_LEVEL, WEAPON_ORDER } from '@/content/weapons';
import { idleInput } from '@/sim/bot';
import type { WeaponId } from '@/sim/types';
import { emptyRun, steps } from '../tests/helpers';

test('dps', () => {
  const measure = (weapon: WeaponId, level: number, missiles: number, drones: number): number => {
    const w = emptyRun({ weapon });
    const p = w.player;
    p.level = level;
    if (level > MAX_LEVEL) p.fused = weapon;
    p.missiles = missiles;
    p.drones = drones;
    p.droneT = 99;
    const e = w.spawnEnemy('brood', 0, -26)!;
    e.state = 1;
    e.fireT = e.b = 1e9;
    e.hp = e.maxHp = 1e9;
    const input = { ...idleInput(), fire: true };
    steps(w, 1, input);
    const before = e.hp;
    steps(w, 6, () => {
      p.invuln = 9;
      e.x = 0;
      e.timer = 0;
      return input;
    });
    return (before - e.hp) / 6;
  };
  for (const weapon of WEAPON_ORDER) {
    const row = [1, 2, 3, 4, 5, 6].map((lv) => measure(weapon, lv, 0, 0).toFixed(0).padStart(5));
    console.log(
      `${weapon.padEnd(8)} lv1-6: ${row.join(' ')}   lv5 + 3 missiles + 2 drones: ${measure(weapon, 5, 3, 2).toFixed(0)}`,
    );
  }
  console.log(
    `missiles alone on pulse lv1: ${[1, 2, 3].map((m) => (measure('pulse', 1, m, 0) - measure('pulse', 1, 0, 0)).toFixed(0)).join(' ')}`,
  );
});
