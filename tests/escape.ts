import { SHIPS } from '@/content/ships';
import { idleInput } from '@/sim/bot';
import { beamBurning } from '@/sim/beams';
import { ARENA } from '@/sim/config';
import type { Beam, PlayerInput } from '@/sim/types';
import type { World } from '@/sim/world';
import { steps } from './helpers';

/**
 * Beams are the only attack that a pilot cannot slip through. So this looks for a way out of every beam: it
 * remembers all the places the slowest ship could have reached by now and crosses out the ones that burn.
 */
const CELL = 0.25;
const CELLS = Math.round((ARENA.halfW * 2) / CELL) + 1;
const ROW = 2;
const EVERY = 5;
const { speed: SPEED, hitR } = SHIPS.bastion.base;
const REACH = hitR + 0.1;
/** Whole cells only, so the pilot in this search is a little slower than the real one. */
const JUMP = Math.floor((SPEED * EVERY) / 120 / CELL);

const at = (i: number): number => -ARENA.halfW + i * CELL;

/** Does this beam burn at the height where the ship usually is? */
const burns = (b: Beam, x: number): boolean => {
  const dx = -Math.sin(b.heading);
  const dz = -Math.cos(b.heading);
  const along = (x - b.x) * dx + (ROW - b.z) * dz;
  if (along < 0 || along > b.len) return false;
  return Math.abs((x - b.x) * dz - (ROW - b.z) * dx) < b.width / 2 + REACH;
};

class Escape {
  private places: boolean[];
  private readonly ids: Set<number>;

  /** `older` beams were there before. The search that began with them takes care of both. */
  constructor(
    x: number,
    beams: Beam[],
    private readonly older: Set<number>,
  ) {
    this.places = Array.from({ length: CELLS }, (_, i) => Math.abs(at(i) - x) <= CELL / 2);
    this.ids = new Set(beams.map((b) => b.id));
  }

  get found(): boolean {
    return this.places.some(Boolean);
  }

  step(w: World): void {
    const next = this.places.map((_, i) => {
      for (let k = -JUMP; k <= JUMP; k++) if (this.places[i + k]) return true;
      return false;
    });
    for (let n = 0; n < w.beams.count; n++) {
      const b = w.beams.items[n]!;
      if (!beamBurning(b) || this.older.has(b.id)) continue;
      for (let i = 0; i < CELLS; i++) if (next[i] && burns(b, at(i))) next[i] = false;
    }
    this.places = next;
  }

  /** The beams this search started with are gone. */
  over(w: World): boolean {
    for (let n = 0; n < w.beams.count; n++) if (this.ids.has(w.beams.items[n]!.id)) return false;
    return true;
  }
}

/** The ship stands still at `x` and cannot be hurt. */
export const safe =
  (x: number) =>
  (w: World): PlayerInput => {
    w.player.invuln = 1;
    w.player.x = x;
    w.player.z = ROW;
    return idleInput();
  };

/** Lets `seconds` go by with the ship at `x`. Returns the first moment without a way out, and how many beams it saw. */
export const findTrap = (w: World, x: number, seconds: number): { trap: string | null; seen: number } => {
  const open: Escape[] = [];
  const known = new Set<number>();
  for (let i = 0; i < seconds * 120; i += EVERY) {
    steps(w, EVERY / 120, safe(x));
    const fresh: Beam[] = [];
    const older = new Set(known);
    for (let n = 0; n < w.beams.count; n++) {
      const b = w.beams.items[n]!;
      if (known.has(b.id)) continue;
      known.add(b.id);
      // The big light from far away is made to be dashed through. A line without fire is only a warning.
      if (b.live > 0 && b.z !== -80) fresh.push(b);
    }
    if (fresh.length > 0) open.push(new Escape(x, fresh, older));
    for (let k = open.length - 1; k >= 0; k--) {
      const e = open[k]!;
      e.step(w);
      if (!e.found) return { trap: `ship at ${x}, ${w.time.toFixed(1)} s, ${w.beams.count} beams`, seen: known.size };
      if (e.over(w)) open.splice(k, 1);
    }
  }
  return { trap: null, seen: known.size };
};
