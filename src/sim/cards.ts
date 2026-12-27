import { FUSIONS, isSun, MAX_RANK, POWER_ORDER, POWERS } from '@/content/powers';
import { MAX_LEVEL, SUPER_LEVEL } from '@/content/weapons';
import type { Card, GiftId, Player, PlayerStats, PowerId } from './types';
import type { World } from './world';

/** A plane has room for this many different powers. After that the ones it has only get better. */
export const MAX_POWERS = 10;
/** Some cards are lucky and count twice. */
const LUCK = 0.12;

type Powers = Player['powers'];

export const rankOf = (p: { powers: Powers }, id: PowerId): number => p.powers[id] ?? 0;
/** A number that is different for every set of powers, to see at a glance that something has changed. */
export const planeKey = (p: Player): number =>
  POWER_ORDER.reduce((n, id) => n * (MAX_RANK + 1) + rankOf(p, id), 0) * 2 + (p.fused === p.weapon ? 1 : 0);
export const ownedPowers = (p: { powers: Powers }): PowerId[] => POWER_ORDER.filter((id) => rankOf(p, id) > 0);

/** The weapon in use has melted with its partner and is at full power. */
export const isGolden = (p: Pick<Player, 'weapon' | 'fused' | 'level'>): boolean =>
  p.fused === p.weapon && p.level >= SUPER_LEVEL;

/** How far the weapon in use can be charged. */
export const maxLevel = (p: Pick<Player, 'weapon' | 'fused'>): number =>
  p.fused === p.weapon ? SUPER_LEVEL : MAX_LEVEL;

const canFuse = (p: Player): boolean =>
  p.fused !== p.weapon && p.level >= MAX_LEVEL && rankOf(p, FUSIONS[p.weapon].partner) > 0;

/** What the powers do to the plain numbers of a ship. Everything else they do lives in powers.ts. */
export const powerStats = (base: PlayerStats, powers: Powers, gifts: Record<GiftId, number>): PlayerStats => {
  const rank = (id: PowerId): number => powers[id] ?? 0;
  const heavy = 1 + 0.15 * rank('heavy');
  return {
    ...base,
    fireRate: base.fireRate * (1 + 0.15 * rank('tempo')),
    damage: base.damage * heavy,
    missileDamage: base.missileDamage * heavy,
    shield: base.shield * (1 + 0.4 * rank('cells')),
    shieldRegen: base.shieldRegen * (1 + 0.25 * rank('cells')),
    hull: base.hull * (1 + 0.15 * gifts.hull),
    novaMax: base.novaMax + gifts.cell,
    dashCooldown: base.dashCooldown * [1, 1, 0.8, 0.7][rank('phase')]!,
    overdriveTime: base.overdriveTime + 1.5 * rank('overcharge'),
    overdriveGain: base.overdriveGain * (1 + 0.25 * rank('overcharge')),
  };
};

/** False for a power that is as good as it gets, and for one that has no room on the plane. */
const fits = (p: Player, id: PowerId): boolean => {
  const rank = rankOf(p, id);
  return rank > 0 ? rank < MAX_RANK : ownedPowers(p).length < MAX_POWERS || (isSun(id) && p.sun !== 'nova');
};

export const takeCard = (w: World, card: Card): void => {
  const p = w.player;
  // This can only happen with cards from earlier levels, when one of those levels has been flown again.
  if (card.kind === 'power' && !fits(p, card.id)) {
    takeCard(w, { kind: 'gift', id: 'hull' });
    return;
  }
  if (card.kind === 'power') {
    if (isSun(card.id)) {
      // There is only one Nova key.
      if (p.sun !== 'nova' && p.sun !== card.id) delete p.powers[p.sun];
      p.sun = card.id;
    }
    p.powers[card.id] = Math.min(MAX_RANK, rankOf(p, card.id) + card.ranks);
  } else if (card.kind === 'fusion') {
    p.fused = card.id;
    if (p.weapon === card.id && p.level >= MAX_LEVEL) p.level = SUPER_LEVEL;
  } else p.gifts[card.id]++;

  p.stats = powerStats(w.config.stats, p.powers, p.gifts);
  if (card.id === 'cells') p.shield = p.stats.shield;
  if (card.kind === 'gift') {
    if (card.id === 'life') p.lives++;
    if (card.id === 'cell') p.nova = p.stats.novaMax;
    if (card.id === 'hull') p.hull = p.stats.hull;
  }
};

/** Three cards for the plane as it is now. */
export const dealCards = (w: World): Card[] => {
  const { rng, player: p } = w;
  const full = ownedPowers(p).length >= MAX_POWERS;
  const partner = FUSIONS[p.weapon].partner;
  const left = w.open.powers.filter((id) => {
    const rank = rankOf(p, id);
    if (rank >= MAX_RANK || (full && rank === 0)) return false;
    return !isSun(id) || p.sun === 'nova' || p.sun === id;
  });
  const cards: Card[] = [];
  const draw = (families: readonly string[]): void => {
    const pool = left.filter((id) => families.includes(POWERS[id].family));
    if (pool.length === 0) return;
    const id = rng.weighted(
      pool.map((item) => ({
        item,
        // What the plane already has comes back more often, so that a plan can work out.
        weight: (rankOf(p, item) > 0 ? 1.7 : 1) * (item === partner && p.fused !== p.weapon ? 1.6 : 1),
      })),
    );
    left.splice(left.indexOf(id), 1);
    const lucky = rng.chance(LUCK) && rankOf(p, id) + 2 <= MAX_RANK;
    cards.push({ kind: 'power', id, ranks: lucky ? 2 : 1 });
  };

  if (canFuse(p)) cards.push({ kind: 'fusion', id: p.weapon });
  // Always something to hit with and something to live with.
  draw(['guns', 'friends']);
  draw(['guard', 'sun']);
  while (cards.length < 3 && left.length > 0) draw(['guns', 'friends', 'guard', 'sun']);
  for (const id of ['hull', 'cell', 'life'] as const) if (cards.length < 3) cards.push({ kind: 'gift', id });

  for (let i = cards.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [cards[i], cards[j]] = [cards[j]!, cards[i]!];
  }
  return cards;
};
