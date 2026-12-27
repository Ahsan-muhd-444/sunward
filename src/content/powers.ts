import type { Card, GiftId, PowerId, SectorId, SunId, Unlocked, WeaponId } from '@/sim/types';
import type { IconId } from './icons';
import { WEAPONS } from './weapons';

export type PowerFamily = 'guns' | 'friends' | 'guard' | 'sun';

export interface PowerDef {
  id: PowerId;
  name: string;
  family: PowerFamily;
  icon: IconId;
  /** What each rank does, in one short line. */
  ranks: readonly [string, string, string];
}

const power = (id: PowerId, name: string, family: PowerFamily, ranks: PowerDef['ranks']): PowerDef => ({
  id,
  name,
  family,
  icon: id,
  ranks,
});

export const POWERS: Record<PowerId, PowerDef> = {
  wings: power('wings', 'Wing guns', 'guns', [
    'Two more guns on your wings.',
    'Four guns on your wings.',
    'Four big guns that never stop.',
  ]),
  tempo: power('tempo', 'Rapid fire', 'guns', ['You fire 15% faster.', 'You fire 30% faster.', 'You fire 45% faster.']),
  heavy: power('heavy', 'Heavy shots', 'guns', [
    'Shots hit 15% harder and go through one enemy.',
    'Shots hit 30% harder and go through two enemies.',
    'Shots hit 45% harder and go through three.',
  ]),
  ricochet: power('ricochet', 'Ricochet', 'guns', [
    'Every hit jumps on to one more enemy.',
    'Every hit jumps on two times.',
    'Every hit jumps on three times.',
  ]),
  burn: power('burn', 'Fire shots', 'guns', [
    'Whatever you hit keeps burning.',
    'The fire burns twice as hot.',
    'The fire burns three times as hot.',
  ]),
  focus: power('focus', 'Focus', 'guns', [
    'Stay on one target: hits grow by up to 50%.',
    'Stay on one target: hits grow by up to 85%.',
    'Stay on one target: hits grow by up to 125%.',
  ]),
  shatter: power('shatter', 'Splinters', 'guns', [
    'Destroyed enemies throw 5 splinters at the others.',
    'Destroyed enemies throw 8 splinters.',
    'Destroyed enemies throw 12 splinters.',
  ]),
  wingmen: power('wingmen', 'Wingmen', 'friends', [
    'A drone that never leaves you.',
    'Two drones that never leave you.',
    'Four drones that never leave you.',
  ]),
  moons: power('moons', 'Moons', 'friends', [
    'A moon circles you, rams enemies and eats shots.',
    'Two moons circle you.',
    'Three moons circle you.',
  ]),
  rack: power('rack', 'Rockets', 'friends', [
    'Rockets that find their own way.',
    'A second launcher for rockets.',
    'A third launcher for rockets.',
  ]),
  storm: power('storm', 'Storm coil', 'friends', [
    'Lightning strikes 2 enemies every few seconds.',
    'Lightning strikes 3 enemies, more often.',
    'Lightning strikes 5 enemies every second.',
  ]),
  cells: power('cells', 'Big shield', 'guard', [
    'Your shield holds 40% more and fills faster.',
    'Your shield holds 80% more.',
    'Your shield holds 120% more.',
  ]),
  nanites: power('nanites', 'Repair bots', 'guard', [
    'Every kill repairs a bit of your hull.',
    'Every kill repairs twice as much.',
    'Every kill repairs three times as much.',
  ]),
  mirror: power('mirror', 'Mirror', 'guard', [
    'A hit on your shield throws the shots back.',
    'The mirror reaches further.',
    'The mirror covers half the screen.',
  ]),
  phase: power('phase', 'Fire dash', 'guard', [
    'Your dash leaves fire behind that burns shots too.',
    'The fire is hotter, the dash ready sooner.',
    'The fire stays for three seconds.',
  ]),
  rebirth: power('rebirth', 'Second heart', 'guard', [
    'Once per flight you survive a deadly hit.',
    'The heart beats again after 75 seconds.',
    'The heart beats again after 45 seconds.',
  ]),
  reflex: power('reflex', 'Reflex', 'guard', [
    'A near miss slows the enemy for half a second.',
    'A near miss slows the enemy a bit longer.',
    'A near miss slows the enemy for a whole second.',
  ]),
  hole: power('hole', 'Black hole', 'sun', [
    'Instead of Nova: a hole that pulls everything in.',
    'The black hole gets bigger.',
    'The black hole gets huge.',
  ]),
  sunray: power('sunray', 'Sunray', 'sun', [
    'Instead of Nova: one giant beam from your ship.',
    'The giant beam lasts longer.',
    'The giant beam melts even bosses.',
  ]),
  stasis: power('stasis', 'Time stop', 'sun', [
    'Instead of Nova: the enemy stands still for 3 s.',
    'The enemy stands still for 4 s.',
    'The enemy stands still for 5 s.',
  ]),
  overcharge: power('overcharge', 'Overcharge', 'sun', [
    'Overdrive charges faster and lasts longer.',
    'Overdrive lasts 3 seconds longer.',
    'Overdrive starts with a free Nova.',
  ]),
};

export const POWER_ORDER = Object.keys(POWERS) as readonly PowerId[];
export const MAX_RANK = 3;

/** One colour per family, for gates, cards and icons. */
export const FAMILY_COLORS: Record<PowerFamily | 'fusion' | 'gift', number> = {
  guns: 0xff9a3d,
  friends: 0x9ff29a,
  guard: 0x7fdcff,
  sun: 0xffe08a,
  fusion: 0xfff0c8,
  gift: 0xf2e6ce,
};

/** Everything the Nova key can do. Only one at a time. */
export const SUNS: readonly SunId[] = ['nova', 'hole', 'sunray', 'stasis'];
export const isSun = (id: PowerId): id is Exclude<SunId, 'nova'> => (SUNS as readonly string[]).includes(id);

/** Name and icon of what the Nova key does. */
export const sunSign = (sun: SunId): { name: string; icon: IconId } =>
  sun === 'nova' ? { name: 'Nova', icon: 'nova' } : POWERS[sun];

export interface FusionDef {
  partner: PowerId;
  name: string;
  text: string;
}

/** A weapon at full power and the right partner melt together. */
export const FUSIONS: Record<WeaponId, FusionDef> = {
  pulse: { partner: 'rack', name: 'Sunstorm', text: 'Seven streams, with rockets in between.' },
  scatter: { partner: 'burn', name: 'Dragonfire', text: 'A wide fan of flames that sets everything on fire.' },
  lance: { partner: 'focus', name: 'Daybreak', text: 'One beam as wide as your ship, straight through everything.' },
  arc: { partner: 'storm', name: 'Thunderhead', text: 'Lightning that reaches everybody on the screen.' },
  disc: { partner: 'moons', name: 'Saturn', text: 'Seven big blades that fly out and come back.' },
  swarm: { partner: 'shatter', name: 'Locusts', text: 'Every missile breaks into three more.' },
  rail: { partner: 'heavy', name: 'Comet', text: 'A shot so heavy that its whole path burns.' },
};

export const GIFTS: Record<GiftId, { name: string; text: string; icon: IconId }> = {
  life: { name: 'Extra ship', text: 'One more try.', icon: 'life' },
  cell: { name: 'Nova cell', text: 'Room for one more, and all of them full.', icon: 'nova' },
  hull: { name: 'Stronger hull', text: 'Your hull holds 15% more and is like new.', icon: 'hull' },
};

/** What a card says. `rank` is the rank the plane has now. */
export const readCard = (
  card: Card,
  rank: number,
): { name: string; text: string; icon: IconId; look: PowerFamily | 'fusion' | 'gift' } => {
  if (card.kind === 'power') {
    const { name, icon, ranks, family } = POWERS[card.id];
    return { name, icon, text: ranks[Math.min(MAX_RANK, rank + card.ranks) - 1]!, look: family };
  }
  if (card.kind === 'fusion') {
    const { name, text } = FUSIONS[card.id];
    return { name, text, icon: card.id, look: 'fusion' };
  }
  return { ...GIFTS[card.id], look: 'gift' };
};

/** A weapon goes by another name in its golden form, and does more. */
export const readWeapon = (id: WeaponId, golden: boolean): { name: string; text: string } =>
  golden ? FUSIONS[id] : WEAPONS[id];

/**
 * The power road: what is there from the start, and what every level adds when it is cleared. Each level gives
 * what it has taught: the storm its lightning, the smelter its heavy guns, the glass sea its mirror. A weapon
 * never comes before the power that it can melt with.
 */
export const OPENS: Record<'start' | SectorId, Unlocked> = {
  start: {
    weapons: ['pulse', 'scatter', 'lance'],
    powers: ['wings', 'tempo', 'burn', 'wingmen', 'moons', 'rack', 'cells', 'nanites', 'hole'],
  },
  rime: { weapons: ['disc'], powers: ['phase'] },
  tempest: { weapons: ['arc'], powers: ['storm'] },
  foundry: { weapons: ['rail'], powers: ['heavy'] },
  cinder: { weapons: [], powers: ['focus', 'ricochet'] },
  corona: { weapons: [], powers: ['sunray', 'overcharge'] },
  wake: { weapons: ['swarm'], powers: ['shatter'] },
  beacon: { weapons: [], powers: ['reflex'] },
  nest: { weapons: [], powers: ['rebirth'] },
  glass: { weapons: [], powers: ['mirror'] },
  horizon: { weapons: [], powers: ['stasis'] },
};
