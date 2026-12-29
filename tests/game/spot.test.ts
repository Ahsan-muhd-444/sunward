import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { covers, dangerBehind, findShip, findThreat, placeNote, type Box } from '@/game/spot';
import { CameraRig, type CameraMode } from '@/render/cameraRig';
import { shipModel } from '@/render/models/playerShips';
import type { ThreatId } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun } from '../helpers';

const [WIDTH, HEIGHT] = [1280, 720];

/** The camera of the game, after it has followed the ship to this place. */
const cameraAt = (x: number, z: number, mode: CameraMode = 'cinematic'): PerspectiveCamera => {
  const world = emptyRun();
  Object.assign(world.player, { x, px: x, z, pz: z });
  const rig = new CameraRig();
  rig.mode = mode;
  rig.shakeScale = 0;
  const camera = new PerspectiveCamera(46, WIDTH / HEIGHT, 0.5, 420);
  for (let i = 0; i < 120; i++) rig.update(camera, world, 1, 1 / 60);
  camera.updateMatrixWorld();
  return camera;
};

const see = (x: number, z: number, camera = cameraAt(x, z)): Box => {
  const box = { left: 0, top: 0, right: 0, bottom: 0 };
  findShip(box, camera, x, z, WIDTH, HEIGHT);
  return box;
};
const part = (left: number, top: number, width: number, height: number): Box => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

describe('where the ship is in the window', () => {
  it.each(['cinematic', 'arcade', 'chase'] as const)('finds the whole ship in the %s view', (mode) => {
    const p = new Vector3();
    for (const ship of ['kestrel', 'mistral', 'bastion'] as const) {
      const corners = shipModel(ship).geometry.getAttribute('position');
      for (const [x, z] of [
        [0, 1],
        [-14, 5],
        [12, -10],
      ] as const) {
        const camera = cameraAt(x, z, mode);
        const found = see(x, z, camera);
        const real = { left: Infinity, right: -Infinity, bottom: -Infinity };
        for (let i = 0; i < corners.count; i++) {
          p.fromBufferAttribute(corners, i).add({ x, y: 0, z }).project(camera);
          real.left = Math.min(real.left, ((p.x + 1) / 2) * WIDTH);
          real.right = Math.max(real.right, ((p.x + 1) / 2) * WIDTH);
          real.bottom = Math.max(real.bottom, ((1 - p.y) / 2) * HEIGHT);
        }
        // Never much smaller than the ship, and never much larger.
        const where = `${ship} at ${x}, ${z}`;
        const size = found.right - found.left;
        expect((real.left - found.left) / size, where).toBeGreaterThan(-0.1);
        expect((real.left - found.left) / size, where).toBeLessThan(0.15);
        expect((found.right - real.right) / size, where).toBeGreaterThan(-0.1);
        expect((found.right - real.right) / size, where).toBeLessThan(0.15);
        expect((found.bottom - real.bottom) / size, where).toBeGreaterThan(-0.1);
        expect((found.bottom - real.bottom) / size, where).toBeLessThan(0.1);
      }
    }
  });

  it('knows when a message covers the ship or the way in front of it', () => {
    const ship = see(0, 2);
    const { left, top, right, bottom } = ship;
    expect(bottom - top).toBeGreaterThan(right - left);
    expect(covers(part(left - 100, bottom - 50, 150, 40), ship)).toBe(true);
    expect(covers(part(left - 100, top - 30, 300, 40), ship)).toBe(true);
    // Next to it, far ahead of it, and behind it, where nothing comes any more.
    expect(covers(part(left - 104, bottom - 50, 100, 40), ship)).toBe(false);
    expect(covers(part(left - 100, top - 44, 300, 40), ship)).toBe(false);
    expect(covers(part(left - 100, bottom + 4, 300, 40), ship)).toBe(false);
  });

  it('takes a gauge for the quarter of a circle that it is', () => {
    // Up to 250 pixels around the lower left corner of the window.
    const gauge = part(0, HEIGHT - 250, 250, 250);
    const round = [0, 1, 1] as const;
    expect(covers(gauge, part(140, HEIGHT - 170, 40, 40), round)).toBe(true);
    // In the corner of the box, but outside the circle.
    const corner = part(215, HEIGHT - 255, 40, 40);
    expect(covers(gauge, corner)).toBe(true);
    expect(covers(gauge, corner, round)).toBe(false);
  });

  it('covers nothing while the ship is behind the camera', () => {
    const everywhere = part(-5000, -5000, 10_000, 10_000);
    expect(covers(everywhere, see(0, 2))).toBe(true);
    expect(covers(everywhere, see(0, 60, cameraAt(0, 2)))).toBe(false);
  });
});

describe('danger behind a message', () => {
  const camera = cameraAt(0, 2);
  const [x, z] = [-12, -3];
  /** A message as large as one on the radio, with this place behind its middle. */
  const message = ((): Box => {
    const p = new Vector3(x, 0, z).project(camera);
    return part(((p.x + 1) / 2) * WIDTH - 150, ((1 - p.y) / 2) * HEIGHT - 35, 300, 70);
  })();
  const behind = (fill: (w: World) => void): boolean => {
    const w = emptyRun();
    fill(w);
    return dangerBehind(message, w, camera, WIDTH, HEIGHT);
  };

  it.each([
    ['a shot', (w: World) => w.shootHostile('orb', x, z, Math.PI, 10, 36)],
    ['a rock', (w: World) => w.spawnRock(1, x, z, 0, 8)],
    ['the edge of a huge rock', (w: World) => w.spawnRock(3, x, z - 5, 0, 8)],
    ['an enemy', (w: World) => w.spawnEnemy('dart', x, z)],
    ['a beam and its warning', (w: World) => w.spawnBeam({ x, z: -60, heading: Math.PI, width: 1, warm: 1, live: 1 })],
  ])('notices %s', (_, fill) => {
    expect(behind(fill)).toBe(true);
  });

  it('is not there when all of it is somewhere else, or belongs to the player', () => {
    expect(behind(() => undefined)).toBe(false);
    expect(
      behind((w) => {
        w.shootHostile('orb', -x, z, Math.PI, 10, 36);
        w.spawnRock(3, x, z - 14, 0, 8);
        w.spawnEnemy('dart', 0, -20);
        w.spawnBeam({ x: 4, z: -60, heading: Math.PI, width: 1, warm: 1, live: 1 });
        w.spawnPickup('salvage', x, z);
      }),
    ).toBe(false);
  });
});

describe('who a name card is about', () => {
  const camera = cameraAt(0, 0);
  const mark = { x: 0, y: 0, r: 0 };
  const look = (w: World, id: ThreatId, who = 0): boolean => findThreat(mark, w, { id, who }, camera, WIDTH, HEIGHT);
  const onScreen = (x: number, z: number): { x: number; y: number } => {
    const p = new Vector3(x, 0, z).project(camera);
    return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
  };
  const at = (x: number, z: number): void => {
    const { x: px, y: py } = onScreen(x, z);
    expect(mark.x).toBeCloseTo(px, 0);
    expect(mark.y).toBeCloseTo(py, 0);
    expect(mark.r).toBeGreaterThan(4);
  };

  it('is the ship that has just come', () => {
    const w = emptyRun();
    w.spawnEnemy('hornet', 9, -20);
    const e = w.spawnEnemy('hornet', -6, -30)!;
    expect(look(w, 'hornet', e.id)).toBe(true);
    at(-6, -30);
  });

  it('or the closest of the rocks, shots or beams of that kind', () => {
    const w = emptyRun();
    w.source = 'comet';
    w.spawnRock(2, 12, -40, 0, 0);
    w.spawnRock(2, -8, -20, 0, 0);
    w.source = 'rock';
    w.spawnRock(2, 1, -8, 0, 0);
    expect(look(w, 'comet')).toBe(true);
    at(-8, -20);
    w.spawnBeam({ x: 10, z: -90, heading: Math.PI, width: 2, warm: 1, live: 1, by: 'barrage' });
    expect(look(w, 'barrage')).toBe(true);
    // The part of the beam that is next to the ship.
    at(10, w.player.z);
  });

  it('or nobody', () => {
    const w = emptyRun();
    expect(look(w, 'stream')).toBe(false);
    expect(look(w, 'mite', 12345)).toBe(false);
  });
});

describe('where the card goes', () => {
  const big = { width: 300, height: 90 };
  const place = (x: number, y: number, r: number, room: Box, ...taken: Box[]): Box => {
    const card = room.bottom - room.top < 250 ? { width: 240, height: 70 } : big;
    const spot = { left: 0, top: 0 };
    placeNote(spot, { x, y, r }, card, 16, room, taken);
    return part(spot.left, spot.top, card.width, card.height);
  };
  it.each([
    [1280, 720],
    [844, 390],
    [600, 900],
    [420, 860],
  ])('in a window of %i x %i it stays inside and never covers who it is about', (width, height) => {
    const room = { left: 16, top: 60, right: width - 16, bottom: height - 40 };
    for (let x = 0; x <= width; x += width / 8)
      for (let y = 60; y <= height * 0.7; y += height / 12) {
        const box = place(x, y, 28, room);
        const where = `${x}, ${y}`;
        expect(box.left, where).toBeGreaterThanOrEqual(room.left);
        expect(box.right, where).toBeLessThanOrEqual(room.right);
        expect(box.top, where).toBeGreaterThanOrEqual(room.top);
        expect(box.bottom, where).toBeLessThanOrEqual(room.bottom);
        const inside = x + 28 > box.left && x - 28 < box.right && y + 28 > box.top && y - 28 < box.bottom;
        expect(inside, where).toBe(false);
      }
  });

  it.each([
    [1280, 720],
    [1280, 585],
    [600, 900],
  ])('in a window of %i x %i it covers neither the enemy nor the ship, wherever they are', (width, height) => {
    const room = { left: 16, top: 60, right: width - 16, bottom: height - 100 };
    for (let x = 40; x < width; x += width / 7)
      for (let y = 60; y <= height * 0.6; y += height / 9)
        for (let sx = 60; sx < width; sx += width / 9)
          for (let sy = height * 0.4; sy < height - 40; sy += height / 9) {
            const ship = { left: sx - 45, right: sx + 45, top: sy - 60, bottom: sy + 30 };
            const box = place(x, y, 28, room, ship);
            const where = `enemy ${x}, ${y}, ship ${sx}, ${sy}`;
            expect(covers(box, ship), where).toBe(false);
            expect(covers(box, part(x - 28, y - 28, 56, 56)), where).toBe(false);
            expect(box.top, where).toBeGreaterThanOrEqual(room.top);
            expect(box.bottom, where).toBeLessThanOrEqual(room.bottom);
          }
  });

  it('on a low phone it leaves the ship and a message on the radio free as well', () => {
    const room = { left: 16, top: 50, right: 796, bottom: 260 };
    const radio = { left: 16, top: 130, right: 250, bottom: 200 };
    for (let x = 60; x < 812; x += 60)
      for (let sx = 330; sx < 560; sx += 40) {
        const ship = { left: sx - 25, right: sx + 25, top: 200, bottom: 260 };
        const box = place(x, 80, 20, room, ship, radio);
        const where = `enemy ${x}, ship ${sx}`;
        expect(covers(box, ship), where).toBe(false);
        expect(covers(box, radio), where).toBe(false);
      }
  });
});
