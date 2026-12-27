import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng } from '@/core/rng';
import type { ShipId } from '@/sim/types';
import type { Paint } from '../../kit';
import { P } from '../paints';
import { droneGeometry, shipModel } from '../playerShips';
import { dim, TAU } from './shared';

/**
 * ECHO. The ship of the player, seen in a broken mirror: the same shape in the paint of the Shroud, cut into shards
 * with real gaps between them. Behind the gaps is a black hull that burns in the middle.
 */

export interface Shard {
  geometry: BufferGeometry;
  /** Where it belongs. The geometry has its middle at the origin, so it can turn on the spot. */
  at: Vector3;
}
export interface Twin {
  inside: BufferGeometry;
  /** Nose, left wing, right wing, tail and middle. Every one of them has cracks of its own. */
  shards: BufferGeometry[];
  /** The place of each shard. */
  places: Vector3[];
  /** Everything in one piece, for the images that are not real. */
  whole: BufferGeometry;
}

/** What each paint of the player turns into. */
const COLOURS: [own: Paint, hostile: Paint][] = [
  [P.bone, P.scarlet],
  [P.boneShade, P.vermilion],
  [P.flame, P.chalk],
  [P.amber, P.chalk],
  [P.petrol, P.chalk],
  [P.steel, dim(P.chalk, 0.75)],
  [P.mech, P.iron],
  [P.dark, P.black],
  [P.copper, P.vermilion],
  [P.glass, P.core],
  [P.mint, P.core],
  [P.mintSoft, P.ember],
  [P.redLamp, P.core],
  [P.whiteLamp, P.core],
];

/** Numbers per corner: place, normal, colour, and what the hull shader needs. */
const SIZE = 13;
type Soup = Float32Array;

/** A row of corners that grows. */
class Corners {
  private data = new Float32Array(SIZE * 3000);
  private n = 0;

  /** Takes the corner at place `o` of another row. */
  add(from: Soup | Float64Array, o: number): void {
    if (this.n + SIZE > this.data.length) {
      const more = new Float32Array(this.data.length * 2);
      more.set(this.data);
      this.data = more;
    }
    for (let k = 0; k < SIZE; k++) this.data[this.n++] = from[o + k]!;
  }

  get all(): Soup {
    return this.data.subarray(0, this.n);
  }
}

const tint = new Color();
const nameOf = (r: number, g: number, b: number, glows: boolean): string =>
  `${r.toFixed(3)},${g.toFixed(3)},${b.toFixed(3)},${glows ? 1 : 0}`;

/** The last numbers of a corner: what a paint looks like. */
const coat = (paint: Paint): readonly number[] => {
  tint.set(paint.color);
  return [tint.r, tint.g, tint.b, paint.metal ?? 0.5, paint.rough ?? 0.5, paint.glow ?? 0, paint.panel ?? 0.6];
};
const wear = (soup: Soup, o: number, paint: readonly number[]): void => {
  for (let k = 0; k < 7; k++) soup[o + 6 + k] = paint[k]!;
};

let swap: Map<string, readonly number[]> | null = null;

/** All corners of a model in a row, three for each triangle, in hostile paint. */
const darkened = (g: BufferGeometry): Soup => {
  if (!swap) {
    swap = new Map();
    for (const [own, hostile] of COLOURS) {
      tint.set(own.color);
      swap.set(nameOf(tint.r, tint.g, tint.b, own.glow !== undefined), coat(hostile));
    }
  }
  const [pos, nor, col, mat] = (['position', 'normal', 'color', 'aMat'] as const).map((n) => g.getAttribute(n).array);
  const n = pos!.length / 3;
  const out = new Float32Array(n * SIZE);
  let paint: readonly number[] | undefined;
  for (let i = 0; i < n; i++) {
    const o = i * SIZE;
    for (let k = 0; k < 3; k++) {
      out[o + k] = pos![i * 3 + k]!;
      out[o + 3 + k] = nor![i * 3 + k]!;
      out[o + 6 + k] = col![i * 3 + k]!;
    }
    for (let k = 0; k < 4; k++) out[o + 9 + k] = mat![i * 4 + k]!;
    // A triangle has one paint for all its corners.
    if (i % 3 === 0) paint = swap.get(nameOf(out[o + 6]!, out[o + 7]!, out[o + 8]!, out[o + 11]! > 0));
    if (paint) wear(out, o, paint);
  }
  return out;
};

const model = (soup: Soup): BufferGeometry => {
  const n = soup.length / SIZE;
  const g = new BufferGeometry();
  for (const [name, from, size] of [
    ['position', 0, 3],
    ['normal', 3, 3],
    ['color', 6, 3],
    ['aMat', 9, 4],
  ] as const) {
    const data = new Float32Array(n * size);
    for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) data[i * size + k] = soup[i * SIZE + from + k]!;
    g.setAttribute(name, new BufferAttribute(data, size));
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
};

/** Half the width of a crack. */
const CRACK = 0.05;

/** The sides of all shards, four numbers each: a shard is where `x * a + y * b + z * c <= d` for all of its sides. */
const sidesOf = (seeds: Vector3[]): Float64Array => {
  const sides: number[] = [];
  const n = new Vector3();
  for (const a of seeds)
    for (const b of seeds) {
      if (a === b) continue;
      // Half way between two seeds, moved back by half a crack
      n.subVectors(b, a).normalize();
      sides.push(n.x, n.y, n.z, (n.dot(a) + n.dot(b)) / 2 - CRACK);
    }
  return new Float64Array(sides);
};

/** How far a corner is on the wrong side. */
const beyond = (soup: Soup | Float64Array, o: number, sides: Float64Array, s: number): number =>
  soup[o]! * sides[s]! + soup[o + 1]! * sides[s + 1]! + soup[o + 2]! * sides[s + 2]! - sides[s + 3]!;

/** Cuts a flat shape of `n` corners at one side. Writes what is left of it to `out` and returns its number of corners. */
const cut = (shape: Float64Array, n: number, sides: Float64Array, s: number, out: Float64Array): number => {
  let left = 0;
  for (let i = 0; i < n; i++) {
    const a = i * SIZE;
    const b = ((i + 1) % n) * SIZE;
    const da = beyond(shape, a, sides, s);
    const db = beyond(shape, b, sides, s);
    if (da <= 0) {
      for (let k = 0; k < SIZE; k++) out[left * SIZE + k] = shape[a + k]!;
      left++;
    }
    if (da < 0 !== db < 0 && da !== db) {
      const t = da / (da - db);
      for (let k = 0; k < SIZE; k++) out[left * SIZE + k] = shape[a + k]! + (shape[b + k]! - shape[a + k]!) * t;
      left++;
    }
  }
  return left;
};

/** Breaks a model. `into` has the row for every shard. */
const shatter = (soup: Soup, seeds: Vector3[], into: Corners[]): void => {
  const sides = sidesOf(seeds);
  const each = (seeds.length - 1) * 4;
  const crossed = new Uint16Array(seeds.length);
  // Every cut adds one corner at most.
  let shape = new Float64Array(SIZE * (seeds.length + 3));
  let next = new Float64Array(shape.length);
  for (let t = 0; t < soup.length; t += SIZE * 3) {
    for (let i = 0; i < seeds.length; i++) {
      // Most triangles are far away from most shards, or in the middle of one. Neither needs a cut.
      let cuts = 0;
      let away = false;
      for (let s = i * each; s < (i + 1) * each && !away; s += 4) {
        let out = 0;
        for (let k = 0; k < 3; k++) if (beyond(soup, t + k * SIZE, sides, s) > 0) out++;
        away = out === 3;
        if (out > 0) crossed[cuts++] = s;
      }
      if (away) continue;
      if (cuts === 0) {
        for (let k = 0; k < 3; k++) into[i]!.add(soup, t + k * SIZE);
        // Shards do not overlap. What is whole in one of them is in no other.
        break;
      }
      let n = 3;
      for (let k = 0; k < SIZE * 3; k++) shape[k] = soup[t + k]!;
      for (let k = 0; k < cuts && n > 2; k++) {
        n = cut(shape, n, sides, crossed[k]!, next);
        [shape, next] = [next, shape];
      }
      for (let k = 1; k + 1 < n; k++) {
        into[i]!.add(shape, 0);
        into[i]!.add(shape, k * SIZE);
        into[i]!.add(shape, (k + 1) * SIZE);
      }
    }
  }
};

/** Where the shards are: close together around the point where something has hit the mirror, larger towards the edge. */
const seedsOf = (box: { min: Vector3; max: Vector3 }): Vector3[] => {
  const rng = new Rng(77);
  const middle = new Vector3().addVectors(box.min, box.max).multiplyScalar(0.5);
  const half = new Vector3().subVectors(box.max, box.min).multiplyScalar(0.5);
  const seeds: Vector3[] = [];
  for (const [n, r, turn] of [
    [5, 0.3, 0.4],
    [8, 0.78, 0.1],
    [7, 1.35, 0.6],
  ] as const)
    for (let i = 0; i < n; i++) {
      const a = ((i + turn + rng.range(-0.18, 0.18)) / n) * TAU;
      const d = r * rng.range(0.88, 1.12);
      seeds.push(
        new Vector3(
          middle.x + (0.12 + Math.sin(a) * d) * half.x,
          rng.range(-0.3, 0.3),
          middle.z + (-0.08 + Math.cos(a) * d) * half.z,
        ),
      );
    }
  return seeds;
};

/** Which part of the ship a shard belongs to. All shards of one part move together. */
const partOf = (x: number, z: number): number => {
  if (z < -0.42 && Math.abs(x) < 0.5) return 0;
  if (Math.abs(x) > 0.4) return x < 0 ? 1 : 2;
  return z > 0.42 ? 3 : 4;
};

const build = (ship: ShipId): Twin => {
  const source = shipModel(ship).geometry;
  const box = source.boundingBox!;
  const soup = darkened(source);
  const seeds = seedsOf(box);
  const half = new Vector3().subVectors(box.max, box.min).multiplyScalar(0.5);
  const middle = new Vector3().addVectors(box.min, box.max).multiplyScalar(0.5);
  const groups = Array.from({ length: 5 }, () => new Corners());
  shatter(
    soup,
    seeds,
    seeds.map((s) => groups[partOf((s.x - middle.x) / half.x, (s.z - middle.z) / half.z)]!),
  );

  // The hull behind the cracks: a little smaller, black, and on fire in the middle
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  const [ember, black] = [coat(P.ember), coat(P.black)];
  const hull = new Float32Array(soup.length);
  let n = 0;
  for (let t = 0; t < soup.length; t += SIZE * 3) {
    a.fromArray(soup, t);
    b.fromArray(soup, t + SIZE).sub(a);
    c.fromArray(soup, t + SIZE * 2).sub(a);
    // Nobody misses the tiny parts in there.
    if (b.cross(c).length() < 0.0012) continue;
    for (let o = t; o < t + SIZE * 3; o += SIZE) {
      const x = soup[o]! - middle.x;
      const z = soup[o + 2]! - middle.z;
      hull[n] = middle.x + x * 0.955;
      hull[n + 1] = soup[o + 1]! - 0.055;
      hull[n + 2] = middle.z + z * 0.96;
      for (let k = 3; k < 6; k++) hull[n + k] = soup[o + k]!;
      const heat = 1 - Math.hypot(x / half.x, z / half.z) / 0.62;
      wear(hull, n, heat > 0 ? ember : black);
      if (heat > 0) hull[n + 11] = 0.4 + 7 * heat;
      n += SIZE;
    }
  }

  const inside = model(hull.subarray(0, n));
  const places: Vector3[] = [];
  const shards: BufferGeometry[] = [];
  const parts = [inside];
  for (const group of groups) {
    const g = model(group.all);
    parts.push(g.clone());
    const at = g.boundingBox!.getCenter(new Vector3());
    g.translate(-at.x, -at.y, -at.z);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    places.push(at);
    shards.push(g);
  }
  const whole = mergeGeometries(parts, false)!;
  whole.computeBoundingBox();
  whole.computeBoundingSphere();
  return { inside, shards, places, whole };
};

const twins = new Map<ShipId, Twin>();

/** The dark twin of a ship. */
export const twinOf = (ship: ShipId): Twin => {
  let twin = twins.get(ship);
  if (!twin) twins.set(ship, (twin = build(ship)));
  return twin;
};

let wing: BufferGeometry | null = null;
/** The drones of the player, on the other side. */
export const darkDrone = (): BufferGeometry => (wing ??= model(darkened(droneGeometry())));
