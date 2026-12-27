import { easeOutCubic, lerp } from '@/core/math';
import { dealCards, takeCard } from './cards';
import type { PlayerInput } from './types';
import type { World } from './world';

/** Three gates side by side. Whoever flies through one has its power. */
export const GATE_X = [-10.5, 0, 10.5] as const;
export const GATE_R = 4.2;
/** They lean back a little, so that the camera sees the whole ring. */
export const GATE_LEAN = 0.62;
export const GATE_ARRIVE = 1.1;
/** They wait this long, then they come down to the ship. */
export const GATE_WAIT = 8;

const FAR = -70;
const NEAREST_STOP = -13;
const SINK = 9;

export const openGates = (w: World): void => {
  // Whatever is left of the last wave goes up in the light, without points or loot.
  w.clearHostileShots();
  for (const pool of [w.rocks, w.enemies]) {
    pool.forEach((item) => w.emit({ t: 'splash', x: item.x, z: item.z, r: item.r }));
    pool.clear();
  }
  w.offer = {
    cards: dealCards(w),
    z: FAR,
    pz: FAR,
    age: 0,
    // Always a good way in front of the ship, so nobody is standing in a gate by accident.
    stop: Math.max(-22, Math.min(NEAREST_STOP, w.player.z - 9)),
  };
  w.emit({ t: 'gates' });
};

/** The gate the ship is in, or the nearest one when they have come all the way down. */
const reached = (w: World, z: number): number => {
  const p = w.player;
  const off = GATE_X.map((x) => Math.abs(p.x - x));
  const near = off.indexOf(Math.min(...off));
  if (z > p.z + 1.2) return near;
  return Math.abs(p.z - z) < 1.1 && off[near]! < GATE_R - 0.8 ? near : -1;
};

export const updateGates = (w: World, input: PlayerInput, dt: number): void => {
  const o = w.offer;
  if (!o) return;
  const p = w.player;
  o.pz = o.z;
  o.age += dt;
  if (o.age <= GATE_ARRIVE) o.z = lerp(FAR, o.stop, easeOutCubic(o.age / GATE_ARRIVE));
  else if (o.age > GATE_WAIT) o.z += SINK * dt;
  p.invuln = Math.max(p.invuln, 0.3);
  if (o.age < GATE_ARRIVE * 0.8) return;

  const choice = input.pick > 0 ? input.pick - 1 : reached(w, o.z);
  const card = o.cards[choice];
  if (!card) return;
  w.offer = null;
  w.taken.push(card);
  takeCard(w, card);
  // The next wave may already be on its way.
  p.invuln = Math.max(p.invuln, 1.4);
  w.emit({ t: 'power', card, x: GATE_X[choice]!, z: o.z });
};
