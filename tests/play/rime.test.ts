import { describe, expect, it } from 'vitest';
import { LESSON_ORDER } from '@/content/lessons';
import type { World } from '@/sim/world';
import { makeRun, PILOTS, playWithBot, usualPlane } from '../helpers';
import { campaign } from './campaign';

campaign('rime');

describe('the very first flight', () => {
  it('teaches every key, and a beginner wins it on Medium with three ships', () => {
    let won = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const w = makeRun({ ...usualPlane('rime'), seed, lessons: LESSON_ORDER, known: [] });
      const { events } = playWithBot(w, 900, PILOTS.beginner());
      if (w.phase === 'complete') won++;
      const taught = events.flatMap((e) => (e.t === 'lesson' ? [e.id] : []));
      expect(new Set(taught)).toEqual(new Set(LESSON_ORDER));
    }
    expect(won).toBeGreaterThanOrEqual(5);
  });

  it('says one thing at a time: no large prompt comes up while the name of a checkpoint is still there', () => {
    const w: World = makeRun({ ...usualPlane('rime'), seed: 1, lessons: LESSON_ORDER, known: [] });
    const pilot = PILOTS.good();
    let banner = -Infinity;
    const early: string[] = [];
    while (!w.finished && w.time < 400) {
      w.step(pilot.think(w));
      for (const e of w.drainEvents()) {
        if (e.t === 'checkpoint') banner = w.time;
        if (e.t === 'lesson' && w.lesson?.still && w.time - banner < 2.6) early.push(e.id);
      }
    }
    expect(early).toEqual([]);
  });
});
