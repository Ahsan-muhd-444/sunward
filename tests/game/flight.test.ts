import { describe, expect, it } from 'vitest';
import { LESSON_ORDER, LESSONS } from '@/content/lessons';
import { RADIO } from '@/content/story';
import { THREATS } from '@/content/threats';
import { Clock } from '@/game/clock';
import { hud, HudFeed, live } from '@/game/hud';
import { idleInput } from '@/sim/bot';
import { startBoss } from '@/sim/boss';
import { defeat } from '@/sim/bossKit';
import { STEP } from '@/sim/config';
import type { SimEvent } from '@/sim/events';
import type { ThreatId } from '@/sim/types';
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

describe('flight school on the display', () => {
  const fly = (w: World, f: HudFeed, seconds: number): void => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      f.handle(steps(w, 1 / 60, idleInput()), w);
      f.update(w, 1 / 60);
    }
  };
  const school = (): { w: World; f: HudFeed } => {
    const w = makeRun({ sector: 'rime', lessons: LESSON_ORDER, known: [] });
    const f = new HudFeed();
    f.begin(w, 'rime');
    return { w, f };
  };

  it('asks for one thing, helps when it takes long, and praises when it is done', () => {
    const { w, f } = school();
    fly(w, f, 4.5);
    expect(hud.get().lesson).toEqual({ id: 'move', still: true, done: false, late: false });
    fly(w, f, 9);
    expect(hud.get().lesson).toEqual({ id: 'move', still: true, done: false, late: true });
    w.stats.salvage += 100;
    fly(w, f, 0.2);
    expect(hud.get().lesson).toMatchObject({ id: 'move', done: true });
    fly(w, f, 2);
    expect(hud.get().lesson?.id).toBe('fire');
    f.end();
    expect(hud.get().lesson).toBeNull();
  });

  it('is gone at once when the pilot skips it', () => {
    const { w, f } = school();
    fly(w, f, 4.5);
    w.skipLessons();
    fly(w, f, 0.1);
    expect(hud.get().lesson).toBeNull();
    fly(w, f, 6);
    expect(hud.get().lesson).toBeNull();
    f.end();
  });

  it('has a text for every lesson', () => {
    for (const { task, why, touch } of Object.values(LESSONS)) {
      for (const text of [task, touch ?? task]) expect(text.split(' ').length, text).toBeLessThanOrEqual(8);
      expect(why.split(' ').length, why).toBeLessThanOrEqual(11);
    }
  });
});

describe('name cards and checkpoints on the display', () => {
  const quiet = (known: ThreatId[] = []): { w: World; f: HudFeed } => {
    const w = emptyRun({ known });
    const f = new HudFeed();
    f.begin(w, 'rime');
    return { w, f };
  };
  const fly = (w: World, f: HudFeed, seconds: number): void => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      f.handle(steps(w, 1 / 60, idleInput()), w);
      f.update(w, 1 / 60);
    }
  };

  it('somebody new is introduced by name, with the answer to it', () => {
    const { w, f } = quiet();
    const e = w.spawnEnemy('hornet', 4, -30, { hx: 4, hz: -30 })!;
    fly(w, f, 0.5);
    expect(hud.get().meeting).toMatchObject({ id: 'hornet', who: e.id });
    fly(w, f, 4);
    expect(hud.get().meeting).toBeNull();
    f.end();
  });

  it('a boss says how it can be beaten, until it was beaten once', () => {
    for (const known of [[], ['harrow']] as ThreatId[][]) {
      const { w, f } = quiet(known);
      startBoss(w, 'harrow');
      fly(w, f, 0.2);
      expect(hud.get().boss?.answer).toBe(known.length === 0 ? THREATS.harrow.answer : '');
      expect(w.known.has('harrow')).toBe(known.length > 0);
      w.player.invuln = 99;
      fly(w, f, 6);
      defeat(w, w.boss!);
      fly(w, f, 5);
      expect(w.known.has('harrow')).toBe(true);
      f.end();
    }
  });

  it('says when a checkpoint is reached', () => {
    const { w, f } = quiet();
    w.save(4);
    fly(w, f, 0.1);
    expect(hud.get().banner?.title).toBe('Checkpoint');
    f.end();
  });

  it('says that a Nova has saved the ship, and how many are left', () => {
    const { w, f } = quiet();
    f.handle([{ t: 'lifeline', x: 0, z: 0, left: 1 }], w);
    expect(hud.get().notes.at(-1)).toMatchObject({ icon: 'nova', title: 'Saved by a Nova' });
    f.end();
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
