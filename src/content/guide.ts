import type { EnemyId, PickupId } from '@/sim/types';
import type { IconId } from './icons';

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
  mine: 'Goes off when you come close.',
};

export const PICKUP_TIPS: readonly { id: PickupId; icon: IconId; name: string; text: string }[] = [
  { id: 'power', icon: 'power', name: 'Power', text: 'Raises your weapon by one level, up to 5.' },
  { id: 'weapon', icon: 'pulse', name: 'Weapon', text: 'Pulse, Scatter or Lance. Your level stays.' },
  { id: 'missile', icon: 'missile', name: 'Missiles', text: 'Adds a launcher that finds its own targets.' },
  { id: 'drone', icon: 'drone', name: 'Wing drone', text: 'Flies next to you and fires with you.' },
  { id: 'nova', icon: 'nova', name: 'Nova cell', text: 'One more blast that clears the screen.' },
  { id: 'shield', icon: 'shield', name: 'Shield', text: 'Fills the shield at once.' },
  { id: 'repair', icon: 'repair', name: 'Repair', text: 'The hull does not heal on its own. Take these.' },
  { id: 'life', icon: 'life', name: 'Extra ship', text: 'Rare. One more try.' },
  { id: 'salvage', icon: 'salvage', name: 'Salvage', text: 'Money for the hangar. Kept even if you lose.' },
];

export const FLIGHT_TIPS: readonly string[] = [
  'Nothing can hit you during a dash.',
  'Shots that just miss you charge Overdrive.',
  'Keep destroying things to hold your multiplier. A hit on the hull lowers it.',
  'The shield comes back when you are not hit for a few seconds.',
];
