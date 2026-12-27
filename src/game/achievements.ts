import type { IconId } from '@/content/icons';
import { POWER_ORDER, POWERS } from '@/content/powers';
import { SECTOR_ORDER } from '@/content/sectors';
import { MAX_POWERS, ownedPowers } from '@/sim/cards';
import type { SimEvent } from '@/sim/events';
import type { Card, SectorId } from '@/sim/types';
import type { World } from '@/sim/world';
import type { Profile, SectorRecord } from './profile';
import type { Rank } from './rank';

export type AchievementId =
  | 'rime'
  | 'tempest'
  | 'foundry'
  | 'cinder'
  | 'corona'
  | 'wake'
  | 'beacon'
  | 'nest'
  | 'glass'
  | 'horizon'
  | 'untouched'
  | 'rankS'
  | 'allS'
  | 'chain'
  | 'graze'
  | 'sweep'
  | 'mines'
  | 'rocks'
  | 'nova'
  | 'overdrive'
  | 'steady'
  | 'loaded'
  | 'golden'
  | 'friends'
  | 'crowded'
  | 'swallow'
  | 'heartbeat'
  | 'quick'
  | 'fleet'
  | 'maxed'
  | 'wave10'
  | 'wave20'
  | 'eclipse'
  | 'hardWay'
  | 'thousand'
  | 'photo';

export interface AchievementDef {
  id: AchievementId;
  name: string;
  text: string;
  icon: IconId;
  /** Salvage paid out once. */
  reward: number;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'rime', name: 'Thaw', text: 'Clear Rime Belt', icon: 'medal', reward: 100 },
  { id: 'tempest', name: 'Eye of the storm', text: 'Clear Tempest', icon: 'medal', reward: 150 },
  { id: 'foundry', name: 'Cold iron', text: 'Clear Foundry', icon: 'medal', reward: 200 },
  { id: 'cinder', name: 'Firewalker', text: 'Clear Cinder', icon: 'medal', reward: 250 },
  { id: 'corona', name: 'Sunrise', text: 'Break the shell around the sun', icon: 'medal', reward: 500 },
  { id: 'wake', name: 'Loose ends', text: 'Clear The Wake', icon: 'medal', reward: 550 },
  { id: 'beacon', name: 'Last one out', text: 'Clear Beacon', icon: 'medal', reward: 600 },
  { id: 'nest', name: 'Pest control', text: 'Clear The Nest', icon: 'medal', reward: 650 },
  { id: 'glass', name: 'Seven years of luck', text: 'Clear Glass Sea', icon: 'medal', reward: 700 },
  { id: 'horizon', name: 'All the stars', text: 'Bring back every light they took', icon: 'medal', reward: 1000 },
  { id: 'untouched', name: 'Not a scratch', text: 'Clear a sector without hull damage', icon: 'shield', reward: 200 },
  { id: 'rankS', name: 'Ace', text: 'Earn an S rank', icon: 'target', reward: 200 },
  { id: 'allS', name: 'Ace of aces', text: 'Earn an S rank in all ten sectors', icon: 'target', reward: 1500 },
  { id: 'chain', name: 'Eightfold', text: 'Reach a x8 multiplier', icon: 'overdrive', reward: 100 },
  {
    id: 'graze',
    name: 'Thread the needle',
    text: 'Let 40 shots miss you by a hair in one flight',
    icon: 'dash',
    reward: 150,
  },
  { id: 'sweep', name: 'Clean sweep', text: 'Destroy every enemy in a sector', icon: 'target', reward: 250 },
  { id: 'mines', name: 'Minesweeper', text: 'Destroy 200 mines', icon: 'nova', reward: 150 },
  { id: 'rocks', name: 'Rock breaker', text: 'Break 500 asteroids', icon: 'pulse', reward: 150 },
  { id: 'nova', name: 'Big bang', text: 'Destroy 6 enemies with one Nova', icon: 'nova', reward: 150 },
  { id: 'overdrive', name: 'Bullet time', text: 'Destroy 12 enemies in one Overdrive', icon: 'overdrive', reward: 150 },
  { id: 'steady', name: 'Steady hands', text: 'Clear a sector without using the dash', icon: 'dash', reward: 200 },
  {
    id: 'loaded',
    name: 'Fully loaded',
    text: 'Level 5 weapon, 3 missile racks and 2 drones at once',
    icon: 'missile',
    reward: 150,
  },
  { id: 'golden', name: 'Melting point', text: 'Melt your weapon into its golden form', icon: 'power', reward: 150 },
  {
    id: 'friends',
    name: 'Never alone',
    text: 'Carry wingmen, moons, rockets and a storm coil',
    icon: 'wingmen',
    reward: 200,
  },
  { id: 'crowded', name: 'No room left', text: 'Carry ten different powers', icon: 'magnet', reward: 200 },
  {
    id: 'swallow',
    name: 'Bottomless',
    text: 'Swallow 100 shots in one flight, with moons or a Sunheart',
    icon: 'moons',
    reward: 200,
  },
  {
    id: 'heartbeat',
    name: 'Not today',
    text: 'Win a flight that only your second heart could save',
    icon: 'rebirth',
    reward: 200,
  },
  { id: 'quick', name: 'Swift justice', text: 'Beat a boss in under 25 seconds', icon: 'lance', reward: 200 },
  { id: 'fleet', name: 'Full hangar', text: 'Own all three ships', icon: 'drone', reward: 200 },
  { id: 'maxed', name: 'Top of the line', text: 'Bring an upgrade to its highest level', icon: 'power', reward: 150 },
  { id: 'wave10', name: 'Long night', text: 'Reach wave 10 in Endless', icon: 'medal', reward: 200 },
  { id: 'wave20', name: 'No sleep', text: 'Reach wave 20 in Endless', icon: 'medal', reward: 500 },
  { id: 'eclipse', name: 'Total eclipse', text: 'Clear any sector on Eclipse difficulty', icon: 'medal', reward: 500 },
  { id: 'hardWay', name: 'The hard way', text: 'Clear all ten sectors on Ace or Eclipse', icon: 'medal', reward: 1500 },
  { id: 'thousand', name: 'Thousand suns', text: 'Destroy 1000 enemies', icon: 'target', reward: 300 },
  { id: 'photo', name: 'Postcard home', text: 'Take a picture in photo mode', icon: 'camera', reward: 50 },
];

export const ACHIEVEMENT = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a])) as Record<
  AchievementId,
  AchievementDef
>;

/** Everything that flies along with the plane. */
const FRIENDS = POWER_ORDER.filter((id) => POWERS[id].family === 'friends');

/** Watches one flight and reports achievements the moment they happen. */
export class FlightWatcher {
  /** Mines destroyed in this flight, for the running total. */
  mines = 0;
  bosses = 0;
  private novaKills = 0;
  private novaT = -10;
  private overdriveKills = 0;
  private dashes = 0;
  private swallowed = 0;
  private reborn = false;
  private bossSince = 0;

  constructor(
    private readonly before: Profile,
    private readonly found: (id: AchievementId) => void,
  ) {}

  handle(events: readonly SimEvent[], w: World): void {
    for (const e of events) {
      switch (e.t) {
        case 'kill':
          if (e.enemy === 'mine') {
            this.mines++;
            if (this.before.totals.mines + this.mines >= 200) this.found('mines');
            break;
          }
          if (w.time - this.novaT < 1.6 && ++this.novaKills >= 6) this.found('nova');
          if (w.player.overdriveT > 0 && ++this.overdriveKills >= 12) this.found('overdrive');
          if (this.before.totals.kills + w.stats.kills >= 1000) this.found('thousand');
          break;
        case 'rockBreak':
          if (this.before.totals.rocks + w.stats.rocks >= 500) this.found('rocks');
          break;
        case 'nova':
          this.novaT = w.time;
          this.novaKills = 0;
          break;
        case 'overdrive':
          this.overdriveKills = 0;
          break;
        case 'dash':
          this.dashes++;
          break;
        case 'graze':
          if (w.stats.grazes >= 40) this.found('graze');
          break;
        case 'multiplier':
          if (e.value >= 8) this.found('chain');
          break;
        case 'pickup':
          if (w.player.level >= 5 && w.player.missiles >= 3 && w.player.drones >= 2) this.found('loaded');
          break;
        case 'power':
          this.plane(e.card, w);
          break;
        case 'eaten':
          if (++this.swallowed >= 100) this.found('swallow');
          break;
        case 'rebirth':
          this.reborn = true;
          break;
        case 'bossStart':
          this.bossSince = w.stats.time;
          break;
        case 'bossDown':
          this.bosses++;
          if (w.stats.time - this.bossSince < 25) this.found('quick');
          break;
        case 'wave':
          if (w.config.mode === 'endless') {
            if (e.index >= 10) this.found('wave10');
            if (e.index >= 20) this.found('wave20');
          }
          break;
        default:
          break;
      }
    }
  }

  /** The plane has just taken a card. */
  private plane(card: Card, w: World): void {
    if (card.kind === 'fusion') this.found('golden');
    const powers = ownedPowers(w.player);
    if (FRIENDS.every((id) => powers.includes(id))) this.found('friends');
    if (powers.length >= MAX_POWERS) this.found('crowded');
  }

  /** Called when a sector has been cleared. `after` already contains the result. */
  cleared(w: World, sector: SectorId, rank: Rank, after: Profile): void {
    this.found(sector);
    const { stats } = w;
    if (stats.hullDamage < 1 && stats.deaths === 0) this.found('untouched');
    if (stats.spawned > 0 && stats.kills >= stats.spawned) this.found('sweep');
    if (this.dashes === 0) this.found('steady');
    if (this.reborn) this.found('heartbeat');
    if (rank === 'S') this.found('rankS');
    const everywhere = (good: (r: SectorRecord) => boolean): boolean =>
      SECTOR_ORDER.every((id) => {
        const r = after.sectors[id];
        return r !== undefined && r.cleared && good(r);
      });
    if (everywhere((r) => r.rank === 'S')) this.found('allS');
    if (everywhere((r) => r.difficulty === 'ace' || r.difficulty === 'eclipse')) this.found('hardWay');
    if (w.config.difficulty === 'eclipse') this.found('eclipse');
  }
}
