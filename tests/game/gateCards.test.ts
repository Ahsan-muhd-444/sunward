import { PerspectiveCamera } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { FUSIONS, GIFTS, POWERS } from '@/content/powers';
import { hud, HudFeed, NOTHING } from '@/game/hud';
import { DEFAULT_KEYS, bindKey, gateOfKey } from '@/game/settings';
import { findGates, placeCards, type CardSpot } from '@/game/spot';
import { CameraRig } from '@/render/cameraRig';
import { idleInput } from '@/sim/bot';
import { takeCard } from '@/sim/cards';
import { GATE_X, openGates } from '@/sim/gates';
import type { Card } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, steps } from '../helpers';

afterEach(() => hud.set(NOTHING));

const CARDS: Card[] = [
  { kind: 'power', id: 'wings', ranks: 1 },
  { kind: 'fusion', id: 'pulse' },
  { kind: 'gift', id: 'hull' },
];

/** A flight with three gates in front of the ship, and the display that watches it. */
const atTheGates = (cards = CARDS, prepare?: (w: World) => void): { w: World; feed: HudFeed } => {
  const w = emptyRun();
  const feed = new HudFeed();
  feed.begin(w, 'rime');
  prepare?.(w);
  openGates(w);
  w.offer!.cards = cards;
  feed.handle(w.drainEvents(), w);
  feed.update(w, 0.1);
  return { w, feed };
};

/** Takes a card with its key and shows it on the display. */
const take = (w: World, feed: HudFeed, pick: 1 | 2 | 3): void => {
  steps(w, 1.4);
  feed.handle(steps(w, 0.05, { ...idleInput(), pick }), w);
  feed.update(w, 0.05);
};

describe('cards above the gates', () => {
  it('say what every gate does to the plane as it is now', () => {
    atTheGates(CARDS, (w) => takeCard(w, { kind: 'power', id: 'wings', ranks: 1 }));
    expect(hud.get().offer!.cards).toEqual([
      { name: 'Wing guns', text: POWERS.wings.ranks[1], icon: 'wings', look: 'guns', had: 1, rank: 2 },
      { name: FUSIONS.pulse.name, text: FUSIONS.pulse.text, icon: 'pulse', look: 'fusion', had: 0, rank: 0 },
      { name: GIFTS.hull.name, text: GIFTS.hull.text, icon: 'hull', look: 'gift', had: 0, rank: 0 },
    ]);
  });

  it('a melted weapon has its golden name only while it is at full power', () => {
    const w = emptyRun();
    const feed = new HudFeed();
    feed.begin(w, 'rime');
    takeCard(w, { kind: 'power', id: 'rack', ranks: 1 });
    takeCard(w, { kind: 'fusion', id: 'pulse' });
    const news = (level: number): string[] => {
      w.player.level = level;
      feed.handle([{ t: 'pickup', kind: 'power', x: 0, z: 0, value: 1, weapon: 'pulse' }], w);
      feed.update(w, 0.01);
      const { title, text } = hud.get().notes.at(-1)!;
      return [title, text, String(hud.get().golden)];
    };
    expect(news(5)).toEqual(['Power up', 'Level 5', 'false']);
    expect(news(6)).toEqual([FUSIONS.pulse.name, 'Golden form', 'true']);
    w.player.fused = null;
    expect(news(5)).toEqual(['Power up', 'Full power', 'false']);
  });

  it('show which one was taken for a moment, then they are gone', () => {
    const { w, feed } = atTheGates();
    expect(hud.get().offer!.taken).toBeNull();
    take(w, feed, 2);
    expect(hud.get().offer!.taken).toBe(1);
    feed.update(w, 1);
    expect(hud.get().offer).toBeNull();
  });

  it('never stay longer than the gates themselves', () => {
    const { w, feed } = atTheGates();
    w.offer = null;
    feed.update(w, 0.1);
    expect(hud.get().offer).toBeNull();
  });

  it('a new flight starts without the cards of the last one', () => {
    atTheGates();
    const w = emptyRun();
    new HudFeed().begin(w, 'rime');
    expect(hud.get().offer).toBeNull();
  });
});

describe('powers on the display', () => {
  it('lists what the plane has, with its rank', () => {
    const { w, feed } = atTheGates();
    expect(hud.get().powers).toEqual([]);
    take(w, feed, 1);
    expect(hud.get().powers).toEqual([{ id: 'wings', rank: 1 }]);
  });

  it('is the same list as long as nothing changes, so that nothing has to be drawn again', () => {
    const { w, feed } = atTheGates();
    take(w, feed, 1);
    const { powers } = hud.get();
    feed.update(w, 0.1);
    expect(hud.get().powers).toBe(powers);
  });

  it('shows the new weapon after a fusion, and what the Nova key does now', () => {
    const { w, feed } = atTheGates();
    expect(hud.get()).toMatchObject({ fused: false, sun: 'nova' });
    w.player.level = 5;
    take(w, feed, 2);
    takeCard(w, { kind: 'power', id: 'hole', ranks: 1 });
    feed.update(w, 0.1);
    expect(hud.get()).toMatchObject({ fused: true, sun: 'hole', level: 6 });
  });

  it('tells in a note what was taken', () => {
    const { w, feed } = atTheGates();
    take(w, feed, 1);
    expect(hud.get().notes.at(-1)).toMatchObject({ icon: 'wings', title: 'Wing guns', tone: 'gold' });
  });
});

describe('keys for the gates', () => {
  it.each([
    ['Digit1', 1],
    ['Digit3', 3],
    ['Numpad2', 2],
    ['Digit4', 0],
    ['KeyW', 0],
  ])('%s chooses gate %i', (code, gate) => {
    expect(gateOfKey(DEFAULT_KEYS, code)).toBe(gate);
  });

  it('a number that the player uses for something else keeps doing that', () => {
    const keys = bindKey(DEFAULT_KEYS, { action: 'nova', index: 0 }, 'Digit1');
    expect(gateOfKey(keys, 'Digit1')).toBe(0);
    expect(gateOfKey(keys, 'Digit2')).toBe(2);
  });
});

describe('places for the cards', () => {
  const WINDOWS = [
    { name: 'on a computer', width: 1280, height: 720, em: 12 },
    { name: 'on a big screen', width: 2560, height: 1440, em: 24 },
    { name: 'on a wide screen', width: 2560, height: 1080, em: 20.7 },
    { name: 'on a phone', width: 844, height: 390, em: 10.35 },
    { name: 'on a small phone', width: 568, height: 320, em: 10.35 },
    { name: 'on a tablet', width: 1024, height: 768, em: 11.5 },
    { name: 'on an upright tablet', width: 768, height: 1024, em: 12.6 },
  ];
  const cameraFor = (x: number, z: number, width: number, height: number): PerspectiveCamera => {
    const w = emptyRun();
    Object.assign(w.player, { x, px: x, z, pz: z });
    const rig = new CameraRig();
    rig.shakeScale = 0;
    const camera = new PerspectiveCamera(46, width / height, 0.5, 420);
    for (let i = 0; i < 120; i++) rig.update(camera, w, 1, 1 / 60);
    camera.updateMatrixWorld();
    return camera;
  };

  it.each(WINDOWS)('have room, stand side by side and close to their gates $name', ({ width, height, em }) => {
    for (const [x, z] of [
      [0, 2],
      [-18, 5],
      [18, 5],
      [0, -14],
    ] as const) {
      const stop = Math.max(-22, Math.min(-13, z - 9));
      const spots: CardSpot[] = GATE_X.map(() => ({ left: 0, top: 0, gateX: 0, gateY: 0 }));
      findGates(spots, cameraFor(x, z, width, height), stop, width, height);
      const card = { width: Math.min(17 * em, (width - 10 * em) / 3), height: 7 * em };
      // The powers of the plane stand on the right.
      const room = { left: 0.6 * em, right: width - 5.2 * em, top: 0.6 * em };
      placeCards(spots, card, em, room);
      const where = `ship at ${x}, ${z}`;
      spots.forEach((s, i) => {
        expect(s.left, where).toBeGreaterThanOrEqual(room.left);
        expect(s.left + card.width, where).toBeLessThanOrEqual(room.right);
        expect(s.top, where).toBeGreaterThanOrEqual(room.top);
        if (i > 0) expect(s.left - spots[i - 1]!.left, where).toBeGreaterThanOrEqual(card.width);
        // On a small window the row has no room to follow the gates. The line from a card to its gate stays short.
        expect(Math.abs(s.gateX - s.left - card.width / 2), where).toBeLessThan(card.width);
      });
    }
  });
});
