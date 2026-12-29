import { describe, expect, it } from 'vitest';
import { SECTOR_ORDER, SECTORS } from '@/content/sectors';
import { THREATS } from '@/content/threats';
import { ENEMIES } from '@/content/enemies';
import type { EnemyId, SectorId, ThreatId } from '@/sim/types';
import { makeRun, PILOTS, steps } from '../helpers';

/** Flies a level without ever being hit and writes down what is introduced, and what is around at that moment. */
const introduced = (sector: SectorId, known: readonly ThreatId[]): { id: ThreatId; crowd: number }[] => {
  const w = makeRun({ sector, known, lives: 99 });
  const list: { id: ThreatId; crowd: number }[] = [];
  const pilot = PILOTS.good();
  for (let i = 0; i < 9000 && !w.finished; i++) {
    const events = steps(w, 0.1, () => {
      w.player.invuln = 1;
      return pilot.think(w);
    });
    for (const e of events) {
      if (e.t !== 'meet') continue;
      let crowd = 0;
      w.enemies.forEach((x) => {
        const same = e.id === 'elite' ? x.elite : x.kind === e.id;
        crowd += Number(!same && x.kind !== 'mine' && x.z > -50);
      });
      list.push({ id: e.id, crowd });
    }
    if (w.boss) break;
  }
  return list;
};

describe('every level brings something new', () => {
  const known: ThreatId[] = [];
  it.each(SECTOR_ORDER)('%s: and shows it before it is used', (sector) => {
    const { fresh, boss } = SECTORS[sector];
    const seen = introduced(sector, known);
    known.push(...fresh);
    expect(new Set([...seen.map((s) => s.id), boss])).toEqual(new Set(fresh));
    expect(fresh.length).toBeGreaterThanOrEqual(2);
    // Whoever is new comes alone. A mine is the exception: the Sower that has dropped it is still there.
    for (const { id, crowd } of seen)
      if (id !== 'mine' && (id in ENEMIES || id === 'elite')) expect(crowd, `ships around the first ${id}`).toBe(0);
  });

  it('and in the end everything has been introduced', () => {
    expect(new Set(SECTOR_ORDER.flatMap((id) => SECTORS[id].fresh))).toEqual(new Set(Object.keys(THREATS)));
  });

  it('the first level on the star chart is about ships that really come', () => {
    for (const id of SECTOR_ORDER)
      for (const kind of SECTORS[id].threats) expect(ENEMIES).toHaveProperty(kind as EnemyId);
  });
});
