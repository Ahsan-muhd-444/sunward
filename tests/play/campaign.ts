import { describe, expect, it } from 'vitest';
import { RADIO } from '@/content/story';
import { SECTORS } from '@/content/sectors';
import { BOSS_PHASES } from '@/game/hud';
import type { DifficultyId, SectorId } from '@/sim/types';
import { makeRun, PILOTS, playWithBot, rulesOf, usualPlane, type PilotId, type Rule } from '../helpers';
import { problem, roomLeft } from './checks';

/** The level that brings a new rule. Only the last one also uses the rules of the others. */
const NEW_RULE: Partial<Record<SectorId, Rule>> = {
  wake: 'threads',
  beacon: 'beat',
  nest: 'brood',
  glass: 'glass',
  horizon: 'tide',
};

/**
 * How many ships an average player loses on the way through each sector on Medium, boss included, with the plane of
 * that time. The first number is the least, the second one the most. This is the staircase of the whole game: the
 * first levels let everybody through, and the last one costs more than the three ships one starts with.
 */
export const TOLL: Record<SectorId, readonly [least: number, most: number]> = {
  rime: [0, 1],
  tempest: [0.1, 1.7],
  foundry: [0.2, 1.8],
  cinder: [0.7, 2.6],
  corona: [0.8, 2.8],
  wake: [1, 3.2],
  beacon: [1.1, 3.4],
  nest: [1.3, 3.8],
  glass: [2, 4.8],
  horizon: [3.2, 7],
};
const FLIGHTS = 6;

const shipsLost = (sector: SectorId, pilot: PilotId, difficulty: DifficultyId = 'medium'): number[] =>
  Array.from({ length: FLIGHTS }, (_, i) => {
    const w = makeRun({ ...usualPlane(sector), seed: i + 1, lives: 99, difficulty });
    playWithBot(w, 700, PILOTS[pilot]());
    expect(w.phase, `flight ${i + 1} has no end`).toBe('complete');
    return w.stats.deaths;
  });
const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / list.length;

/**
 * The autopilot plays a whole sector. Each sector has a file of its own, so that all of them
 * can run at the same time.
 */
export const campaign = (sector: SectorId): void => {
  const def = SECTORS[sector];

  describe(`${def.name}, how hard it is`, () => {
    const [least, most] = TOLL[sector];

    it(`costs an average player between ${least} and ${most} ships`, () => {
      const lost = mean(shipsLost(sector, 'average'));
      expect(lost).toBeGreaterThanOrEqual(least);
      expect(lost).toBeLessThanOrEqual(most);
    });

    it('can be learned: who has practised loses only a few', () => {
      expect(mean(shipsLost(sector, 'expert'))).toBeLessThan(0.5 + least * 0.4);
    });

    // Three ships to spare. This beginner reacts late and never touches the dash, a Nova or the Overdrive.
    it('lets a beginner through on Easy, every single time', () => {
      for (const lost of shipsLost(sector, 'beginner', 'easy')) expect(lost).toBeLessThanOrEqual(3);
    });
  });

  describe.each([
    { difficulty: 'easy' as DifficultyId, seed: 11 },
    { difficulty: 'medium' as DifficultyId, seed: 12 },
    { difficulty: 'hard' as DifficultyId, seed: 13 },
  ])(`${def.name}, $difficulty`, ({ difficulty, seed }) => {
    let n = 0;
    let found: string | null = null;
    let points = 0;
    /** The waves in which each rule was in force. */
    const rules = new Map<Rule, Set<number>>();
    const r = playWithBot(makeRun({ ...usualPlane(sector), seed, difficulty, lives: 60 }), 600, 1, (w) => {
      if (n++ % 12 === 0) found ??= problem(w);
      if (w.score.points < points) found ??= 'the score went down';
      points = w.score.points;
      if (w.boss) return;
      for (const rule of rulesOf(w)) rules.set(rule, (rules.get(rule) ?? new Set()).add(w.waveIndex));
    });
    const all = r.events;
    const times = (t: string): number => all.filter((e) => e.t === t).length;
    const first = (t: string): number => all.findIndex((e) => e.t === t);

    it('can be finished', () => {
      expect(r.world.phase).toBe('complete');
      expect(times('sectorClear')).toBe(1);
      expect(times('gameOver')).toBe(0);
      // Even Hard has to be possible for somebody who never makes a mistake.
      expect(r.world.stats.deaths).toBeLessThan(difficulty === 'hard' ? 6 : 3);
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

    it('has a rule of its own, shows it early and stays with it', () => {
      const mine = NEW_RULE[sector];
      // Before the sun there is only the conveyor belt of the Foundry.
      if (!mine) expect([...rules.keys()].filter((rule) => rule !== 'tide')).toEqual([]);
      else {
        const waves = [...(rules.get(mine) ?? [])];
        expect(Math.min(...waves)).toBeLessThanOrEqual(3);
        expect(waves.length).toBeGreaterThanOrEqual(3);
        if (sector !== 'horizon') expect([...rules.keys()]).toEqual([mine]);
      }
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
