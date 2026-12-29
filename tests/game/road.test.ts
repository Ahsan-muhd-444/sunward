import { describe, expect, it } from 'vitest';
import { isSun, MAX_RANK, OPENS, POWER_ORDER } from '@/content/powers';
import { SECTOR_ORDER } from '@/content/sectors';
import { SHIP_ORDER } from '@/content/ships';
import { WEAPON_ORDER } from '@/content/weapons';
import { FlightWatcher } from '@/game/achievements';
import { newProfile, readProfile, type Profile } from '@/game/profile';
import { settle } from '@/game/results';
import {
  bringAlong,
  obstacle,
  openFor,
  readRoad,
  replaced,
  stations,
  swapCard,
  USUAL_ROAD,
  wholeRoad,
  type Road,
} from '@/game/road';
import type { Card, PowerId, SectorId } from '@/sim/types';
import type { World } from '@/sim/world';
import { MAX_POWERS } from '@/sim/cards';
import { emptyRun, makeRun } from '../helpers';

const power = (id: PowerId, ranks = 1): Card => ({ kind: 'power', id, ranks });
const record = { cleared: true, rank: 'B', score: 1, time: 200, difficulty: 'medium' } as const;
const cleared = (upTo: SectorId, o: Partial<Profile> = {}): Profile => ({
  ...newProfile(),
  sectors: Object.fromEntries(SECTOR_ORDER.slice(0, SECTOR_ORDER.indexOf(upTo) + 1).map((id) => [id, { ...record }])),
  ...o,
});
const flown = (sector: SectorId, cards: Card[]): World => {
  const w = emptyRun({ sector });
  w.stats.time = 200;
  w.taken.push(...cards);
  return w;
};
const land = (p: Profile, w: World, won = true): ReturnType<typeof settle> =>
  settle(p, w, new FlightWatcher(p, () => {}), won, 1);

describe('the power road', () => {
  it('begins empty, with the powers that are open to everybody', () => {
    const p = newProfile();
    expect(bringAlong(p, 'rime')).toEqual([]);
    expect(openFor(p)).toEqual(OPENS.start);
  });

  it('keeps what was chosen in a level that was won', () => {
    const cards = [power('wings'), power('cells', 2), { kind: 'gift', id: 'hull' } as Card];
    const { profile } = land(newProfile(), flown('rime', cards));
    expect(profile.road.rime).toEqual(cards);
    expect(bringAlong(profile, 'tempest')).toEqual(cards);
    expect(readProfile(JSON.parse(JSON.stringify(profile)))).toEqual(profile);
  });

  it('forgets what was chosen in a level that was lost', () => {
    const p = cleared('rime', { road: { rime: [power('wings')] } });
    expect(land(p, flown('tempest', [power('burn')]), false).profile.road).toEqual(p.road);
  });

  it('forgets nothing when somebody plays Endless', () => {
    const p = cleared('rime', { road: { rime: [power('wings')] } });
    const w = makeRun({ mode: 'endless' });
    w.taken.push(power('burn'));
    expect(land(p, w, false).profile.road).toEqual(p.road);
  });

  it('a level starts with the choices of all levels before it, not with its own or later ones', () => {
    const p = cleared('foundry', {
      road: { rime: [power('wings')], tempest: [power('burn')], foundry: [power('moons')] },
    });
    expect(bringAlong(p, 'rime')).toEqual([]);
    expect(bringAlong(p, 'tempest')).toEqual([power('wings')]);
    expect(bringAlong(p, 'foundry')).toEqual([power('wings'), power('burn')]);
    expect(bringAlong(p, 'cinder')).toEqual([power('wings'), power('burn'), power('moons')]);
  });

  it('winning a level again replaces the choices from the first time', () => {
    const p = cleared('tempest', { road: { rime: [power('wings')], tempest: [power('burn')] } });
    const { profile } = land(p, flown('rime', [power('nanites')]));
    expect(bringAlong(profile, 'foundry')).toEqual([power('nanites'), power('burn')]);
  });

  it('players from before the road do not start with bare hands', () => {
    const p = cleared('tempest');
    expect(bringAlong(p, 'foundry')).toEqual([...USUAL_ROAD.rime, ...USUAL_ROAD.tempest]);
    for (const id of SECTOR_ORDER) expect(USUAL_ROAD[id], id).toHaveLength(3);
  });

  it('the usual road uses only what is open by then, and wastes nothing', () => {
    const got = new Map<string, number>();
    SECTOR_ORDER.forEach((id, i) => {
      const before = i === 0 ? newProfile() : cleared(SECTOR_ORDER[i - 1]!);
      for (const card of USUAL_ROAD[id]) {
        if (card.kind !== 'power') continue;
        expect(openFor(before).powers, `${card.id} in ${id}`).toContain(card.id);
        got.set(card.id, (got.get(card.id) ?? 0) + card.ranks);
      }
    });
    for (const [id, ranks] of got) expect(ranks, id).toBeLessThanOrEqual(MAX_RANK);
    expect(got.size).toBeLessThanOrEqual(MAX_POWERS);
  });

  it('the usual plane is complete when the road ends', () => {
    const { powers } = makeRun({ cards: wholeRoad(cleared('horizon')) }).player;
    expect(Object.keys(powers)).toHaveLength(MAX_POWERS);
    for (const [id, rank] of Object.entries(powers)) expect(rank, id).toBe(MAX_RANK);
  });

  it('every level that is won opens something new, until everything is open', () => {
    let last = openFor(newProfile());
    for (const id of SECTOR_ORDER) {
      const now = openFor(cleared(id));
      expect(now.powers.length + now.weapons.length, id).toBeGreaterThan(last.powers.length + last.weapons.length);
      expect(now.powers).toEqual(expect.arrayContaining([...last.powers]));
      last = now;
    }
    expect([...last.powers].sort()).toEqual([...POWER_ORDER].sort());
    expect([...last.weapons].sort()).toEqual([...WEAPON_ORDER].sort());
  });

  it('the result says what has just been opened, but only the first time', () => {
    const { profile, result } = land(newProfile(), flown('rime', []));
    expect(result.opened).toEqual(OPENS.rime);
    expect(land(profile, flown('rime', [])).result.opened).toBeNull();
    expect(land(newProfile(), flown('rime', []), false).result.opened).toBeNull();
  });
});

describe('the road in the hangar', () => {
  const two = (): Profile =>
    cleared('tempest', {
      road: {
        rime: [power('wings'), power('cells', 2), power('moons')],
        tempest: [power('wings'), power('hole'), power('storm')],
      },
    });

  it('shows every station with the rank that the plane has from there on', () => {
    const all = stations(two());
    expect(all).toHaveLength(SECTOR_ORDER.length * 3);
    expect(all.slice(0, 7).map((s) => [s.sector, s.index, s.card?.id, s.rank])).toEqual([
      ['rime', 0, 'wings', 1],
      ['rime', 1, 'cells', 2],
      ['rime', 2, 'moons', 1],
      ['tempest', 0, 'wings', 2],
      ['tempest', 1, 'hole', 1],
      ['tempest', 2, 'storm', 1],
      ['foundry', 0, undefined, 0],
    ]);
  });

  it('one station can be changed, and the plane has the other power from then on', () => {
    const p = two();
    const road = swapCard(p, 'rime', 2, power('nanites'))!;
    expect(road.rime).toEqual([power('wings'), power('cells', 2), power('nanites')]);
    expect(road.tempest).toEqual(p.road.tempest);
    expect(p.road.rime![2]).toEqual(power('moons'));
    expect(wholeRoad({ ...p, road })).toContainEqual(power('nanites'));
  });

  it('works for players from before the road as well', () => {
    const p = cleared('tempest');
    expect(swapCard(p, 'tempest', 0, power('burn'))!.tempest).toEqual([power('burn'), ...USUAL_ROAD.tempest.slice(1)]);
  });

  it('a lucky gate stays lucky, but nothing gets better than rank 3', () => {
    expect(swapCard(two(), 'rime', 1, power('burn'))!.rime![1]).toEqual(power('burn', 2));
    expect(swapCard(two(), 'rime', 1, power('wings'))!.rime![1]).toEqual(power('wings', 1));
  });

  it.each<[string, Card, ReturnType<typeof obstacle>]>([
    ['a power that is not open yet', power('reflex'), 'locked'],
    ['a fusion without its partner', { kind: 'fusion', id: 'pulse' }, 'partner'],
    ['the power that is already there', power('moons'), 'same'],
  ])('%s has no place there', (_name, card, why) => {
    expect(obstacle(two(), 'rime', 2, card)).toBe(why);
    expect(swapCard(two(), 'rime', 2, card)).toBeNull();
  });

  it('a power that is as good as it gets has no place anywhere else', () => {
    const p = cleared('tempest', {
      road: { rime: [power('wings', 2), power('cells'), power('moons')], tempest: [power('wings'), power('burn')] },
    });
    expect(obstacle(p, 'rime', 1, power('wings'))).toBe('full');
  });

  /** As many different powers as there is room for. The last two stations hold more of the first kind, and a gift. */
  const crowded = (): Profile => {
    const ids = POWER_ORDER.filter((id) => !isSun(id) && id !== 'reflex').slice(0, MAX_POWERS);
    const road: Road = Object.fromEntries(SECTOR_ORDER.map((id) => [id, []]));
    const cards: Card[] = [...ids.map((id) => power(id)), power(ids[0]!, 2), { kind: 'gift', id: 'hull' }];
    cards.forEach((card, n) => road[SECTOR_ORDER[Math.floor(n / 3)]!]!.push(card));
    return cleared('beacon', { road });
  };
  const spot = (n: number): [SectorId, number] => [SECTOR_ORDER[Math.floor(n / 3)]!, n % 3];

  it('on a full plane, a new power takes all places of the old one', () => {
    const p = crowded();
    const old = p.road.rime![0]!;
    for (const n of [0, MAX_POWERS]) {
      expect(replaced(p, ...spot(n), power('reflex'))).toBe(2);
      const now = wholeRoad({ ...p, road: swapCard(p, ...spot(n), power('reflex'))! });
      expect(now).not.toContainEqual(expect.objectContaining({ id: old.id }));
      // The lucky gate is still a lucky one.
      expect(now.filter((c) => c.id === 'reflex')).toEqual([power('reflex'), power('reflex', 2)]);
      expect(now).toHaveLength(MAX_POWERS + 2);
    }
    // A power that stands in one place only leaves it like on every other plane.
    expect(replaced(p, 'rime', 1, power('reflex'))).toBe(1);
  });

  it('no plane can carry more different powers in the hangar than in flight', () => {
    const p = crowded();
    // Nothing leaves the plane here.
    expect(obstacle(p, ...spot(MAX_POWERS + 1), power('reflex'))).toBe('crowded');
    expect(swapCard(p, ...spot(MAX_POWERS + 1), power('reflex'))).toBeNull();
  });

  it('somebody who has finished the whole road can still try every power', () => {
    const p = cleared('horizon');
    const last = SECTOR_ORDER.length * 3 - 1;
    const had = new Set(wholeRoad(p).map((c) => c.id));
    for (const id of POWER_ORDER) {
      if (had.has(id)) continue;
      const { powers } = makeRun({ cards: wholeRoad({ ...p, road: swapCard(p, ...spot(last), power(id))! }) }).player;
      expect(powers[id], id).toBe(MAX_RANK);
      expect(Object.keys(powers), id).toHaveLength(MAX_POWERS);
    }
  });

  it('the Nova key has room for one power, and another one fits only in its place', () => {
    const p = cleared('corona', { road: { ...two().road, foundry: [power('hole')], cinder: [], corona: [] } });
    expect(obstacle(p, 'rime', 2, power('sunray'))).toBe('sun');
    const road = swapCard(p, 'tempest', 1, power('sunray'))!;
    expect([road.tempest![1], road.foundry![0]]).toEqual([power('sunray'), power('sunray')]);
  });

  it('a fusion fits as soon as its partner is on the road, but only one of them', () => {
    const p = two();
    const thunder: Card = { kind: 'fusion', id: 'arc' };
    const road = swapCard(p, 'rime', 2, thunder)!;
    expect(road.rime![2]).toEqual(thunder);
    const next = { ...p, road: { ...road, tempest: [power('rack'), power('hole'), power('storm')] } };
    expect(obstacle(next, 'rime', 0, { kind: 'fusion', id: 'pulse' })).toBe('fused');
  });

  it('a level that has not been won has nothing to change', () => {
    expect(obstacle(two(), 'foundry', 0, power('burn'))).toBe('ahead');
    expect(swapCard(two(), 'foundry', 0, power('burn'))).toBeNull();
  });
});

describe('reading a saved road', () => {
  it.each<[string, unknown]>([
    ['nothing', undefined],
    ['a text', 'fast'],
    ['a list', [power('wings')]],
    ['cards that are none', { rime: 'all', tempest: [1, null, {}, { kind: 'power' }, { kind: 'magic', id: 'wings' }] }],
    ['powers that do not exist', { rime: [power('laser' as PowerId)] }],
    ['levels that do not exist', { mars: [power('wings')] }],
  ])('drops %s', (_name, raw) => {
    expect(Object.values(readRoad(raw)).flat()).toEqual([]);
  });

  it('nobody gets more out of a changed file than out of the game', () => {
    const greedy = { rime: Array.from({ length: 20 }, () => ({ kind: 'power', id: 'wings', ranks: 99 })) };
    expect(readRoad(greedy).rime).toEqual([power('wings', 2), power('wings', 2), power('wings', 2)]);
  });

  it('a weapon that is not open yet falls back to the one of the ship', () => {
    const p = { ...newProfile(), weapons: { kestrel: 'rail', mistral: 'disc', bastion: 'arc' } };
    expect(readProfile(p).weapons).toEqual(newProfile().weapons);
    const later = readProfile({ ...cleared('cinder'), weapons: p.weapons });
    expect(later.weapons).toEqual(p.weapons);
    expect(SHIP_ORDER).toHaveLength(3);
  });
});

describe('a flight with powers from earlier levels', () => {
  it('starts with them', () => {
    const w = makeRun({ sector: 'foundry', cards: [power('wings'), power('cells'), power('wings')] });
    expect(w.player.powers).toEqual({ wings: 2, cells: 1 });
    expect(w.player.shield).toBe(w.player.stats.shield);
    // They are not choices of this flight.
    expect(w.taken).toEqual([]);
  });

  it('a card that has nothing left to give makes the hull stronger instead', () => {
    const bare = makeRun().player.stats.hull;
    const w = makeRun({ cards: [power('wings', 2), power('wings', 2), power('wings')] });
    expect(w.player.powers.wings).toBe(3);
    expect(w.player.stats.hull).toBeCloseTo(bare * 1.15);
    expect(w.player.hull).toBe(w.player.stats.hull);
  });

  it('one power more than there is room for makes the hull stronger as well', () => {
    const all = POWER_ORDER.slice(0, MAX_POWERS).map((id) => power(id));
    const w = makeRun({ cards: [...all, power('reflex')] });
    expect(Object.keys(w.player.powers)).toHaveLength(MAX_POWERS);
    expect(w.player.gifts.hull).toBe(1);
  });
});
