import { FUSIONS, GIFTS, isSun, MAX_RANK, OPENS, POWER_ORDER } from '@/content/powers';
import { SECTOR_ORDER } from '@/content/sectors';
import { WEAPON_ORDER } from '@/content/weapons';
import { MAX_POWERS } from '@/sim/cards';
import type { Card, GiftId, PowerId, SectorId, Unlocked } from '@/sim/types';
import { isRecord, num } from './storage';

/**
 * The power road. Every level has three stations with three gates each. What the player takes there stays
 * with the ship: a level begins with everything that was chosen in the levels before it.
 */
export type Road = Partial<Record<SectorId, Card[]>>;

/** Gates per level. */
export const STATIONS = 3;

const power = (id: PowerId): Card => ({ kind: 'power', id, ranks: 1 });

/** For levels that were won before the road existed. The balance tools fly with it as well. */
export const USUAL_ROAD: Record<SectorId, Card[]> = {
  rime: [power('wings'), power('cells'), power('tempo')],
  tempest: [power('rack'), power('wings'), power('nanites')],
  foundry: [power('tempo'), power('wingmen'), power('cells')],
  cinder: [power('wings'), power('burn'), power('nanites')],
  corona: [power('rack'), power('tempo'), power('moons')],
  wake: [power('wingmen'), power('nanites'), power('overcharge')],
  beacon: [power('rack'), power('moons'), power('cells')],
  nest: [power('wingmen'), power('heavy'), power('burn')],
  glass: [power('moons'), power('overcharge'), power('heavy')],
  horizon: [power('burn'), power('heavy'), power('overcharge')],
};

interface Traveller {
  road: Road;
  sectors: Partial<Record<SectorId, { cleared: boolean }>>;
}

const isCleared = (p: Traveller, id: SectorId): boolean => p.sectors[id]?.cleared === true;

const chosen = (p: Traveller, id: SectorId): readonly Card[] =>
  isCleared(p, id) ? (p.road[id] ?? USUAL_ROAD[id]) : [];

/** What a ship brings along into a level. */
export const bringAlong = (p: Traveller, sector: SectorId): Card[] =>
  SECTOR_ORDER.slice(0, SECTOR_ORDER.indexOf(sector)).flatMap((id) => chosen(p, id));

/** Everything that was chosen so far. */
export const wholeRoad = (p: Traveller): Card[] => SECTOR_ORDER.flatMap((id) => chosen(p, id));

/** Weapons and powers the player has opened so far. */
export const openFor = (p: Pick<Traveller, 'sectors'>): Unlocked => {
  const parts = [OPENS.start, ...SECTOR_ORDER.filter((id) => p.sectors[id]?.cleared === true).map((id) => OPENS[id])];
  return { powers: parts.flatMap((o) => o.powers), weapons: parts.flatMap((o) => o.weapons) };
};

/** One stop on the road: a gate that was taken, or one that is still ahead. */
export interface Station {
  sector: SectorId;
  index: number;
  card: Card | null;
  /** How good the power is from here on. */
  rank: number;
}

export const stations = (p: Traveller): Station[] => {
  const ranks: Partial<Record<PowerId, number>> = {};
  return SECTOR_ORDER.flatMap((sector) =>
    Array.from({ length: STATIONS }, (_, index) => {
      const card = chosen(p, sector)[index] ?? null;
      if (card?.kind !== 'power') return { sector, index, card, rank: 0 };
      const rank = Math.min(MAX_RANK, (ranks[card.id] ?? 0) + card.ranks);
      ranks[card.id] = rank;
      return { sector, index, card, rank };
    }),
  );
};

/**
 * Why a card has no place at a station: the level has not been won yet, the card is already there, it is not open
 * yet, it is as good as it gets, there are too many different powers, the Nova key is taken, the partner is missing,
 * or another weapon has been fused already.
 */
export type Obstacle = 'ahead' | 'same' | 'locked' | 'full' | 'crowded' | 'sun' | 'partner' | 'fused';

/** How often a power is among these cards. */
export const ranksOf = (cards: readonly Card[], id: PowerId): number =>
  cards.reduce((sum, c) => sum + (c.kind === 'power' && c.id === id ? c.ranks : 0), 0);

/** Why a power does not fit next to these cards. */
const misfit = (cards: readonly Card[], id: PowerId): 'full' | 'crowded' | 'sun' | null => {
  const rank = ranksOf(cards, id);
  if (rank >= MAX_RANK) return 'full';
  if (rank > 0) return null;
  const powers = new Set(cards.filter((c) => c.kind === 'power').map((c) => c.id));
  if (isSun(id) && [...powers].some(isSun)) return 'sun';
  return powers.size >= MAX_POWERS ? 'crowded' : null;
};

/**
 * The cards that leave the plane when a new one comes to the station of `here`. That is only this one, as long as
 * there is room for both powers. Otherwise the old power leaves all its places. Without that, nobody could
 * change anything any more once the plane is full.
 */
const leaving = (p: Traveller, here: Card, card: Card): Card[] => {
  const all = wholeRoad(p);
  const without = (gone: readonly Card[]): Card[] => all.filter((c) => !gone.includes(c));
  if (here.kind !== 'power' || card.kind !== 'power') return [here];
  const why = misfit(without([here]), card.id);
  if (why !== 'crowded' && why !== 'sun') return [here];
  const every = all.filter((c) => c.kind === 'power' && c.id === here.id);
  return misfit(without(every), card.id) ? [here] : every;
};

/** How many stations change when this card comes to a station. */
export const replaced = (p: Traveller, sector: SectorId, index: number, card: Card): number => {
  const here = chosen(p, sector)[index];
  return here ? leaving(p, here, card).length : 0;
};

export const obstacle = (p: Traveller, sector: SectorId, index: number, card: Card): Obstacle | null => {
  const here = chosen(p, sector)[index];
  if (!here) return 'ahead';
  if (here.kind === card.kind && here.id === card.id) return 'same';
  const gone = leaving(p, here, card);
  const others = wholeRoad(p).filter((c) => !gone.includes(c));
  const open = openFor(p);
  if (card.kind === 'fusion') {
    if (!open.weapons.includes(card.id)) return 'locked';
    if (others.some((c) => c.kind === 'fusion')) return 'fused';
    return others.some((c) => c.id === FUSIONS[card.id].partner) ? null : 'partner';
  }
  if (card.kind === 'gift') return null;
  return open.powers.includes(card.id) ? misfit(others, card.id) : 'locked';
};

/** The road with another card at one of its stations, or null if the card has no place there. */
export const swapCard = (p: Traveller, sector: SectorId, index: number, card: Card): Road | null => {
  if (obstacle(p, sector, index, card)) return null;
  const gone = leaving(p, chosen(p, sector)[index]!, card);
  let rank = card.kind === 'power' ? ranksOf(wholeRoad(p), card.id) : 0;
  const put = (old: Card): Card => {
    if (card.kind !== 'power') return card;
    // A lucky gate counts twice, whatever stands in it.
    const luck = old.kind === 'power' ? old.ranks : 1;
    const ranks = Math.max(1, Math.min(luck, MAX_RANK - rank));
    rank += ranks;
    return { ...card, ranks };
  };
  const road = { ...p.road };
  for (const id of SECTOR_ORDER) {
    const cards = chosen(p, id);
    if (cards.some((c) => gone.includes(c))) road[id] = cards.map((c) => (gone.includes(c) ? put(c) : c));
  }
  return road;
};

export const readCard = (raw: unknown): Card | null => {
  if (!isRecord(raw)) return null;
  const { kind, id } = raw;
  if (kind === 'power' && POWER_ORDER.includes(id as PowerId))
    return { kind, id: id as PowerId, ranks: Math.floor(num(raw.ranks, 1, 1, 2)) };
  if (kind === 'fusion' && (WEAPON_ORDER as readonly unknown[]).includes(id)) return { kind, id: id as never };
  if (kind === 'gift' && typeof id === 'string' && id in GIFTS) return { kind, id: id as GiftId };
  return null;
};

/** Builds a valid road out of whatever was saved. */
export const readRoad = (raw: unknown): Road => {
  const road: Road = {};
  if (!isRecord(raw)) return road;
  for (const id of SECTOR_ORDER) {
    const cards = raw[id];
    if (!Array.isArray(cards)) continue;
    const good = cards.map(readCard).filter((c) => c !== null);
    if (good.length > 0) road[id] = good.slice(0, STATIONS);
  }
  return road;
};
