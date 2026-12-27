import type { BufferGeometry } from 'three';
import { Rng } from '@/core/rng';
import { chamfer, Kit } from '../kit';
import { P } from './paints';

/** Wreckage of the shipyards, and the black frames of the shell around the sun. */
const girder = (k: Kit): void => {
  const len = 9;
  k.both((s) => {
    k.box(0.22, 0.22, len, P.iron, [s * 0.8, 0.8, 0]);
    k.box(0.22, 0.22, len, P.iron, [s * 0.8, -0.8, 0]);
  });
  for (let i = 0; i < 7; i++) {
    const z = -len / 2 + 0.4 + i * 1.36;
    k.box(1.7, 0.14, 0.14, P.bone2, [0, 0.8, z]);
    k.box(1.7, 0.14, 0.14, P.bone2, [0, -0.8, z]);
    k.both((s) => k.box(0.12, 2.0, 0.12, P.copper, [s * 0.8, 0, z + 0.55], [i % 2 ? 0.7 : -0.7, 0, 0]));
  }
  k.slab(1.4, 0.3, 1.2, P.bone2, [0.5, 1.0, 2.4], [0.2, 0.4, 0.1]);
};

const hullRib = (k: Kit): void => {
  for (let i = 0; i < 5; i++)
    k.hoop(
      2.6 - i * 0.1,
      0.16,
      i % 2 ? P.bone2 : P.iron,
      [0, 0, -3 + i * 1.5],
      [Math.PI / 2, 0, 0.35],
      26,
      3.6 - i * 0.35,
      6,
    );
  for (let i = 0; i < 4; i++) {
    const a = 0.7 + i * 0.75;
    k.box(0.16, 0.16, 6.4, P.iron, [Math.cos(a) * 2.45, Math.sin(a) * 2.45, 0]);
  }
  for (let i = 0; i < 4; i++)
    k.slab(
      1.6,
      0.08,
      1.3,
      i % 2 ? P.copper : P.bone2,
      [Math.cos(1.1 + i * 0.5) * 2.7, Math.sin(1.1 + i * 0.5) * 2.7, -2.2 + i * 1.4],
      [0, 0, 1.1 + i * 0.5 - Math.PI / 2],
    );
};

const tank = (k: Kit): void => {
  k.lathe(
    [
      [0.1, 2.4],
      [0.9, 2.2],
      [1.25, 1.6],
      [1.25, -1.6],
      [0.9, -2.2],
      [0.1, -2.4],
    ],
    P.copper,
    [0, 0, 0],
    [0, 0, 0],
    20,
  );
  for (let i = 0; i < 3; i++) k.hoop(1.3, 0.1, P.iron, [0, 0, -1.3 + i * 1.3], [Math.PI / 2, 0, 0], 24);
  k.tube(0.2, 0.2, 5.4, P.bone2, [1.35, 0.3, 0], [0, 0, 0], 8);
  k.box(0.3, 0.3, 0.3, P.emberSoft, [0, 1.3, 1.1]);
};

const plate = (k: Kit): void => {
  k.loft(
    [
      chamfer(-2.4, 0, 1.2, 0.1, 0.1),
      chamfer(-0.6, 0.2, 2.3, 0.12, 0.12),
      chamfer(1.4, 0.1, 1.9, 0.1, 0.1),
      chamfer(2.5, -0.3, 0.7, 0.06, 0.06),
    ],
    P.bone2,
  );
  k.greeble({ x: [-1.4, 1.4], z: [-1.6, 1.4], y: 0.2 }, 24, [0.15, 0.55], P.iron, 9);
  k.box(0.1, 0.06, 1.6, P.emberSoft, [0.9, 0.32, -0.2]);
};

const frame = (k: Kit): void => {
  // Triangle of the shell: three black beams with golden light on the inside
  const r = 6;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    k.group([0, 0, 0], [0, a, 0], () => {
      k.slab(r * 1.72, 0.7, 0.55, P.iron, [0, 0, r * 0.5]);
      k.box(r * 1.45, 0.12, 0.08, P.ember, [0, 0.1, r * 0.5 - 0.31]);
      k.slab(1.5, 0.95, 1.5, P.shell, [0, 0, r], [0, Math.PI / 4, 0]);
      for (let j = 0; j < 4; j++) k.slab(0.5, 0.3, 0.9, P.shellEdge, [-3 + j * 2, 0.4, r * 0.5]);
    });
  }
};

const shellPlate = (k: Kit): void => {
  const rng = new Rng(4);
  for (let i = 0; i < 9; i++) {
    const x = rng.range(-3, 3);
    const z = rng.range(-3, 3);
    k.slab(
      rng.range(1.4, 3),
      0.28,
      rng.range(1.4, 3),
      i % 3 ? P.shell : P.iron,
      [x, rng.range(-0.2, 0.2), z],
      [rng.range(-0.1, 0.1), Math.PI / 4, rng.range(-0.1, 0.1)],
    );
  }
  k.box(5.5, 0.1, 0.1, P.emberSoft, [0, 0.42, 0.6], [0, 0.5, 0]);
};

export type ScrapId = 'girder' | 'hullRib' | 'tank' | 'plate' | 'frame' | 'shellPlate';
const BUILDERS: Record<ScrapId, (k: Kit) => void> = { girder, hullRib, tank, plate, frame, shellPlate };
const cache = new Map<ScrapId, BufferGeometry>();

export const scrapGeometry = (id: ScrapId): BufferGeometry => {
  let g = cache.get(id);
  if (!g) {
    const k = new Kit();
    BUILDERS[id](k);
    cache.set(id, (g = k.build()));
  }
  return g;
};
export const SCRAP_IDS = Object.keys(BUILDERS) as ScrapId[];
