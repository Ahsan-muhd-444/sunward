import { CatmullRomCurve3, Vector3 } from 'three';
import type { Kit, Paint, PaintLike, V3 } from '../../kit';
import { P } from '../paints';

export const PI = Math.PI;
export const TAU = PI * 2;

/** The black that stands between two colours, and the paint of everything that lies in the shade. */
export const GAP: Paint = P.black;

/** The same paint in less light. For what hangs far below the fight: nobody can hit it, so it must not shout. */
export const dim = (paint: Paint, k: number): Paint => {
  const c = paint.color;
  const part = (shift: number): number => Math.round(((c >> shift) & 255) * k) << shift;
  return { ...paint, color: part(16) | part(8) | part(0) };
};

/**
 * Paint for plates of a boss that looks at the player (+z): one paint on top, one in front, dark below and behind.
 * The fight is seen from the front and a little from above, so nothing else is ever in sight.
 */
export const plate =
  (top: Paint, front: Paint = top, under: Paint = P.iron): PaintLike =>
  (_x, _y, _z, _nx, ny, nz) =>
    ny > 0.62 ? top : ny > -0.25 || nz > 0.55 ? front : under;

/** For blades that stand upright: the flat side in one paint, the sharp edges in another. */
export const edged =
  (flat: Paint, sharp: Paint): PaintLike =>
  (_x, _y, _z, nx) =>
    Math.abs(nx) > 0.6 ? sharp : flat;

const curveOf = (path: V3[]): CatmullRomCurve3 => new CatmullRomCurve3(path.map((p) => new Vector3(...p)));

/** Points on a smooth curve through `path`, from `a` to `b` (0 to 1). */
export const between = (path: V3[], a: number, b: number, n: number): V3[] => {
  const curve = curveOf(path);
  return Array.from({ length: n }, (_, i): V3 => {
    const { x, y, z } = curve.getPointAt(Math.min(1, Math.max(0, a + ((b - a) * i) / (n - 1))));
    return [x, y, z];
  });
};

/**
 * A horn or a limb made of pieces with gaps between them, like the body of a coral snake.
 * `paints` repeat from the root to the tip. What shines through the gaps is `inside`.
 */
export const banded = (
  k: Kit,
  path: V3[],
  width: (t: number) => number,
  thick: (t: number) => number,
  paints: readonly PaintLike[],
  o: { n: number; gap?: number; up?: V3; inside?: Paint; shape?: 'blade' | 'tube'; sharp?: number },
): void => {
  const gap = o.gap ?? 0.12;
  for (let i = 0; i < o.n; i++) {
    const t0 = i / o.n;
    const t1 = (i + 1 - (i === o.n - 1 ? 0 : gap)) / o.n;
    k.sweep(
      between(path, t0, t1, 10),
      (t) => width(t0 + (t1 - t0) * t),
      (t) => thick(t0 + (t1 - t0) * t),
      paints[i % paints.length]!,
      { up: o.up, shape: o.shape, sharp: o.sharp },
    );
  }
  k.sweep(
    between(path, 0.01, 0.97, 14),
    (t) => width(t) * 0.62,
    (t) => thick(t) * 0.62,
    o.inside ?? GAP,
    { up: o.up, shape: o.shape, sharp: o.sharp },
  );
};

/**
 * Something round that stands upright, from a profile of [radius, height].
 * The profile may run up or down. Turned the wrong way, one would look into the body instead of at it.
 */
export const turned = (
  k: Kit,
  profile: [radius: number, height: number][],
  paint: PaintLike,
  o: { sides?: number; crease?: number; at?: V3 } = {},
): void => {
  let volume = 0;
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]!;
    const [r1, y1] = profile[i]!;
    volume += (r0 * r0 + r0 * r1 + r1 * r1) * (y1 - y0);
  }
  const rising = volume < 0 ? profile.toReversed() : profile;
  k.lathe(rising, paint, o.at ?? [0, 0, 0], [-PI / 2, 0, 0], o.sides ?? 28, o.crease ?? 0.4);
};

/** Builds something along the line from `a` to `b`: inside `fn` the line is +z, and up stays up. */
export const along = (k: Kit, a: V3, b: V3, fn: (length: number) => void): void => {
  const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const length = d.length();
  d.normalize();
  k.group(a, [0, Math.atan2(d.x, d.z), 0], () => k.group([0, 0, 0], [Math.asin(-d.y), 0, 0], () => fn(length)));
};
