import { describe, expect, it } from 'vitest';
import { RADIO } from '@/content/story';
import { SECTOR_ORDER, SECTORS } from '@/content/sectors';
import { BOSS_PHASES } from '@/game/hud';
import type { DifficultyId, SectorId } from '@/sim/types';
import { makeRun, playWithBot } from '../helpers';
import { problem, roomLeft } from './checks';

/**
 * The autopilot plays a whole sector. Each sector has a file of its own, so that all of them
 * can run at the same time.
 */
export const campaign = (sector: SectorId): void => {
  const def = SECTORS[sector];
  const level = Math.min(5, SECTOR_ORDER.indexOf(sector) + 1);
  const upgrades = {
    hull: level,
    shield: level,
    regen: level,
    damage: level,
    rate: level,
    missiles: level,
    nova: level,
  };

  describe.each([
    { difficulty: 'cadet' as DifficultyId, seed: 11 },
    { difficulty: 'pilot' as DifficultyId, seed: 12 },
    { difficulty: 'eclipse' as DifficultyId, seed: 13 },
  ])(`${def.name}, $difficulty`, ({ difficulty, seed }) => {
    let n = 0;
    let found: string | null = null;
    let points = 0;
    const r = playWithBot(makeRun({ sector, seed, difficulty, upgrades, lives: 60 }), 600, 1, (w) => {
      if (n++ % 12 === 0) found ??= problem(w);
      if (w.score.points < points) found ??= 'the score went down';
      points = w.score.points;
    });
    const all = r.events;
    const times = (t: string): number => all.filter((e) => e.t === t).length;
    const first = (t: string): number => all.findIndex((e) => e.t === t);

    it('can be finished', () => {
      expect(r.world.phase).toBe('complete');
      expect(times('sectorClear')).toBe(1);
      expect(times('gameOver')).toBe(0);
    });

    it('takes as long as a coffee, not as a meal', () => {
      expect(r.seconds).toBeGreaterThan(150);
      expect(r.seconds).toBeLessThan(480);
    });

    it('shows every wave once and in order', () => {
      const waves = all.flatMap((e) => (e.t === 'wave' ? [e.index] : []));
      expect(waves).toEqual(Array.from({ length: def.waves }, (_, i) => i + 1));
    });

    it('ends with the right boss, from the warning to the last explosion', () => {
      const order = ['bossWarning', 'bossStart', 'bossDown', 'bossGone', 'sectorClear'].map(first);
      expect(order.every((i) => i >= 0)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
      for (const e of all) if ('boss' in e) expect(e.boss).toBe(def.boss);
      expect(times('bossStart')).toBe(1);
      expect(times('bossDown')).toBe(1);
      const phases = all.flatMap((e) => (e.t === 'bossPhase' ? [e.phase] : []));
      expect(phases).toEqual(Array.from({ length: BOSS_PHASES[def.boss] - 1 }, (_, i) => i + 2));
    });

    it('has no broken numbers and never runs out of room', () => {
      expect(found).toBeNull();
      expect(roomLeft(r.peak)).toBe(true);
    });

    it('is worth it: points, salvage and pickups', () => {
      expect(r.world.score.points).toBeGreaterThan(8000);
      expect(r.world.stats.salvage).toBeGreaterThan(40);
      expect(times('pickup')).toBeGreaterThan(20);
    });

    it('talks over the radio, with texts that exist and with time to read them', () => {
      const lines = all.flatMap((e) => (e.t === 'radio' ? [e.line] : []));
      expect(lines.length).toBeGreaterThanOrEqual(3);
      for (const line of lines) expect(RADIO[line], line).toBeDefined();
      expect(new Set(lines).size).toBe(lines.length);
      // The display shows one line after the other. Nothing may still be waiting when the boss arrives.
      let free = 0;
      let time = 0;
      for (const e of r.timeline) {
        time = e.time;
        if (e.t === 'bossWarning') break;
        if (e.t === 'radio') free = Math.max(free, time) + 2.6 + RADIO[e.line!]!.text.length * 0.055;
      }
      expect(free).toBeLessThan(time + 3);
    });
  });
};
