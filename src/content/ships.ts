import type { PlayerStats, ShipId, WeaponId } from '@/sim/types';

export interface ShipDef {
  id: ShipId;
  name: string;
  role: string;
  text: string;
  cost: number;
  weapon: WeaponId;
  /** 0..1 bars shown in the hangar. */
  bars: { speed: number; shield: number; hull: number; firepower: number };
  base: {
    hull: number;
    shield: number;
    shieldRegen: number;
    shieldDelay: number;
    speed: number;
    accel: number;
    hitR: number;
    bodyR: number;
    damage: number;
    fireRate: number;
    dashCooldown: number;
  };
}

export const SHIPS: Record<ShipId, ShipDef> = {
  kestrel: {
    id: 'kestrel',
    name: 'Kestrel',
    role: 'All-rounder',
    text: 'The last ship of its squadron. Does everything well and forgives mistakes.',
    cost: 0,
    weapon: 'pulse',
    bars: { speed: 0.64, shield: 0.6, hull: 0.6, firepower: 0.62 },
    base: {
      hull: 100,
      shield: 60,
      shieldRegen: 12,
      shieldDelay: 5.2,
      speed: 25,
      accel: 15,
      hitR: 0.42,
      bodyR: 1.15,
      damage: 1,
      fireRate: 1,
      dashCooldown: 1.35,
    },
  },
  mistral: {
    id: 'mistral',
    name: 'Mistral',
    role: 'Interceptor',
    text: 'All engine. Quick on the stick, short dash cooldown, and very little armour.',
    cost: 900,
    weapon: 'scatter',
    bars: { speed: 0.95, shield: 0.42, hull: 0.36, firepower: 0.6 },
    base: {
      hull: 72,
      shield: 46,
      shieldRegen: 15,
      shieldDelay: 4.4,
      speed: 31,
      accel: 20,
      hitR: 0.33,
      bodyR: 0.95,
      damage: 0.95,
      fireRate: 1.1,
      dashCooldown: 0.95,
    },
  },
  bastion: {
    id: 'bastion',
    name: 'Bastion',
    role: 'Heavy gunship',
    text: 'Four engines and a wall of shielding. Slow to turn, but it hits like a cruiser.',
    cost: 1600,
    weapon: 'lance',
    bars: { speed: 0.42, shield: 0.95, hull: 0.92, firepower: 0.86 },
    base: {
      hull: 145,
      shield: 95,
      shieldRegen: 13,
      shieldDelay: 6,
      speed: 21,
      accel: 12,
      hitR: 0.52,
      bodyR: 1.4,
      damage: 1.22,
      fireRate: 0.96,
      dashCooldown: 1.7,
    },
  },
};

export const SHIP_ORDER: readonly ShipId[] = ['kestrel', 'mistral', 'bastion'];

/** Upgrade levels by id. Missing means level 0. */
export type UpgradeLevels = Partial<Record<UpgradeId, number>>;

export type UpgradeId =
  | 'hull'
  | 'shield'
  | 'regen'
  | 'damage'
  | 'rate'
  | 'missiles'
  | 'magnet'
  | 'nova'
  | 'overdrive'
  | 'thrusters'
  | 'preheat';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  group: 'Defence' | 'Weapons' | 'Systems';
  text: string;
  max: number;
  baseCost: number;
  /** Short text for what a given level does. */
  effect: (level: number) => string;
}

const pct = (v: number): string => `+${Math.round(v * 100)}%`;

export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  hull: {
    id: 'hull',
    name: 'Hull plating',
    group: 'Defence',
    text: 'More hull. Hull does not recharge, so every bit counts.',
    max: 5,
    baseCost: 120,
    effect: (l) => `${pct(l * 0.14)} hull`,
  },
  shield: {
    id: 'shield',
    name: 'Shield cells',
    group: 'Defence',
    text: 'A bigger shield takes more hits before the hull is touched.',
    max: 5,
    baseCost: 140,
    effect: (l) => `${pct(l * 0.17)} shield`,
  },
  regen: {
    id: 'regen',
    name: 'Shield recharge',
    group: 'Defence',
    text: 'The shield starts to recharge sooner and fills faster.',
    max: 5,
    baseCost: 130,
    effect: (l) => `${pct(l * 0.2)} speed, ${(l * 0.22).toFixed(1)} s sooner`,
  },
  damage: {
    id: 'damage',
    name: 'Cannon output',
    group: 'Weapons',
    text: 'More damage from the main weapon and the wing drones.',
    max: 5,
    baseCost: 160,
    effect: (l) => `${pct(l * 0.08)} damage`,
  },
  rate: {
    id: 'rate',
    name: 'Barrel cooling',
    group: 'Weapons',
    text: 'The main weapon fires faster.',
    max: 5,
    baseCost: 160,
    effect: (l) => `${pct(l * 0.06)} fire rate`,
  },
  missiles: {
    id: 'missiles',
    name: 'Missile rack',
    group: 'Weapons',
    text: 'Stronger homing missiles. From level 2 you start with a launcher.',
    max: 5,
    baseCost: 150,
    effect: (l) => `${pct(l * 0.18)} damage${l >= 4 ? ', start with 2' : l >= 2 ? ', start with 1' : ''}`,
  },
  preheat: {
    id: 'preheat',
    name: 'Preheated core',
    group: 'Weapons',
    text: 'Start each flight with a higher weapon level.',
    max: 2,
    baseCost: 420,
    effect: (l) => `Start at weapon level ${1 + l}`,
  },
  nova: {
    id: 'nova',
    name: 'Nova cell',
    group: 'Systems',
    text: 'Stronger Nova blasts, and room for more of them.',
    max: 5,
    baseCost: 150,
    effect: (l) => `${pct(l * 0.15)} blast, carry ${3 + Math.floor((l + 1) / 2)}`,
  },
  overdrive: {
    id: 'overdrive',
    name: 'Overdrive core',
    group: 'Systems',
    text: 'Overdrive lasts longer and charges faster.',
    max: 5,
    baseCost: 150,
    effect: (l) => `+${(l * 0.7).toFixed(1)} s, ${pct(l * 0.08)} charge`,
  },
  thrusters: {
    id: 'thrusters',
    name: 'Thrusters',
    group: 'Systems',
    text: 'A little faster, and the dash is ready again sooner.',
    max: 5,
    baseCost: 130,
    effect: (l) => `${pct(l * 0.025)} speed, dash ${Math.round(l * 9)}% sooner`,
  },
  magnet: {
    id: 'magnet',
    name: 'Salvage magnet',
    group: 'Systems',
    text: 'Pulls in salvage and pickups from further away.',
    max: 5,
    baseCost: 90,
    effect: (l) => `${pct(l * 0.3)} range`,
  },
};

export const UPGRADE_ORDER: readonly UpgradeId[] = [
  'hull',
  'shield',
  'regen',
  'damage',
  'rate',
  'missiles',
  'preheat',
  'nova',
  'overdrive',
  'thrusters',
  'magnet',
];

/** Price of the next level. `level` is the level you have now. */
export const upgradeCost = (id: UpgradeId, level: number): number => {
  const def = UPGRADES[id];
  return Math.round((def.baseCost * 1.5 ** level) / 10) * 10;
};

/** Combines a ship and its upgrades into the numbers the simulation uses. */
export const buildStats = (ship: ShipId, levels: UpgradeLevels, weapon?: WeaponId): PlayerStats => {
  const { base, weapon: defaultWeapon } = SHIPS[ship];
  const lv = (id: UpgradeId): number => levels[id] ?? 0;
  return {
    ship,
    weapon: weapon ?? defaultWeapon,
    startLevel: 1 + lv('preheat'),
    startMissiles: lv('missiles') >= 4 ? 2 : lv('missiles') >= 2 ? 1 : 0,
    lives: 3,
    hull: base.hull * (1 + 0.14 * lv('hull')),
    shield: base.shield * (1 + 0.17 * lv('shield')),
    shieldRegen: base.shieldRegen * (1 + 0.2 * lv('regen')),
    shieldDelay: base.shieldDelay - 0.22 * lv('regen'),
    speed: base.speed * (1 + 0.025 * lv('thrusters')),
    accel: base.accel,
    hitR: base.hitR,
    bodyR: base.bodyR,
    damage: base.damage * (1 + 0.08 * lv('damage')),
    fireRate: base.fireRate * (1 + 0.06 * lv('rate')),
    missileDamage: 1 + 0.18 * lv('missiles'),
    magnet: 5.2 * (1 + 0.3 * lv('magnet')),
    novaMax: 3 + Math.floor((lv('nova') + 1) / 2),
    // Everybody starts with two, so that nobody has to save them for later.
    novaStart: 2 + Math.floor(lv('nova') / 3),
    novaDamage: 1 + 0.15 * lv('nova'),
    overdriveTime: 5 + 0.7 * lv('overdrive'),
    overdriveGain: 1 + 0.08 * lv('overdrive'),
    dashCooldown: base.dashCooldown * (1 - 0.09 * lv('thrusters')),
  };
};
