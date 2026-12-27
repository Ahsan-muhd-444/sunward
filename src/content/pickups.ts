import type { PickupId, WeaponId } from '@/sim/types';

/** One colour per pickup, used in the 3D world and in the HUD. */
export const PICKUP_COLORS: Record<PickupId | WeaponId, number> = {
  power: 0xffa02e,
  weapon: 0xf2e6ce,
  pulse: 0x55f2d2,
  scatter: 0xa6f59a,
  lance: 0x7fdcff,
  arc: 0xc9f4ff,
  disc: 0xffe39a,
  swarm: 0xffb488,
  rail: 0xeafff4,
  shield: 0x3fd6e8,
  repair: 0x7ff08a,
  missile: 0xff7a3c,
  drone: 0xe9ddc4,
  nova: 0xffe08a,
  life: 0xff6f61,
  star: 0xffd23f,
  salvage: 0xffb23e,
};

export const PICKUP_NAMES: Record<PickupId, string> = {
  power: 'Power up',
  weapon: 'Weapon',
  shield: 'Shield full',
  repair: 'Hull repaired',
  missile: 'Missiles',
  drone: 'Wing drone',
  nova: 'Nova cell',
  life: 'Extra ship',
  star: 'Sunheart',
  salvage: 'Salvage',
};
