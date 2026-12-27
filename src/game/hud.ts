import type { IconId } from '@/content/icons';
import { PICKUP_NAMES } from '@/content/pickups';
import { SECTORS } from '@/content/sectors';
import { RADIO, type Speaker } from '@/content/story';
import { WEAPONS } from '@/content/weapons';
import { clamp01, damp } from '@/core/math';
import { CHAIN } from '@/sim/config';
import type { SimEvent } from '@/sim/events';
import type { BossId, PickupId, SectorId, WeaponId } from '@/sim/types';
import type { World } from '@/sim/world';
import { Store } from './store';

export interface RadioCard {
  key: number;
  who: Speaker;
  text: string;
}

export interface Banner {
  key: number;
  title: string;
  text: string;
}

export interface Note {
  key: number;
  icon: IconId;
  title: string;
  text: string;
  tone: 'mint' | 'gold' | 'red';
}

export interface BossCard {
  id: BossId;
  name: string;
  title: string;
  phase: number;
  phases: number;
}

/** Things that change now and then. React reads these. */
export interface HudState {
  /** The bars and numbers are visible. */
  shown: boolean;
  /** Black film bars during scenes the player only watches. */
  film: boolean;
  endless: boolean;
  weapon: WeaponId;
  level: number;
  missiles: number;
  drones: number;
  nova: number;
  novaMax: number;
  lives: number;
  multiplier: number;
  wave: number;
  waves: number;
  salvage: number;
  shieldDown: boolean;
  hullLow: boolean;
  overdriveReady: boolean;
  overdriveOn: boolean;
  dead: boolean;
  boss: BossCard | null;
  /** The boss card is shown big while it flies in. */
  bossEntrance: boolean;
  warning: boolean;
  radio: RadioCard | null;
  banner: Banner | null;
  notes: readonly Note[];
}

export const NOTHING: HudState = {
  shown: false,
  film: false,
  endless: false,
  weapon: 'pulse',
  level: 1,
  missiles: 0,
  drones: 0,
  nova: 0,
  novaMax: 2,
  lives: 3,
  multiplier: 1,
  wave: 0,
  waves: 0,
  salvage: 0,
  shieldDown: false,
  hullLow: false,
  overdriveReady: false,
  overdriveOn: false,
  dead: false,
  boss: null,
  bossEntrance: false,
  warning: false,
  radio: null,
  banner: null,
  notes: [],
};

export const hud = new Store<HudState>(NOTHING);

/** Things that change in every frame. The HUD writes these straight to the page, without React. */
export const live = {
  score: 0,
  /** All 0..1. */
  shield: 1,
  hull: 1,
  overdrive: 0,
  dash: 1,
  chain: 0,
  bossHp: 1,
  /** Follows the bar slowly, so a big hit stays visible for a moment. */
  bossTrail: 1,
  hullTrail: 1,
  droneTime: 0,
};

export const BOSS_PHASES: Record<BossId, number> = { harrow: 3, leviathan: 2, anvil: 3, twins: 2, eclipse: 4 };

export const BOSS_CARDS = Object.fromEntries(
  Object.values(SECTORS).map((s) => [s.boss, { name: s.bossName, title: s.bossTitle }]),
) as Record<BossId, { name: string; title: string }>;

const PICKUP_ICONS: Record<Exclude<PickupId, 'salvage' | 'weapon'>, IconId> = {
  power: 'power',
  shield: 'shield',
  repair: 'repair',
  missile: 'missile',
  drone: 'drone',
  nova: 'nova',
  life: 'life',
};

const NOTE_TIME = 2.6;
const BANNER_TIME = 2.6;

/** Reads a run and keeps the HUD up to date. */
export class HudFeed {
  private key = 1;
  private radioT = 0;
  private readonly radioQueue: RadioCard[] = [];
  private bannerT = 0;
  private notes: (Note & { t: number })[] = [];

  begin(w: World, sector: SectorId): void {
    const def = SECTORS[sector];
    const endless = w.config.mode === 'endless';
    hud.set({
      ...NOTHING,
      film: true,
      endless,
      waves: endless ? 0 : def.waves,
      banner: endless
        ? { key: this.key++, title: 'Endless', text: 'Hold the light' }
        : { key: this.key++, title: def.name, text: def.place },
    });
    this.bannerT = 3.2;
    this.radioT = 0;
    this.radioQueue.length = 0;
    this.notes = [];
    live.score = 0;
    live.bossHp = live.bossTrail = 1;
    live.hullTrail = 1;
    this.sync(w, 0);
  }

  end(): void {
    hud.set(NOTHING);
  }

  handle(events: readonly SimEvent[], w: World): void {
    for (const e of events) {
      switch (e.t) {
        case 'radio': {
          const line = RADIO[e.line];
          if (line) this.radioQueue.push({ key: this.key++, who: line.who, text: line.text });
          break;
        }
        case 'wave':
          hud.set({ wave: e.index });
          if (w.config.mode === 'endless')
            this.banner(`Wave ${e.index}`, e.index % 5 === 0 ? 'Something big is coming' : '');
          break;
        case 'bossWarning':
          hud.set({ warning: true });
          break;
        case 'bossStart':
          hud.set({ bossEntrance: false });
          break;
        case 'bossPhase':
          this.bossPhase(e.phase);
          break;
        case 'bossGone':
          hud.set({ boss: null });
          if (w.config.mode === 'sector') this.banner(`${SECTORS[w.config.sector].name} is free`, '');
          break;
        case 'pickup':
          this.pickup(e.kind, e.weapon, w);
          break;
        case 'extraLife':
          this.note('life', 'Extra ship', 'Score reward', 'gold');
          break;
        case 'overdriveReady':
          this.note('overdrive', 'Overdrive ready', '', 'gold');
          break;
        case 'playerDeath':
          this.note(
            'life',
            e.livesLeft > 0 ? 'Ship lost' : 'Last ship lost',
            e.livesLeft > 0 ? `${e.livesLeft} left` : '',
            'red',
          );
          break;
        default:
          break;
      }
    }
  }

  private pickup(kind: PickupId, weapon: WeaponId, w: World): void {
    const p = w.player;
    if (kind === 'salvage') return;
    if (kind === 'weapon') this.note(weapon, WEAPONS[weapon].name, `Level ${p.level}`, 'mint');
    else if (kind === 'power')
      this.note('power', PICKUP_NAMES.power, p.level >= 5 ? 'Full power' : `Level ${p.level}`, 'gold');
    else
      this.note(
        PICKUP_ICONS[kind],
        PICKUP_NAMES[kind],
        kind === 'missile' ? `Rack ${p.missiles} of 3` : '',
        kind === 'nova' || kind === 'life' ? 'gold' : 'mint',
      );
  }

  private bossPhase(phase: number): void {
    const { boss } = hud.get();
    if (boss) hud.set({ boss: { ...boss, phase } });
  }

  private banner(title: string, text: string): void {
    this.bannerT = BANNER_TIME;
    hud.set({ banner: { key: this.key++, title, text } });
  }

  private note(icon: IconId, title: string, text: string, tone: Note['tone']): void {
    // The same news again takes the place of the old one.
    const others = this.notes.filter((n) => n.title !== title);
    this.notes = [...others.slice(-3), { key: this.key++, icon, title, text, tone, t: NOTE_TIME }];
    hud.set({ notes: this.notes });
  }

  update(w: World, dt: number): void {
    this.sync(w, dt);
    this.updateRadio(dt);
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) hud.set({ banner: null });
    }
    if (this.notes.length > 0) {
      for (const n of this.notes) n.t -= dt;
      if (this.notes.some((n) => n.t <= 0)) {
        this.notes = this.notes.filter((n) => n.t > 0);
        hud.set({ notes: this.notes });
      }
    }
  }

  private updateRadio(dt: number): void {
    // The name of a boss stands in the same place. Messages wait until it is gone.
    if (hud.get().bossEntrance) {
      this.radioT = 0;
      hud.set({ radio: null });
      return;
    }
    this.radioT -= dt;
    const next = this.radioQueue[0];
    if (this.radioT > 0 && !(next && this.radioT < 1.2)) return;
    if (next) {
      this.radioQueue.shift();
      this.radioT = 2.6 + next.text.length * 0.055;
      hud.set({ radio: next });
    } else if (hud.get().radio) hud.set({ radio: null });
  }

  /** Copies the state of the world. Cheap, because the store ignores equal values. */
  private sync(w: World, dt: number): void {
    const p = w.player;
    const s = p.stats;
    const b = w.boss;
    const filming =
      w.phase === 'boss' || w.phase === 'outro' || w.phase === 'complete' || (w.phase === 'intro' && w.phaseT < 2.1);
    const before = hud.get();
    hud.set({
      shown: !filming && w.phase !== 'over',
      film: filming,
      weapon: p.weapon,
      level: p.level,
      missiles: p.missiles,
      drones: p.drones,
      nova: p.nova,
      novaMax: s.novaMax,
      lives: p.lives,
      multiplier: w.score.multiplier,
      salvage: w.stats.salvage,
      shieldDown: p.alive && p.shield <= 0,
      hullLow: p.alive && p.hull < s.hull * 0.3,
      overdriveReady: p.overdrive >= 1 && p.overdriveT <= 0,
      overdriveOn: p.overdriveT > 0,
      dead: !p.alive,
      warning: before.warning && w.phase === 'fight',
    });
    if (b && before.boss?.id !== b.kind && b.state !== 'dying') {
      hud.set({
        boss: { id: b.kind, ...BOSS_CARDS[b.kind], phase: 1, phases: BOSS_PHASES[b.kind] },
        bossEntrance: true,
      });
      live.bossHp = live.bossTrail = 1;
    }

    const { points, multiplier, chain, idle } = w.score;
    const gap = points - live.score;
    live.score = gap < 1 ? points : live.score + Math.max(1, gap * Math.min(1, dt * 9));
    live.shield = clamp01(p.shield / s.shield);
    live.hull = p.alive ? clamp01(p.hull / s.hull) : 0;
    live.hullTrail = Math.max(live.hull, damp(live.hullTrail, live.hull, 3, dt));
    live.overdrive = clamp01(p.overdrive);
    live.dash = clamp01(1 - p.dashCd / s.dashCooldown);
    live.droneTime = p.drones > 0 ? clamp01(p.droneT / 26) : 0;
    // Progress to the next step of the multiplier, shrinking when the chain is about to break.
    const step = multiplier >= CHAIN.maxMultiplier ? 1 : (chain % CHAIN.killsPerStep) / CHAIN.killsPerStep;
    const danger = multiplier > 1 ? clamp01(1 - idle / CHAIN.holdTime) : 1;
    live.chain = multiplier > 1 ? Math.min(danger, 1) : step;
    if (b) {
      live.bossHp = clamp01(b.hp / b.maxHp);
      live.bossTrail = Math.max(live.bossHp, damp(live.bossTrail, live.bossHp, 1.6, dt));
    }
  }
}
