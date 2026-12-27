import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { SHIP_ORDER } from '@/content/ships';
import { ENEMIES } from '@/content/enemies';
import { BOSS_PIECES, bossPiece } from '@/render/models/bosses';
import { ENEMY_ORDER, enemyGeometry } from '@/render/models/enemyShips';
import { droneGeometry, shipModel } from '@/render/models/playerShips';

const check = (g: BufferGeometry, maxTriangles: number): void => {
  for (const name of ['position', 'normal', 'color', 'aMat']) {
    const a = g.getAttribute(name);
    expect(a, name).toBeDefined();
    let bad = 0;
    for (const v of a.array) if (!Number.isFinite(v)) bad++;
    expect(bad, `${name} holds invalid numbers`).toBe(0);
  }
  const triangles = g.getAttribute('position').count / 3;
  expect(triangles).toBeGreaterThan(20);
  expect(triangles).toBeLessThan(maxTriangles);
};

describe('player ships', () => {
  it.each(SHIP_ORDER)('%s is a clean model', (id) => {
    const m = shipModel(id);
    check(m.geometry, 14_000);
    expect(m.engines.length).toBeGreaterThan(1);
    m.geometry.computeBoundingBox();
    const { min, max } = m.geometry.boundingBox!;
    // Same left and right, nose towards -z.
    expect(Math.abs(min.x + max.x)).toBeLessThan(0.05);
    expect(-min.z).toBeGreaterThan(max.z);
  });

  it('drone is a clean model', () => check(droneGeometry(), 3000));
});

describe('enemy ships', () => {
  it.each(ENEMY_ORDER)('%s is a clean model that fits its hit circle', (id) => {
    const g = enemyGeometry(id);
    check(g, id === 'brood' ? 16_000 : 9000);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    const reach = Math.max(max.x, -min.x);
    const { r } = ENEMIES[id];
    // What you see is what you hit: the model may stick out a little, but not much.
    expect(reach).toBeGreaterThan(r * 0.75);
    expect(reach).toBeLessThan(r * 1.35);
  });
});

describe('boss pieces', () => {
  it.each(BOSS_PIECES)('%s is a clean model', (id) => check(bossPiece(id), 24_000));
});
