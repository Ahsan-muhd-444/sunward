import { Vector3, type PerspectiveCamera } from 'three';
import { clamp } from '@/core/math';
import type { Pool } from '@/core/pool';
import { GATE_LEAN, GATE_R, GATE_X } from '@/sim/gates';
import type { Beam, BossPart, Mover, ThreatId } from '@/sim/types';
import type { World } from '@/sim/world';

/** From the middle to the wing tips of the widest ship and to the end of its engines, in units of the world. */
const WING = 2.2;
const TAIL = 1.95;
/** The player has to see this much of the way in front of the ship, or shots come as a surprise. */
const AHEAD = 5;

/** A rectangle in the window, in pixels. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** A circle in a box. All three numbers are parts of its size, so 0, 1, 1 is a gauge in the lower left corner. */
export type Circle = readonly [x: number, y: number, radius: number];

const point = new Vector3();

/** Writes into `box` where the ship is in the window, together with a short piece of the way in front of it. */
export const findShip = (
  box: Box,
  camera: PerspectiveCamera,
  x: number,
  z: number,
  width: number,
  height: number,
): void => {
  const across = (dx: number): number => ((point.set(x + dx, 0, z).project(camera).x + 1) / 2) * width;
  const down = (dz: number): number => ((1 - point.set(x, 0, z + dz).project(camera).y) / 2) * height;
  box.left = across(-WING);
  box.right = across(WING);
  // More than 1 is behind the camera, and nobody sees the ship there.
  if (point.z > 1) box.right = box.left = -Infinity;
  box.top = down(-AHEAD);
  box.bottom = down(TAIL);
};

/** Does this part of the display cover the ship? */
export const covers = (part: Box, ship: Box, circle?: Circle): boolean => {
  if (!circle)
    return part.left < ship.right && part.right > ship.left && part.top < ship.bottom && part.bottom > ship.top;
  const width = part.right - part.left;
  const x = part.left + width * circle[0];
  const y = part.top + (part.bottom - part.top) * circle[1];
  return Math.hypot(clamp(x, ship.left, ship.right) - x, clamp(y, ship.top, ship.bottom) - y) < width * circle[2];
};

/** One side of a piece of the field: the direction that leads into it, and how far inside the middle of the field is. */
interface Side {
  x: number;
  z: number;
  d: number;
}

const corners = [new Vector3(), new Vector3(), new Vector3(), new Vector3()] as const;
const eye = new Vector3();
const sides: readonly Side[] = corners.map(() => ({ x: 0, z: 0, d: 0 }));
/** A line of sight that never meets the field ends here. */
const HORIZON = 300;

/** Finds the piece of the field that a rectangle in the window covers, and writes it into `sides`. */
const findField = (part: Box, camera: PerspectiveCamera, width: number, height: number): void => {
  eye.setFromMatrixPosition(camera.matrixWorld);
  corners.forEach((corner, i) => {
    const x = i === 0 || i === 3 ? part.left : part.right;
    const y = i < 2 ? part.top : part.bottom;
    corner
      .set((x / width) * 2 - 1, 1 - (y / height) * 2, 0.5)
      .unproject(camera)
      .sub(eye);
    const most = HORIZON / Math.hypot(corner.x, corner.z);
    corner.multiplyScalar(corner.y < 0 ? Math.min(most, -eye.y / corner.y) : most).add(eye);
  });
  sides.forEach((side, i) => {
    const a = corners[i]!;
    const b = corners[(i + 1) % 4]!;
    const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    side.x = (a.z - b.z) / long;
    side.z = (b.x - a.x) / long;
    side.d = -(side.x * a.x + side.z * a.z);
  });
};

const depth = (side: Side, x: number, z: number): number => side.x * x + side.z * z + side.d;

const inside = (x: number, z: number, r: number): boolean => {
  for (const side of sides) if (depth(side, x, z) < -r) return false;
  return true;
};

const crosses = (beam: Beam): boolean => {
  const dx = -Math.sin(beam.heading);
  const dz = -Math.cos(beam.heading);
  let from = 0;
  let to = beam.len;
  for (const side of sides) {
    const d = depth(side, beam.x, beam.z) + beam.width / 2;
    const slope = side.x * dx + side.z * dz;
    if (slope > 0) from = Math.max(from, -d / slope);
    else if (slope < 0) to = Math.min(to, -d / slope);
    else if (d < 0) return false;
  }
  return from < to;
};

const anyInside = (pool: Pool<Mover>): boolean => {
  for (let i = 0; i < pool.count; i++) {
    const it = pool.items[i]!;
    if (inside(it.x, it.z, it.r)) return true;
  }
  return false;
};

const partInside = (it: BossPart): boolean => it.state !== 'dead' && it.state !== 'hidden' && inside(it.x, it.z, it.r);

/** Is anything that can hurt the player behind this part of the display? */
export const dangerBehind = (
  part: Box,
  w: World,
  camera: PerspectiveCamera,
  width: number,
  height: number,
): boolean => {
  findField(part, camera, width, height);
  for (let i = 0; i < w.beams.count; i++) if (crosses(w.beams.items[i]!)) return true;
  return (
    anyInside(w.hostile) || anyInside(w.rocks) || anyInside(w.enemies) || (w.boss?.parts.some(partInside) ?? false)
  );
};

/** Where the card of a gate goes, and the top of that gate, in pixels of the window. */
export interface CardSpot {
  left: number;
  top: number;
  gateX: number;
  gateY: number;
}

/** The ring has a rim, and the card keeps a little distance to it. */
const ABOVE = GATE_R * 1.12;

/** Finds the upper end of all three gates. `z` is how far away they are. */
export const findGates = (
  spots: readonly CardSpot[],
  camera: PerspectiveCamera,
  z: number,
  width: number,
  height: number,
): void => {
  spots.forEach((spot, i) => {
    point.set(GATE_X[i]!, ABOVE * Math.cos(GATE_LEAN), z - ABOVE * Math.sin(GATE_LEAN)).project(camera);
    spot.gateX = ((point.x + 1) / 2) * width;
    spot.gateY = ((1 - point.y) / 2) * height;
  });
};

/** Puts the cards in a row above their gates. `gap` is the least distance between them, `room` is where they may be. */
export const placeCards = (
  spots: readonly CardSpot[],
  card: { width: number; height: number },
  gap: number,
  room: { left: number; right: number; top: number },
): void => {
  const [first, middle, last] = spots as readonly [CardSpot, CardSpot, CardSpot];
  const most = (room.right - room.left - card.width) / 2;
  const step = Math.min(Math.max((last.gateX - first.gateX) / 2, card.width + gap), most);
  // The camera turns with the ship. The row follows the gates as far as there is room.
  const half = step + card.width / 2;
  const x = clamp(middle.gateX, room.left + half, room.right - half);
  const y = Math.min(first.gateY, middle.gateY, last.gateY) - gap * 1.6 - card.height;
  spots.forEach((spot, i) => {
    spot.left = x + (i - 1) * step - card.width / 2;
    spot.top = Math.max(room.top, y);
  });
};

/** A thing in the window: its middle and its radius, in pixels. */
export interface Mark {
  x: number;
  y: number;
  r: number;
}

const thing = { x: 0, y: 0, z: 0, r: 0 };

/** Finds the enemy with this id, or else the closest rock, shot or beam of a kind, and writes it into `thing`. */
const findThing = (w: World, id: ThreatId, who: number): boolean => {
  let best = Infinity;
  const { player: p } = w;
  const take = (x: number, y: number, z: number, r: number): void => {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d >= best) return;
    best = d;
    thing.x = x;
    thing.y = y;
    thing.z = z;
    thing.r = r;
  };
  if (who > 0) w.enemies.forEach((e) => e.id === who && take(e.x, e.y, e.z, e.r));
  else {
    for (const pool of [w.rocks, w.hostile]) pool.forEach((it) => it.by === id && take(it.x, it.y, it.z, it.r));
    w.beams.forEach((b) => {
      if (b.by !== id) return;
      const dx = -Math.sin(b.heading);
      const dz = -Math.cos(b.heading);
      const along = clamp((p.x - b.x) * dx + (p.z - b.z) * dz, 0, b.len);
      take(b.x + dx * along, 0, b.z + dz * along, Math.max(1, b.width / 2));
    });
  }
  return best < Infinity;
};

/** Finds in the window who a name card is about. False if there is nobody to point at. */
export const findThreat = (
  mark: Mark,
  w: World,
  { id, who }: { id: ThreatId; who: number },
  camera: PerspectiveCamera,
  width: number,
  height: number,
): boolean => {
  if (!findThing(w, id, who)) return false;
  const { x, y, z, r } = thing;
  point.set(x, y, z).project(camera);
  if (point.z > 1) return false;
  const middle = point.x;
  mark.x = ((middle + 1) / 2) * width;
  mark.y = ((1 - point.y) / 2) * height;
  // The ring is as wide as the thing itself, with some air around it, and never too small to see.
  mark.r = Math.max(height * 0.022, (Math.abs(point.set(x + r, y, z).project(camera).x - middle) / 2) * width * 1.5);
  return true;
};

const note: Box = { left: 0, top: 0, right: 0, bottom: 0 };
const target: Box = { left: 0, top: 0, right: 0, bottom: 0 };

/**
 * Puts a card next to a mark, on the side that has more room, or below or above it in a narrow window. It never covers
 * the mark, and it keeps off everything in `taken`, like the ship, as long as there is a place for that.
 */
export const placeNote = (
  spot: { left: number; top: number },
  mark: Mark,
  card: { width: number; height: number },
  gap: number,
  room: Box,
  taken: readonly Box[],
): void => {
  const { width, height } = card;
  const air = mark.r + gap / 2;
  target.left = mark.x - air;
  target.right = mark.x + air;
  target.top = mark.y - air;
  target.bottom = mark.y + air;
  const away = mark.r + gap * 2.5;
  const sides = [mark.x + away, mark.x - away - width];
  if (room.right - mark.x <= mark.x - room.left) sides.reverse();
  const heights = [mark.y - height / 2, mark.y + away, mark.y - away - height, room.top, room.bottom - height];
  for (const b of taken) {
    heights.push(b.top - gap - height, b.bottom + gap);
    sides.push(b.right + gap, b.left - gap - width);
  }
  // In a window without any room it stands where it is at least inside.
  spot.left = clamp(sides[0]!, room.left, room.right - width);
  spot.top = clamp(heights[0]!, room.top, room.bottom - height);
  let best = Infinity;
  for (const y of heights)
    for (const x of sides) {
      note.left = clamp(x, room.left, room.right - width);
      note.top = clamp(y, room.top, room.bottom - height);
      note.right = note.left + width;
      note.bottom = note.top + height;
      if (covers(note, target)) continue;
      let hidden = 0;
      for (const b of taken) if (covers(note, b)) hidden++;
      if (hidden >= best) continue;
      best = hidden;
      spot.left = note.left;
      spot.top = note.top;
      if (best === 0) return;
    }
};
