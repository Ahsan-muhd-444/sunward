import { afterEach, describe, expect, it } from 'vitest';
import { RADIO } from '@/content/story';
import { Clock } from '@/game/clock';
import { hud, HudFeed, live } from '@/game/hud';
import { Lesson, lesson, type LessonStep } from '@/game/lesson';
import { idleInput } from '@/sim/bot';
import { startBoss } from '@/sim/boss';
import { STEP } from '@/sim/config';
import type { SimEvent } from '@/sim/events';
import type { PlayerInput } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, makeRun, steps } from '../helpers';

describe('Clock', () => {
  const count = (fps: number, seconds: number): number => {
    const c = new Clock();
    let n = 0;
    for (let i = 0; i < fps * seconds; i++) c.advance(1 / fps, () => n++);
    return n;
  };

  it.each([30, 60, 75, 144, 240, 360])('the game runs at the same speed on a %i Hz screen', (fps) => {
    expect(Math.abs(count(fps, 10) * STEP - 10)).toBeLessThan(0.02);
  });

  it('says how far the picture is between two steps', () => {
    const c = new Clock();
    c.advance(STEP * 1.25, () => {});
    expect(c.alpha).toBeCloseTo(0.25);
    c.advance(STEP * 0.5, () => {});
    expect(c.alpha).toBeCloseTo(0.75);
  });

  it('does not race to catch up after a long break', () => {
    const c = new Clock();
    let n = 0;
    c.advance(8, () => n++);
    expect(n).toBeLessThanOrEqual(8);
  });

  it('slows down for big moments and comes back to normal', () => {
    const c = new Clock();
    c.handle([{ t: 'bossGone', boss: 'harrow', x: 0, z: 0 }]);
    c.advance(0.1, () => {});
    expect(c.scale).toBeLessThan(0.3);
    let n = 0;
    for (let i = 0; i < 300; i++) c.advance(0.01, () => n++);
    expect(c.scale).toBe(1);
    expect(n).toBeGreaterThan(200);
  });

  it('a small hit never cuts a big moment short', () => {
    const c = new Clock();
    c.handle([{ t: 'playerDeath', x: 0, z: 0, livesLeft: 1 }]);
    c.advance(0.1, () => {});
    c.handle([{ t: 'hullHit', x: 0, z: 0, amount: 5, left: 0.5 }]);
    c.advance(0.3, () => {});
    expect(c.scale).toBeCloseTo(0.18);
  });

  it('starts gently after a pause', () => {
    const c = new Clock();
    c.resume();
    c.advance(0.01, () => {});
    expect(c.dt).toBeLessThan(0.002);
    for (let i = 0; i < 150; i++) c.advance(0.01, () => {});
    expect(c.dt).toBeCloseTo(0.01);
  });
});

describe('first flight lesson', () => {
  afterEach(() => lesson.set({ step: null, done: false }));

  const fly = (w: World, l: Lesson, seconds: number, input: PlayerInput): void => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      const events = steps(w, 1 / 60, input);
      l.handle(events);
      l.update(w, input, 1 / 60);
    }
  };

  it('explains one thing at a time and waits until it is done', () => {
    const w = emptyRun({ lives: 9 });
    let finished = 0;
    const l = new Lesson(() => finished++);
    const seen: LessonStep[] = [];
    const off = lesson.subscribe(() => {
      const { step, done } = lesson.get();
      if (step && !done && seen.at(-1) !== step) seen.push(step);
    });

    fly(w, l, 2, idleInput());
    expect(lesson.get()).toEqual({ step: 'move', done: false });
    fly(w, l, 1.2, { ...idleInput(), moveX: 1 });
    fly(w, l, 1.5, { ...idleInput(), moveX: -1 });
    expect(lesson.get().step).toBe('fire');
    fly(w, l, 2.5, { ...idleInput(), fire: true });
    // Dash is only explained once there is something to dash through.
    expect(lesson.get().step).toBeNull();
    for (let i = 0; i < 4; i++) w.shootHostile('orb', -18, -30, Math.PI, 0.1);
    fly(w, l, 1, idleInput());
    expect(lesson.get().step).toBe('dash');
    fly(w, l, 0.1, { ...idleInput(), dash: true });
    expect(lesson.get()).toEqual({ step: 'dash', done: true });
    w.player.overdrive = 1;
    fly(w, l, 2, idleInput());
    expect(lesson.get().step).toBe('overdrive');
    fly(w, l, 0.1, { ...idleInput(), overdrive: true });
    for (let i = 0; i < 6; i++) w.spawnEnemy('bulwark', -15 + i * 6, -50, { state: 99, hz: -50 });
    fly(w, l, 2, idleInput());
    expect(lesson.get().step).toBe('nova');
    fly(w, l, 0.1, { ...idleInput(), nova: true });
    fly(w, l, 2, idleInput());
    expect(seen).toEqual(['move', 'fire', 'dash', 'overdrive', 'nova']);
    expect(finished).toBe(1);
    expect(lesson.get().step).toBeNull();
    off();
  });
});

describe('flight display', () => {
  const feed = (w: World, f: HudFeed, seconds: number, each: () => void = () => {}): SimEvent[] => {
    const all: SimEvent[] = [];
    for (let t = 0; t < seconds; t += 1 / 60) {
      each();
      const events = steps(w, 1 / 60, () => {
        w.player.invuln = 1;
        return idleInput();
      });
      f.handle(events, w);
      f.update(w, 1 / 60);
      all.push(...events);
    }
    return all;
  };

  it('greets with the name of the sector and hides the numbers during the fly-in', () => {
    const w = makeRun({ sector: 'tempest' });
    const f = new HudFeed();
    f.begin(w, 'tempest');
    expect(hud.get()).toMatchObject({ shown: false, film: true, banner: { title: 'Tempest' } });
    feed(w, f, 2.5);
    expect(hud.get()).toMatchObject({ shown: true, film: false });
    feed(w, f, 1.5);
    expect(hud.get().banner).toBeNull();
    f.end();
    expect(hud.get().shown).toBe(false);
  });

  it('shows radio lines one after the other, long enough to read', () => {
    const w = emptyRun();
    const f = new HudFeed();
    f.begin(w, 'rime');
    f.handle(
      [
        { t: 'radio', line: 'rime.start' },
        { t: 'radio', line: 'rime.mites' },
      ],
      w,
    );
    const shown: { text: string; time: number }[] = [];
    feed(w, f, 20, () => {
      const text = hud.get().radio?.text;
      if (!text) return;
      if (shown.at(-1)?.text !== text) shown.push({ text, time: 0 });
      shown.at(-1)!.time += 1 / 60;
    });
    expect(shown.map((s) => s.text)).toEqual([RADIO['rime.start']!.text, RADIO['rime.mites']!.text]);
    for (const s of shown) expect(s.time).toBeGreaterThan(s.text.split(' ').length * 0.25);
    expect(hud.get().radio).toBeNull();
    f.end();
  });

  it('holds radio messages back while the name of a boss is shown', () => {
    const w = emptyRun();
    const f = new HudFeed();
    f.begin(w, 'rime');
    f.handle([{ t: 'radio', line: 'rime.start' }], w);
    feed(w, f, 0.5);
    expect(hud.get().radio).not.toBeNull();
    startBoss(w, 'harrow');
    f.handle([{ t: 'radio', line: 'rime.mites' }], w);
    feed(w, f, 1);
    expect(hud.get()).toMatchObject({ bossEntrance: true, radio: null });
    feed(w, f, 4.5);
    expect(hud.get()).toMatchObject({ bossEntrance: false, radio: { text: RADIO['rime.mites']!.text } });
    f.end();
  });

  it('follows a boss from its entrance to its end', () => {
    const w = emptyRun();
    const f = new HudFeed();
    f.begin(w, 'rime');
    startBoss(w, 'harrow');
    feed(w, f, 1);
    expect(hud.get()).toMatchObject({ film: true, bossEntrance: true, boss: { name: 'Harrow', phase: 1, phases: 3 } });
    feed(w, f, 4);
    expect(hud.get()).toMatchObject({ film: false, bossEntrance: false });
    const b = w.boss!;
    for (const p of b.parts) p.hp *= 0.5;
    b.hp = b.maxHp / 2;
    feed(w, f, 3);
    expect(live.bossHp).toBeGreaterThan(0.3);
    expect(live.bossHp).toBeLessThan(0.7);
    f.handle([{ t: 'bossPhase', boss: 'harrow', phase: 2 }], w);
    expect(hud.get().boss?.phase).toBe(2);
    f.handle([{ t: 'bossGone', boss: 'harrow', x: 0, z: 0 }], w);
    expect(hud.get().boss).toBeNull();
    f.end();
  });

  it('counts the score up smoothly and arrives at the right number', () => {
    const w = emptyRun();
    const f = new HudFeed();
    f.begin(w, 'rime');
    w.score.points = 12_340;
    let last = 0;
    for (let i = 0; i < 120; i++) {
      f.update(w, 1 / 60);
      expect(live.score).toBeGreaterThanOrEqual(last);
      last = live.score;
    }
    expect(live.score).toBe(12_340);
    f.end();
  });

  it('says the same thing only once, with the latest number', () => {
    const w = emptyRun();
    const f = new HudFeed();
    f.begin(w, 'rime');
    for (const level of [2, 3, 4]) {
      w.player.level = level;
      f.handle([{ t: 'pickup', kind: 'power', x: 0, z: 0, value: 1, weapon: 'pulse' }], w);
      f.handle([{ t: 'pickup', kind: 'shield', x: 0, z: 0, value: 1, weapon: 'pulse' }], w);
    }
    const { notes } = hud.get();
    expect(notes).toHaveLength(2);
    expect(notes[0]!.text).toBe('Level 4');
    f.end();
  });

  it('never shows more than four notes, and they go away', () => {
    const w = emptyRun();
    const f = new HudFeed();
    f.begin(w, 'rime');
    for (const kind of ['power', 'weapon', 'missile', 'drone', 'nova', 'repair'] as const)
      f.handle([{ t: 'pickup', kind, x: 0, z: 0, value: 1, weapon: 'pulse' }], w);
    expect(hud.get().notes).toHaveLength(4);
    feed(w, f, 3);
    expect(hud.get().notes).toHaveLength(0);
    f.end();
  });
});
