import type { EnemyId, PickupId } from '@/sim/types';
import type { IconId } from './icons';
import type { PowerFamily } from './powers';

/** Short advice for the "How to fly" page. */
export const ENEMY_TIPS: Record<EnemyId, string> = {
  mite: 'Weak alone, so it never comes alone.',
  dart: 'Glows, then rushes at you. Step aside.',
  hornet: 'Keeps its distance and aims.',
  weaver: 'Fires in fans. Fly through the gaps.',
  sower: 'Drops mines behind it. Get it early.',
  needle: 'First a thin red line, then the beam.',
  bulwark: 'Shielded. Missiles or a Nova crack it.',
  brood: 'Carries Mites. Take it down first.',
  hound: 'Its shots follow you. Never stop moving.',
  lash: 'Two ships, one beam. Shoot one of them.',
  prism: 'Three beams that turn. Fly ahead of them.',
  hydra: 'Break it and three Darts come out.',
  pod: 'Shoot it before it opens.',
  mine: 'Goes off when you come close.',
};

export const PICKUP_TIPS: readonly { id: PickupId; icon: IconId; name: string; text: string }[] = [
  { id: 'power', icon: 'power', name: 'Power', text: 'Raises your weapon by one level, up to 5.' },
  { id: 'weapon', icon: 'pulse', name: 'Weapon', text: 'The weapon inside keeps changing. Your level stays.' },
  { id: 'missile', icon: 'missile', name: 'Missiles', text: 'Adds a launcher that finds its own targets.' },
  { id: 'drone', icon: 'drone', name: 'Wing drone', text: 'Flies next to you and fires with you.' },
  { id: 'nova', icon: 'nova', name: 'Nova cell', text: 'One more blast that clears the screen.' },
  { id: 'shield', icon: 'shield', name: 'Shield', text: 'Fills the shield at once.' },
  { id: 'repair', icon: 'repair', name: 'Repair', text: 'The hull does not heal on its own. Take these.' },
  { id: 'life', icon: 'life', name: 'Extra ship', text: 'Rare. One more try.' },
  { id: 'star', icon: 'star', name: 'Sunheart', text: 'Rare. Seven seconds of gold: ram everything.' },
  { id: 'salvage', icon: 'salvage', name: 'Salvage', text: 'Money for the hangar. Kept even if you lose.' },
];

/** The four kinds of powers in the gates. */
export const FAMILY_TIPS: readonly { id: PowerFamily; name: string; text: string }[] = [
  { id: 'guns', name: 'Guns', text: 'Your shots get stronger.' },
  { id: 'friends', name: 'Friends', text: 'Somebody fights next to you.' },
  { id: 'guard', name: 'Guard', text: 'You stay alive for longer.' },
  { id: 'sun', name: 'Sun', text: 'Nova and Overdrive change. One of these fits on the Nova key.' },
];

export const GATE_TIPS: readonly string[] = [
  'Three gates open between the waves. Fly through one, and its power is yours.',
  'Win the level and the power stays on your plane for all levels after it. You can swap it in the hangar.',
  'Every power has three ranks. Take it again to make it stronger.',
  'A weapon at level 5 can melt together with the right power. Then a gate offers you its golden form.',
];

export const FLIGHT_TIPS: readonly string[] = [
  'Nothing can hit you during a dash.',
  'Shots that just miss you charge Overdrive.',
  'Keep destroying things to hold your multiplier. A hit on the hull lowers it.',
  'The shield comes back when you are not hit for a few seconds.',
];
