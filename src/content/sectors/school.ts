import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import type { World } from '@/sim/world';

/**
 * Flight school: everything a new pilot has to know, one thing after the other, in the middle of the first level.
 * Each lesson brings its own practice target, and the enemy side stands still until the player has tried it out.
 * Whoever knows all this already never sees any of it.
 */

/** Seconds in which a lesson without a task can be read. */
const READING = 5;
/** Seconds until the name of a checkpoint is gone from the display. */
const BANNER = 2.8;

const later = (w: World, seconds: number): (() => boolean) => {
  const end = w.time + seconds;
  return () => w.time > end;
};

/** Three lights to fly to: left, right and ahead. */
export function* move(d: Director): Script {
  const { w } = d;
  if (!w.lessons.has('move')) return;
  const before = w.stats.salvage;
  for (const [x, z] of [
    [-12, 0],
    [12, 0],
    [0, -14],
  ] as const) {
    const light = w.spawnPickup('salvage', x, z, 4);
    if (light) Object.assign(light, { stays: true, vx: 0, vz: 0, life: 40 });
  }
  yield* d.teach('move', () => w.stats.salvage >= before + 12);
  w.pickups.forEach((p) => (p.stays = false));
}

/** Three rocks that wait to be shot. */
export function* shoot(d: Director): Script {
  const { w } = d;
  if (!w.lessons.has('fire')) return;
  w.known.add('rock');
  const rocks = [-9, 0, 9].map((x) => w.spawnRock(1, x, -18, 0, 0.001));
  const left = (): number => rocks.filter((r) => r && r.hp > 0 && Math.abs(r.vz) < 0.01).length;
  yield* d.teach('fire', () => left() === 0);
  // Whatever is left of them comes along with the first wave.
  for (const r of rocks) if (r && r.hp > 0 && Math.abs(r.vz) < 0.01) r.vz = 9;
}

/** What shines is good. */
export function* collect(d: Director): Script {
  const { w } = d;
  if (!w.lessons.has('pickup')) return;
  const before = w.stats.pickups;
  w.spawnPickup('power', 0, -30);
  yield 1;
  yield* d.teach('pickup', () => w.stats.pickups > before, { still: false, limit: 9 });
}

/** A wall without a gap stands right in front of the ship, and only a dash gets through. The next one does not wait. */
export function* dash(d: Director): Script {
  const { w } = d;
  if (!w.lessons.has('dash')) return;
  w.known.add('veil');
  const wall = (): { z: number; links: number } => {
    let z = -99;
    let links = 0;
    w.hostile.forEach((s) => {
      if (s.by !== 'veil') return;
      links++;
      z = Math.max(z, s.z);
    });
    return { z, links };
  };
  yield* d.veil(1, { z: -40, gap: 0.2 });
  yield () => wall().z > w.player.z - 9;
  const { links } = wall();
  yield* d.teach('dash', () => {
    const { player: p } = w;
    const now = wall();
    if (p.dashSafe > 0) return now.links < links - 1;
    // Without a dash there is no way through. The ship cannot be hurt right now, so the wall holds it back.
    if (p.z < now.z + 1.6 && now.links > 0) {
      p.z = now.z + 1.6;
      p.vz = Math.max(0, p.vz);
    }
    return false;
  });
  yield 1.2;
  if (!w.lessons.has('dash')) return;
  yield* d.veil(1, { gap: 1.4, speed: 13 });
  const fresh = wall().links;
  yield* d.teach('dash', () => wall().links < fresh - 1 || wall().links === 0, { still: false, limit: 7 });
}

/** The shield comes back by itself. That is worth knowing right after the first hit. */
export function* shield(d: Director): Script {
  const { w } = d;
  if (!w.lessons.has('shield')) return;
  yield () => w.stats.shieldDamage + w.stats.hullDamage > 0;
  yield 0.5;
  yield* d.teach('shield', later(w, READING), { still: false });
}

/** So many that nobody could shoot them all, and one key against all of them. */
export function* nova(d: Director): Script {
  const { w } = d;
  if (!w.lessons.has('nova')) return;
  yield* d.pincer('mite', 'swoop', 8, { gap: 0.14 });
  yield 0.9;
  const before = w.stats.novas;
  yield* d.teach('nova', () => w.stats.novas > before);
  // This one was only for practice.
  if (w.stats.novas > before) w.player.nova = Math.min(w.player.stats.novaMax, w.player.nova + 1);
  yield d.cleared(4);
}

/** A full gauge, right before a long stream of Mites. */
export function* overdrive(d: Director): Script {
  const { w } = d;
  if (!w.lessons.has('overdrive')) return;
  yield BANNER;
  w.player.overdrive = 1;
  const before = w.stats.overdrives;
  yield* d.teach('overdrive', () => w.stats.overdrives > before);
}

/** Up as long as the first three gates are. */
export function* gates(d: Director): Script {
  const { w } = d;
  if (!w.lessons.has('gates')) return;
  yield () => w.offer !== null;
  yield* d.teach('gates', () => w.offer === null, { still: false, limit: 90 });
}
