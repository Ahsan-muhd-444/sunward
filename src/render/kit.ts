import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng } from '@/core/rng';

/**
 * A small modelling kit. Every ship, enemy, boss and structure in the game is built with it.
 *
 * Shapes are described with cross-sections and simple solids, get a "paint", and are merged into
 * one geometry. The paint is stored per vertex, so a whole ship is drawn with a single material
 * in a single draw call.
 */
export interface Paint {
  color: number;
  metal?: number;
  rough?: number;
  /** Light it gives off. Values above 1 bloom. */
  glow?: number;
  /** 0..1 how strongly panel lines show. */
  panel?: number;
}

export type PaintLike = Paint | ((x: number, y: number, z: number, nx: number, ny: number, nz: number) => Paint);
export type V3 = [x: number, y: number, z: number];
export type Ring = V3[];

const tmpColor = new Color();
const DEFAULT_CREASE = 0.62;

const signedVolume = (g: BufferGeometry): number => {
  const p = g.getAttribute('position');
  const idx = g.getIndex();
  const n = idx ? idx.count : p.count;
  let v = 0;
  for (let i = 0; i < n; i += 3) {
    const [a, b, c] = idx ? [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] : [i, i + 1, i + 2];
    const ax = p.getX(a!),
      ay = p.getY(a!),
      az = p.getZ(a!);
    const bx = p.getX(b!),
      by = p.getY(b!),
      bz = p.getZ(b!);
    const cx = p.getX(c!),
      cy = p.getY(c!),
      cz = p.getZ(c!);
    v += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return v;
};

const flip = (g: BufferGeometry): void => {
  const idx = g.getIndex()!;
  const a = idx.array as Uint16Array | Uint32Array;
  for (let i = 0; i < a.length; i += 3) {
    const t = a[i + 1]!;
    a[i + 1] = a[i + 2]!;
    a[i + 2] = t;
  }
};

/** Cross-section around the z axis. `n` bends the shape: 2 is an ellipse, 4 is close to a box. */
export const oval = (z: number, y: number, w: number, top: number, bottom: number, n = 2.4, sides = 16): Ring =>
  Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const px = Math.sign(c) * Math.abs(c) ** (2 / n) * w;
    const py = Math.sign(s) * Math.abs(s) ** (2 / n) * (s > 0 ? top : bottom);
    return [px, y + py, z] as V3;
  });

/** Hard-edged cross-section with cut corners. */
export const chamfer = (z: number, y: number, w: number, top: number, bottom: number, cut = 0.35): Ring => {
  const cx = w * cut;
  const ct = top * cut * 1.2;
  const cb = bottom * cut * 1.2;
  return [
    [w, y + top - ct, z],
    [w - cx, y + top, z],
    [-w + cx, y + top, z],
    [-w, y + top - ct, z],
    [-w, y - bottom + cb, z],
    [-w + cx, y - bottom, z],
    [w - cx, y - bottom, z],
    [w, y - bottom + cb, z],
  ];
};

/** Wing cross-section at a given x: thin wedge with a flat back edge. */
export const foil = (x: number, y: number, front: number, back: number, thick: number): Ring => {
  const len = back - front;
  return [
    [x, y, front],
    [x, y + thick * 0.62, front + len * 0.16],
    [x, y + thick, front + len * 0.42],
    [x, y + thick * 0.5, front + len * 0.86],
    [x, y + thick * 0.14, back],
    [x, y - thick * 0.14, back],
    [x, y - thick * 0.42, front + len * 0.82],
    [x, y - thick * 0.7, front + len * 0.4],
    [x, y - thick * 0.4, front + len * 0.14],
  ];
};

/** Vertical fin cross-section at a given height. */
export const fin = (y: number, x: number, front: number, back: number, thick: number): Ring => {
  const len = back - front;
  return [
    [x, y, front],
    [x + thick, y, front + len * 0.3],
    [x + thick * 0.7, y, front + len * 0.8],
    [x + thick * 0.2, y, back],
    [x - thick * 0.2, y, back],
    [x - thick * 0.7, y, front + len * 0.8],
    [x - thick, y, front + len * 0.3],
  ];
};

/** Paints that are replaced while a model is built. So the same parts can look different on every ship. */
export type Coat = ReadonlyMap<Paint, Paint>;

export class Kit {
  private readonly parts: BufferGeometry[] = [];
  private readonly base = new Matrix4();
  private readonly coat: Coat;

  constructor(coat: Coat = new Map()) {
    this.coat = coat;
  }

  /** Transform for the parts added inside `fn`. */
  group(at: V3, rot: V3, fn: () => void, scale: number | V3 = 1): this {
    const before = this.base.clone();
    this.base.multiply(matrix(at, rot, scale));
    fn();
    this.base.copy(before);
    return this;
  }

  /** Runs `fn` once for each side: 1 is right, -1 is left. */
  both(fn: (side: 1 | -1) => void): this {
    fn(1);
    fn(-1);
    return this;
  }

  add(
    source: BufferGeometry,
    paint: PaintLike,
    at: V3 = [0, 0, 0],
    rot: V3 = [0, 0, 0],
    scale: number | V3 = 1,
    crease = DEFAULT_CREASE,
  ): this {
    let g = source;
    for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
    g = toCreasedNormals(g, crease);
    g.applyMatrix4(matrix(at, rot, scale));
    g.applyMatrix4(this.base);
    paintGeometry(g, paint, this.coat);
    this.parts.push(g);
    return this;
  }

  /** Skins a row of cross-sections. All rings need the same number of points. */
  loft(rings: Ring[], paint: PaintLike, options: { crease?: number; caps?: boolean } = {}): this {
    const n = rings[0]!.length;
    const pos: number[] = [];
    for (const ring of rings) for (const p of ring) pos.push(...p);
    const index: number[] = [];
    for (let r = 0; r < rings.length - 1; r++) {
      for (let i = 0; i < n; i++) {
        const a = r * n + i;
        const b = r * n + ((i + 1) % n);
        index.push(a, b, a + n, b, b + n, a + n);
      }
    }
    if (options.caps !== false) {
      for (const r of [0, rings.length - 1]) {
        const ring = rings[r]!;
        const c = pos.length / 3;
        const mid = [0, 0, 0];
        for (const p of ring) for (let k = 0; k < 3; k++) mid[k]! += p[k]! / n;
        pos.push(...mid);
        for (let i = 0; i < n; i++) {
          const a = r * n + i;
          const b = r * n + ((i + 1) % n);
          if (r === 0) index.push(c, b, a);
          else index.push(c, a, b);
        }
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(index);
    if (signedVolume(g) < 0) flip(g);
    return this.add(g, paint, undefined, undefined, undefined, options.crease);
  }

  /**
   * Pulls a cross-section along a path. `blade` gives sharp edges (horns, crescents, claws),
   * `tube` gives a round one (cables, pipes, arms). `up` is the direction of the thickness.
   */
  sweep(
    path: V3[],
    width: (t: number) => number,
    thick: (t: number) => number,
    paint: PaintLike,
    options: { shape?: 'blade' | 'tube'; up?: V3; crease?: number; sharp?: number } = {},
  ): this {
    const up = new Vector3(...(options.up ?? [0, 1, 0])).normalize();
    const corners = path.map((p) => new Vector3(...p));
    // Few points mean a hand-drawn curve: round it off.
    const points =
      path.length > 2 && path.length <= 9
        ? new CatmullRomCurve3(corners).getSpacedPoints((path.length - 1) * 5)
        : corners;
    const tangent = new Vector3();
    const side = new Vector3();
    const top = new Vector3();
    const n = points.length;
    const rings: Ring[] = points.map((p, i) => {
      tangent.subVectors(points[Math.min(n - 1, i + 1)]!, points[Math.max(0, i - 1)]!).normalize();
      side.crossVectors(tangent, up).normalize();
      top.crossVectors(side, tangent).normalize();
      const t = i / (n - 1);
      const w = Math.max(1e-3, width(t));
      const h = Math.max(1e-3, thick(t));
      const at = (a: number, b: number): V3 => [
        p.x + side.x * a + top.x * b,
        p.y + side.y * a + top.y * b,
        p.z + side.z * a + top.z * b,
      ];
      if (options.shape === 'tube') {
        return Array.from({ length: 10 }, (_, k) => {
          const a = (k / 10) * Math.PI * 2;
          return at(Math.cos(a) * w, Math.sin(a) * h);
        });
      }
      const s = options.sharp ?? 0.45;
      return [
        at(w, 0),
        at(w * s, h * 0.8),
        at(0, h),
        at(-w * s, h * 0.8),
        at(-w, 0),
        at(-w * s, -h * 0.8),
        at(0, -h),
        at(w * s, -h * 0.8),
      ];
    });
    return this.loft(rings, paint, { crease: options.crease ?? 0.5 });
  }

  /**
   * Crescent that lies flat and opens towards -z: the building block of the Shroud.
   * `arc` is how much of the circle it covers, `lift` bends the tips up or down.
   */
  crescent(
    o: {
      r: number;
      width: number;
      thick: number;
      arc: number;
      lift?: number;
      at?: V3;
      rot?: V3;
      steps?: number;
      stretch?: number;
      skew?: number;
    },
    paint: PaintLike,
  ): this {
    const steps = o.steps ?? 22;
    const path: V3[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = (t - 0.5) * o.arc;
      const k = Math.abs(t - 0.5) * 2;
      path.push([
        Math.sin(a) * o.r,
        (o.lift ?? 0) * k * k,
        Math.cos(a) * o.r * (o.stretch ?? 1) + (o.skew ?? 0) * Math.sin(a),
      ]);
    }
    const shape = (t: number): number => Math.max(0, 1 - Math.abs(t * 2 - 1) ** 2.2) ** 0.8;
    return this.group(o.at ?? [0, 0, 0], o.rot ?? [0, 0, 0], () => {
      this.sweep(
        path,
        (t) => o.width * shape(t) + 0.008,
        (t) => o.thick * shape(t) ** 0.7 + 0.005,
        paint,
      );
    });
  }

  box(w: number, h: number, d: number, paint: PaintLike, at: V3, rot?: V3): this {
    return this.add(new BoxGeometry(w, h, d), paint, at, rot);
  }

  /** Box with sloped sides, good for armour plates. */
  slab(w: number, h: number, d: number, paint: PaintLike, at: V3, rot?: V3, taper = 0.78): this {
    const g = new BoxGeometry(w, h, d);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * taper, p.getY(i), p.getZ(i) * taper);
    return this.add(g, paint, at, rot);
  }

  /** Cylinder along the z axis. `r0` is the front radius. */
  tube(
    r0: number,
    r1: number,
    length: number,
    paint: PaintLike,
    at: V3,
    rot: V3 = [0, 0, 0],
    sides = 16,
    open = false,
  ): this {
    const g = new CylinderGeometry(r0, r1, length, sides, 1, open);
    g.rotateX(-Math.PI / 2);
    return this.add(g, paint, at, rot, 1, 0.7);
  }

  cone(r: number, length: number, paint: PaintLike, at: V3, rot: V3 = [0, 0, 0], sides = 12): this {
    const g = new ConeGeometry(r, length, sides);
    g.rotateX(-Math.PI / 2);
    return this.add(g, paint, at, rot, 1, 0.7);
  }

  /** Rotates a profile of [radius, z] points around the z axis. */
  lathe(profile: [number, number][], paint: PaintLike, at: V3, rot: V3 = [0, 0, 0], sides = 20, crease = 0.6): this {
    const g = new LatheGeometry(
      profile.map(([r, z]) => new Vector2(r, z)),
      sides,
    );
    g.rotateX(Math.PI / 2);
    return this.add(g, paint, at, rot, 1, crease);
  }

  ball(r: number, paint: PaintLike, at: V3, scale: number | V3 = 1, rot?: V3, detail = 20): this {
    return this.add(new SphereGeometry(r, detail, Math.round(detail * 0.7)), paint, at, rot, scale, 1);
  }

  gem(r: number, paint: PaintLike, at: V3, scale: number | V3 = 1, rot?: V3, detail = 0): this {
    return this.add(new IcosahedronGeometry(r, detail), paint, at, rot, scale, 0.1);
  }

  /** Ring that lies flat in the fight plane. */
  hoop(
    r: number,
    tube: number,
    paint: PaintLike,
    at: V3,
    rot: V3 = [0, 0, 0],
    sides = 48,
    arc = Math.PI * 2,
    tubeSides = 8,
  ): this {
    const g = new TorusGeometry(r, tube, tubeSides, sides, arc);
    g.rotateX(Math.PI / 2);
    return this.add(g, paint, at, rot, 1, 0.5);
  }

  /** Scatters small blocks over a flat area, for the busy look of machinery. */
  greeble(
    area: { x: [number, number]; z: [number, number]; y: number },
    count: number,
    size: [number, number],
    paint: PaintLike,
    seed: number,
    up = 1,
  ): this {
    const rng = new Rng(seed);
    for (let i = 0; i < count; i++) {
      const w = rng.range(size[0], size[1]);
      const d = rng.range(size[0], size[1]) * 1.4;
      const h = rng.range(size[0], size[1]) * 0.45;
      this.box(w, h, d, paint, [rng.range(...area.x), area.y + (h * 0.5 - 0.01) * up, rng.range(...area.z)]);
    }
    return this;
  }

  get triangles(): number {
    return this.parts.reduce((n, g) => n + g.getAttribute('position').count / 3, 0);
  }

  build(): BufferGeometry {
    const merged = mergeGeometries(this.parts, false);
    if (!merged) throw new Error('Nothing to build');
    for (const part of this.parts) part.dispose();
    this.parts.length = 0;
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    return merged;
  }
}

const matrix = (at: V3, rot: V3, scale: number | V3): Matrix4 =>
  new Matrix4().compose(
    new Vector3(...at),
    new Quaternion().setFromEuler(new Euler(rot[0], rot[1], rot[2])),
    typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale),
  );

const paintGeometry = (g: BufferGeometry, paint: PaintLike, coat: Coat): void => {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const n = pos.count;
  const color = new Float32Array(n * 3);
  const mat = new Float32Array(n * 4);
  const write = (i: number, raw: Paint): void => {
    const p = coat.get(raw) ?? raw;
    tmpColor.set(p.color);
    color[i * 3] = tmpColor.r;
    color[i * 3 + 1] = tmpColor.g;
    color[i * 3 + 2] = tmpColor.b;
    mat[i * 4] = p.metal ?? 0.5;
    mat[i * 4 + 1] = p.rough ?? 0.5;
    mat[i * 4 + 2] = p.glow ?? 0;
    mat[i * 4 + 3] = p.panel ?? 0.6;
  };
  if (typeof paint === 'function') {
    // One paint per triangle keeps the borders between colours sharp.
    for (let i = 0; i < n; i += 3) {
      const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
      const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
      const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
      const p = paint(cx, cy, cz, nor.getX(i), nor.getY(i), nor.getZ(i));
      for (let k = 0; k < 3; k++) write(i + k, p);
    }
  } else {
    for (let i = 0; i < n; i++) write(i, paint);
  }
  g.setAttribute('color', new BufferAttribute(color, 3));
  g.setAttribute('aMat', new BufferAttribute(mat, 4));
};
