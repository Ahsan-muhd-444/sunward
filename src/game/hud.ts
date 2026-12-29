import type { IconId } from '@/content/icons';
import { PICKUP_NAMES } from '@/content/pickups';
import { FAMILY_COLORS, readCard, readWeapon } from '@/content/powers';
import { SECTORS } from '@/content/sectors';
import { RADIO, type Speaker } from '@/content/story';
import { THREATS } from '@/content/threats';
import { WEAPONS } from '@/content/weapons';
import { clamp01, damp } from '@/core/math';
import { isGolden, maxLevel, ownedPowers, planeKey, rankOf } from '@/sim/cards';
import { CHAIN } from '@/sim/config';
import type { SimEvent } from '@/sim/events';
import { GATE_X } from '@/sim/gates';
import type {
  BossId,
  Card,
  LessonId,
  PickupId,
  Player,
  PowerId,
  SectorId,
  SunId,
  ThreatId,
  WeaponId,
} from '@/sim/types';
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
  /** How it can be beaten. Empty for somebody who has done it before. */
  answer: string;
  phase: number;
  phases: number;
}

/** What one of the gates offers. */
export interface GateCard {
  name: string;
  text: string;
  icon: IconId;
  look: keyof typeof FAMILY_COLORS;
  /** Rank the plane has now and would have then. Both 0 for things without ranks. */
  had: number;
  rank: number;
}

export interface Offer {
  key: number;
  cards: readonly GateCard[];
  /** The gate that was just taken. */
  taken: number | null;
}

export interface OwnPower {
  id: PowerId;
  rank: number;
}

/** What the flight school asks for right now. */
export interface LessonCard {
  id: LessonId;
  /** The enemy waits until it is done. */
  still: boolean;
  done: boolean;
  /** It takes long, so some help may be welcome. */
  late: boolean;
}

/** Somebody the pilot has never met. `who` is the id of the enemy, or zero. */
export interface NameCard {
  id: ThreatId;
  who: number;
}

/** Things that change now and then. React reads these. */
export interface HudState {
  /** The bars and numbers are visible. */
  shown: boolean;
  /** Black film bars during scenes the player only watches. */
  film: boolean;
  endless: boolean;
  weapon: WeaponId;
  /** The weapon has melted with a power, so it can reach one more level. */
  fused: boolean;
  /** And that is where it is now. */
  golden: boolean;
  level: number;
  powers: readonly OwnPower[];
  offer: Offer | null;
  missiles: number;
  drones: number;
  /** What the Nova key does, and how often. */
  sun: SunId;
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
  lesson: LessonCard | null;
  meeting: NameCard | null;
}

export const NOTHING: HudState = {
  shown: false,
  film: false,
  endless: false,
  weapon: 'pulse',
  fused: false,
  golden: false,
  level: 1,
  powers: [],
  offer: null,
  missiles: 0,
  drones: 0,
  sun: 'nova',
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
  lesson: null,
  meeting: null,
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

export const BOSS_PHASES: Record<BossId, number> = {
  harrow: 3,
  leviathan: 2,
  anvil: 3,
  twins: 2,
  eclipse: 4,
  loom: 3,
  pharos: 3,
  matriarch: 3,
  echo: 4,
  nyx: 5,
};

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
  star: 'star',
};

const NOTE_TIME = 2.6;
/** After so many seconds a lesson shows some help. */
const LATE = 8;
const BANNER_TIME = 2.6;
/** The cards stay this long after the choice. */
const TAKEN_TIME = 0.55;

const gateCard = (card: Card, p: Player): GateCard => {
  const had = card.kind === 'power' ? rankOf(p, card.id) : 0;
  return { ...readCard(card, had), had, rank: card.kind === 'power' ? had + card.ranks : 0 };
};

/** Reads a run and keeps the HUD up to date. */
export class HudFeed {
  private key = 1;
  private radioT = 0;
  private readonly radioQueue: RadioCard[] = [];
  private bannerT = 0;
  private notes: (Note & { t: number })[] = [];
  private takenT = 0;
  private plane = -1;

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
    this.takenT = 0;
    this.plane = -1;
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
        case 'gates':
          if (w.offer)
            hud.set({
              offer: { key: this.key++, cards: w.offer.cards.map((c) => gateCard(c, w.player)), taken: null },
            });
          break;
        case 'power':
          this.power(e.card, e.x, w.player);
          break;
        case 'checkpoint':
          this.banner('Checkpoint', 'If you lose now, you can go on from here');
          break;
        case 'lifeline':
          this.note('nova', 'Saved by a Nova', e.left > 0 ? `${e.left} left` : 'That was the last one', 'gold');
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
    else if (kind === 'power' && isGolden(p))
      this.note(p.weapon, readWeapon(p.weapon, true).name, 'Golden form', 'gold');
    else if (kind === 'power')
      this.note('power', PICKUP_NAMES.power, p.level >= maxLevel(p) ? 'Full power' : `Level ${p.level}`, 'gold');
    else
      this.note(
        PICKUP_ICONS[kind],
        PICKUP_NAMES[kind],
        kind === 'missile' ? `Rack ${p.missiles} of 3` : '',
        kind === 'nova' || kind === 'life' ? 'gold' : 'mint',
      );
  }

  private power(card: Card, x: number, p: Player): void {
    const { offer } = hud.get();
    if (offer) hud.set({ offer: { ...offer, taken: (GATE_X as readonly number[]).indexOf(x) } });
    this.takenT = TAKEN_TIME;
    const { name, icon } = readCard(card, 0);
    const text = card.kind === 'fusion' ? 'Fusion' : card.kind === 'power' ? `Rank ${rankOf(p, card.id)}` : '';
    this.note(icon, name, text, 'gold');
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

  /** The lesson and the name card that are up. Both are new objects only when something about them has changed. */
  private teach(w: World): void {
    const { lesson, meeting } = hud.get();
    const now = w.lesson;
    const late = now !== null && !now.done && w.time - now.since > LATE;
    if (!now) hud.set({ lesson: null });
    else if (lesson?.id !== now.id || lesson.done !== now.done || lesson.late !== late)
      hud.set({ lesson: { id: now.id, still: now.still, done: now.done, late } });
    if (meeting?.id !== w.meeting?.id) hud.set({ meeting: w.meeting && { id: w.meeting.id, who: w.meeting.who } });
  }

  update(w: World, dt: number): void {
    this.sync(w, dt);
    this.teach(w);
    this.updateRadio(dt);
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) hud.set({ banner: null });
    }
    if (this.takenT > 0) {
      this.takenT -= dt;
      if (this.takenT <= 0) hud.set({ offer: null });
    } else if (!w.offer && hud.get().offer) hud.set({ offer: null });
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
    const plane = planeKey(p);
    if (plane !== this.plane) {
      this.plane = plane;
      hud.set({ powers: ownedPowers(p).map((id) => ({ id, rank: rankOf(p, id) })) });
    }
    hud.set({
      shown: !filming && w.phase !== 'over',
      film: filming,
      weapon: p.weapon,
      fused: p.fused === p.weapon,
      golden: isGolden(p),
      sun: p.sun,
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
        boss: {
          id: b.kind,
          ...BOSS_CARDS[b.kind],
          answer: w.known.has(b.kind) ? '' : THREATS[b.kind].answer,
          phase: 1,
          phases: BOSS_PHASES[b.kind],
        },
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
