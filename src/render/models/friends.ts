import type { BufferGeometry } from 'three';
import { foil, Kit, oval, type Paint, type V3 } from '../kit';
import { P } from './paints';

/** A small fighter in the colours of the plane it belongs to. */
export const wingmanGeometry = (): BufferGeometry => {
  const k = new Kit();
  k.loft(
    [
      oval(-1.05, 0, 0.015, 0.015, 0.015),
      oval(-0.75, 0, 0.075, 0.06, 0.05, 2.2),
      oval(-0.25, 0.01, 0.15, 0.12, 0.1, 2.4),
      oval(0.3, 0.02, 0.18, 0.14, 0.12, 2.6),
      oval(0.72, 0.02, 0.13, 0.1, 0.09, 2.4),
    ],
    (_x, y, z) => (z < -0.72 ? P.dark : z > 0.5 ? P.mech : y < -0.04 ? P.boneShade : P.bone),
  );
  k.loft(
    [
      oval(-0.55, 0.08, 0.015, 0.015, 0.015),
      oval(-0.3, 0.1, 0.085, 0.09, 0.03, 2.1),
      oval(0.05, 0.13, 0.015, 0.015, 0.015),
    ],
    P.glass,
    { crease: 1 },
  );
  k.both((s) => {
    k.loft(
      [
        foil(s * 0.12, 0, -0.2, 0.62, 0.06),
        foil(s * 0.5, 0.03, 0.08, 0.62, 0.045),
        foil(s * 0.95, 0.1, 0.42, 0.74, 0.014),
      ],
      (x) => (Math.abs(x) > 0.62 ? P.flame : P.bone),
      { crease: 0.5 },
    );
    k.tube(0.03, 0.036, 0.7, P.steel, [s * 0.36, -0.03, -0.35], [0, 0, 0], 8);
    k.tube(0.024, 0.024, 0.02, P.mint, [s * 0.36, -0.03, -0.71], [0, 0, 0], 8);
    k.group([s * 0.2, 0.1, 0.5], [0, 0, s * -0.4], () => k.box(0.03, 0.3, 0.24, P.flame, [0, 0.12, 0]));
  });
  k.tube(0.1, 0.12, 0.2, P.mech, [0, 0.02, 0.78], [0, 0, 0], 14);
  k.tube(0.08, 0.08, 0.03, P.mint, [0, 0.02, 0.89], [0, 0, 0], 12);
  return k.build();
};

/** A moon of pale stone with light in some of its craters. */
export const moonGeometry = (): BufferGeometry => {
  const k = new Kit();
  const stone: Paint = { color: 0xd9d2c0, metal: 0.05, rough: 0.7, panel: 0.35 };
  const crater: Paint = { color: 0x9a927f, metal: 0.05, rough: 0.8, panel: 0 };
  k.ball(0.78, stone, [0, 0, 0], 1, undefined, 28);
  // Flat craters all around, some of them with light on the ground
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < 18; i++) {
    const y = 1 - ((i + 0.5) / 18) * 2;
    const flat = Math.sqrt(1 - y * y);
    const a = i * golden;
    const r = 0.1 + 0.11 * ((i * 0.618) % 1);
    const at = (d: number): V3 => [Math.cos(a) * flat * d, y * d, Math.sin(a) * flat * d];
    const d = Math.sqrt(0.78 ** 2 - r * r);
    k.ball(r, crater, at(d - r * 0.62), 1, undefined, 10);
    if (i % 3 === 0) k.ball(r * 0.6, P.mint, at(d - r * 0.2), 1, undefined, 8);
  }
  return k.build();
};
