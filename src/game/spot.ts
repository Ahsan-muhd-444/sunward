import { Vector3, type PerspectiveCamera } from 'three';
import { clamp } from '@/core/math';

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
