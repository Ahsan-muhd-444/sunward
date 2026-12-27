import { describe, expect, it } from 'vitest';
import { FUSIONS, POWER_ORDER, POWERS } from '@/content/powers';
import { SECTOR_ORDER } from '@/content/sectors';
import { Bot, idleInput } from '@/sim/bot';
import { MAX_POWERS, takeCard } from '@/sim/cards';
import { GATE_X, openGates } from '@/sim/gates';
import type { PowerId, WeaponId } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, Human, makeRun, playWithBot, steps, type RunOptions } from '../helpers';

/** Three gates in front of the ship, and time for them to arrive. */
const atTheGates = (o: RunOptions = {}, prepare?: (w: World) => void): World => {
  const w = emptyRun(o);
  prepare?.(w);
  openGates(w);
  steps(w, 1.6);
  return w;
};
const owned = (w: World): PowerId[] => POWER_ORDER.filter((id) => (w.player.powers[id] ?? 0) > 0);

describe('the gates', () => {
  it('offer three different things', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { offer } = atTheGates({ seed });
      expect(offer!.cards).toHaveLength(3);
      expect(new Set(offer!.cards.map((c) => c.id)).size).toBe(3);
    }
  });

  it('always offer something to hit with and something to live with', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const families = atTheGates({ seed }).offer!.cards.map((c) => (c.kind === 'power' ? POWERS[c.id].family : ''));
      expect(families.some((f) => f === 'guns' || f === 'friends')).toBe(true);
      expect(families.some((f) => f === 'guard' || f === 'sun')).toBe(true);
    }
  });

  it.each([0, 1, 2])('whoever flies through gate %i has its power', (i) => {
    const w = atTheGates({ seed: 3 + i });
    const card = w.offer!.cards[i]!;
    const events = steps(w, 1.6, (now) => ({
      ...idleInput(),
      target: now.offer ? { x: GATE_X[i]!, z: now.offer.z } : null,
    }));
    expect(w.offer).toBeNull();
    expect(owned(w)).toEqual([card.id]);
    expect(events.filter((e) => e.t === 'power')).toHaveLength(1);
    expect(w.taken).toEqual([card]);
  });

  it.each([1, 2, 3] as const)('key %i takes a card at once', (pick) => {
    const w = atTheGates({ seed: 9 });
    const card = w.offer!.cards[pick - 1]!;
    steps(w, 0.05, { ...idleInput(), pick });
    expect(owned(w)).toEqual([card.id]);
  });

  it('do not wait forever: they come down and the nearest one counts', () => {
    const w = atTheGates({ seed: 4 });
    const right = w.offer!.cards[2]!;
    steps(w, 13, { ...idleInput(), moveX: 1 });
    expect(w.offer).toBeNull();
    expect(owned(w)).toEqual([right.id]);
  });

  it('nothing on the field disturbs the choice', () => {
    const w = emptyRun();
    for (let i = 0; i < 30; i++) w.shootHostile('orb', i - 15, -8, Math.PI, 9);
    w.spawnRock(2, 0, -10, 0, 12);
    w.spawnEnemy('mine', 2, 0);
    openGates(w);
    steps(w, 6);
    expect(w.hostile.count + w.rocks.count + w.enemies.count).toBe(0);
    expect(w.stats.deaths + w.stats.hullDamage + w.stats.shieldDamage).toBe(0);
  });

  it('nothing that lasts only a while runs out in front of them', () => {
    const w = atTheGates({}, ({ player: p }) => {
      p.overdriveT = 4;
      p.starT = 5;
      p.drones = 1;
      p.droneT = 9;
    });
    const { overdriveT, starT, droneT } = w.player;
    // A little is gone until the gates are there, no more after that.
    steps(w, 3);
    expect(w.player.overdriveT).toBe(overdriveT);
    expect(w.player.starT).toBe(starT);
    expect(w.player.droneT).toBe(droneT);
    steps(w, 0.05, { ...idleInput(), pick: 1 });
    steps(w, 0.5);
    expect(w.player.overdriveT).toBeLessThan(overdriveT - 0.4);
  });

  it('only show what is already open', () => {
    const open = { powers: ['wings', 'cells', 'moons', 'nanites'] as PowerId[], weapons: ['pulse'] as WeaponId[] };
    for (let seed = 1; seed <= 20; seed++)
      for (const c of atTheGates({ seed, open }).offer!.cards) expect(open.powers).toContain(c.id);
  });

  it('never offer what is already complete', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const w = atTheGates({ seed }, (x) => {
        for (const id of ['wings', 'burn', 'cells'] as const) takeCard(x, { kind: 'power', id, ranks: 3 });
      });
      for (const c of w.offer!.cards) expect(['wings', 'burn', 'cells']).not.toContain(c.id);
    }
  });

  it('a full plane only gets better at what it can do, and in the end it gets presents', () => {
    const w = emptyRun({ seed: 2 });
    for (let i = 0; i < 40; i++) {
      openGates(w);
      expect(w.offer!.cards).toHaveLength(3);
      steps(w, 1.6);
      steps(w, 0.05, { ...idleInput(), pick: 1 });
      expect(owned(w).length).toBeLessThanOrEqual(MAX_POWERS);
    }
    expect(owned(w)).toHaveLength(MAX_POWERS);
    openGates(w);
    expect(w.offer!.cards.every((c) => c.kind === 'gift')).toBe(true);
    const { lives } = w.player;
    takeCard(w, { kind: 'gift', id: 'life' });
    expect(w.player.lives).toBe(lives + 1);
  });

  it('a full weapon and its partner melt together', () => {
    const w = atTheGates({ weapon: 'scatter' }, (x) => {
      x.player.level = 5;
      takeCard(x, { kind: 'power', id: FUSIONS.scatter.partner, ranks: 1 });
    });
    const i = w.offer!.cards.findIndex((c) => c.kind === 'fusion');
    expect(w.offer!.cards[i]).toEqual({ kind: 'fusion', id: 'scatter' });
    steps(w, 0.05, { ...idleInput(), pick: (i + 1) as 1 | 2 | 3 });
    expect(w.player.fused).toBe('scatter');
    expect(w.player.level).toBe(6);
    // Once is enough.
    openGates(w);
    expect(w.offer!.cards.some((c) => c.kind === 'fusion')).toBe(false);
  });

  it('the same flight always brings the same cards', () => {
    const cards = (): unknown => atTheGates({ seed: 77 }).offer!.cards;
    expect(cards()).toEqual(cards());
  });
});

describe('the way through a sector', () => {
  it.each(SECTOR_ORDER)('%s has three gates, and both autopilots fly through them', (sector) => {
    for (const pilot of [new Bot(1), new Human()]) {
      const w = makeRun({ sector, seed: 5, lives: 60 });
      let gates = 0;
      let open = false;
      playWithBot(w, 420, pilot, (x) => {
        if (x.offer && !open) gates++;
        open = x.offer !== null;
        // Nothing dangerous in this test, and no waiting for the boss.
        x.player.invuln = 1;
        if (x.boss) x.setPhase('over');
      });
      expect(gates).toBe(3);
      expect(w.taken).toHaveLength(3);
    }
  });

  it('cards from earlier levels are there from the start', () => {
    const w = makeRun({
      cards: [
        { kind: 'power', id: 'moons', ranks: 1 },
        { kind: 'power', id: 'moons', ranks: 1 },
        { kind: 'power', id: 'hole', ranks: 1 },
        { kind: 'fusion', id: 'pulse' },
      ],
    });
    expect(w.player.powers).toEqual({ moons: 2, hole: 1 });
    expect(w.player.sun).toBe('hole');
    expect(w.player.fused).toBe('pulse');
    // The weapon itself still has to be charged in flight.
    expect(w.player.level).toBe(1);
    expect(w.taken).toEqual([]);
  });

  it('endless mode opens the gates after every second wave', () => {
    const w = makeRun({ mode: 'endless', seed: 3, lives: 60 });
    const waves: number[] = [];
    let open = false;
    playWithBot(w, 300, 1, (x) => {
      if (x.offer && !open) waves.push(x.waveIndex);
      open = x.offer !== null;
      x.player.invuln = 1;
      x.player.stats.damage = 6;
      if (x.waveIndex >= 7) x.setPhase('over');
    });
    expect(waves).toEqual([2, 4, 6]);
  });
});
