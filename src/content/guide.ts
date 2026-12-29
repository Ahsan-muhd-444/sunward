import type { PickupId } from '@/sim/types';
import type { IconId } from './icons';
import type { PowerFamily } from './powers';

/** Short advice for the "How to fly" page. What each enemy does stands in threats.ts. */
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
  'Nothing can hit you during a dash. Every shot you dash through charges Overdrive.',
  'Shots that just miss you charge it too. While it runs, all points count double.',
  'A Nova turns shots into salvage. One on board also saves the ship from the last hit: always on Easy, once per flight on Medium.',
  'The shield comes back when nothing hits you for a few seconds. The hull does not.',
  'Keep destroying things to hold your multiplier. A hit on the hull lowers it.',
  'The game saves your flight at some of the gates and in front of the boss. If you lose, you can go on from there.',
];
