import { describe, expect, it } from 'vitest';
import { LESSON_ORDER } from '@/content/lessons';
import type { Script } from '@/core/script';
import { idleInput } from '@/sim/bot';
import { Director } from '@/sim/director';
import type { SimEvent } from '@/sim/events';
import type { World } from '@/sim/world';
import { emptyRun, steps, type RunOptions } from '../helpers';

const play = (script: (d: Director) => Script, o: RunOptions = {}): World => {
  const w = emptyRun({ lessons: LESSON_ORDER, ...o });
  w.script.start(script(new Director(w)), 'main');
  return w;
};
const names = (events: SimEvent[]): string[] => events.map((e) => e.t);

describe('a lesson', () => {
  const lesson = function* (d: Director): Script {
    d.w.shootHostile('orb', 0, -20, Math.PI, 10);
    yield* d.teach('dash', (w) => w.player.dashT > 0);
    d.radio('rime.start');
  };

  it('holds the enemy still until the player has done it, however long that takes', () => {
    const w = play(lesson);
    steps(w, 1);
    const { z } = w.hostile.items[0]!;
    steps(w, 6);
    expect(w.lesson?.id).toBe('dash');
    expect(w.hostile.items[0]!.z - z).toBeLessThan(0.3);
    // The ship itself is free.
    const { x } = w.player;
    steps(w, 0.4, { ...idleInput(), moveX: 1 });
    expect(w.player.x).toBeGreaterThan(x + 5);
  });

  it('is over as soon as it is done, and then time goes on', () => {
    const w = play(lesson);
    steps(w, 2);
    const events = steps(w, 1.6, { ...idleInput(), dash: true });
    expect(names(events)).toContain('lessonDone');
    expect(names(events)).toContain('radio');
    expect(w.lesson).toBeNull();
    expect(w.hostileScale).toBeGreaterThan(0.9);
  });

  it('nothing can hurt the ship while it learns, and for a moment after it', () => {
    const w = play(lesson);
    steps(w, 1);
    w.shootHostile('heavy', 0, w.player.z - 0.4, Math.PI, 30, 60);
    const events = steps(w, 1);
    expect(names(events)).not.toContain('shieldHit');
  });

  it('does not wait for ever', () => {
    const w = play(lesson);
    expect(names(steps(w, 30))).toContain('radio');
    expect(w.lesson).toBeNull();
  });

  it('is left out for somebody who knows it already', () => {
    const w = play(lesson, { lessons: [] });
    const events = names(steps(w, 0.2));
    expect(events).not.toContain('lesson');
    expect(events).toContain('radio');
  });

  it('can be skipped, and all others with it', () => {
    const w = play(function* (d) {
      yield* d.teach('dash', () => false);
      yield* d.teach('nova', () => false);
      d.radio('rime.start');
    });
    steps(w, 1);
    w.skipLessons();
    const events = names(steps(w, 1));
    expect(events).toContain('radio');
    expect(events).not.toContain('lesson');
    expect(w.lesson).toBeNull();
  });
});

describe('somebody new', () => {
  const show = function* (d: Director): Script {
    yield* d.meet('dart');
    d.radio('rime.start');
  };

  it('is introduced once, while time runs slowly', () => {
    const w = play(show, { known: [] });
    w.shootHostile('orb', 9, -20, Math.PI, 10);
    const events = names(steps(w, 1));
    expect(events).toContain('meet');
    expect(w.meeting?.id).toBe('dart');
    expect(w.hostileScale).toBeLessThan(0.2);
    steps(w, 3);
    expect(w.meeting).toBeNull();
    expect(w.hostileScale).toBeGreaterThan(0.9);
  });

  it('and not again for a pilot who has met them before', () => {
    const w = play(show, { known: ['dart'] });
    const events = names(steps(w, 0.5));
    expect(events).not.toContain('meet');
    expect(events).toContain('radio');
  });

  it('even without lessons, because every level brings something new', () => {
    const w = play(show, { lessons: [], known: [] });
    expect(names(steps(w, 0.5))).toContain('meet');
  });

  it('is noticed as soon as everybody can see it, whoever sent it', () => {
    const w = emptyRun({ known: ['mite'] });
    w.spawnEnemy('mite', 4, -20);
    const hornet = w.spawnEnemy('hornet', 0, -70, { hx: 0, hz: -30 })!;
    let at = 0;
    for (let i = 0; i < 60 && !w.meeting; i++) {
      steps(w, 0.1);
      at = hornet.z;
    }
    expect(w.meeting).toMatchObject({ id: 'hornet', who: hornet.id });
    expect(at).toBeGreaterThan(-50);
  });

  it('two of them come one after the other', () => {
    const w = emptyRun({ known: [] });
    w.spawnEnemy('mite', 4, -20);
    w.spawnEnemy('hornet', -4, -20, { hx: -4, hz: -20 });
    const seen: string[] = [];
    for (let i = 0; i < 90; i++) {
      steps(w, 0.1);
      const id = w.meeting?.id;
      if (id && !seen.includes(id)) seen.push(id);
    }
    expect(seen.sort()).toEqual(['hornet', 'mite']);
  });

  it('nobody is hurt while they read the card', () => {
    const w = play(show, { known: [] });
    steps(w, 0.3);
    w.shootHostile('heavy', 0, w.player.z - 1, Math.PI, 30, 60);
    steps(w, 2);
    expect(w.stats.shieldDamage).toBe(0);
  });
});
