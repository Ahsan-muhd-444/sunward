import { clamp, clamp01, damp, lerp } from '@/core/math';
import { ARENA } from '@/sim/config';
import type { SimEvent } from '@/sim/events';
import type { BossId, EnemyId, SectorId, WeaponId } from '@/sim/types';
import type { World } from '@/sim/world';
import { AudioPlayer } from './player';
import { PING_NOTE, type SfxId } from './sfx/recipes';
import type { SongId } from './synth/song';
import { chordNote } from './synth/theory';

/** What the player is looking at. Decides which song plays. */
export type SoundScene = 'title' | 'map' | 'hangar' | 'flight' | 'results' | 'ending';

export interface SoundState {
  paused: boolean;
  /** Speed of the game, 1 is normal. */
  timeScale: number;
}

/** How big an enemy sounds when it explodes. All others are small. */
const SIZE: Partial<Record<EnemyId, 'killMedium' | 'killBig'>> = {
  weaver: 'killMedium',
  sower: 'killMedium',
  needle: 'killMedium',
  hound: 'killMedium',
  prism: 'killMedium',
  pod: 'killMedium',
  bulwark: 'killBig',
  brood: 'killBig',
  hydra: 'killBig',
};

/** What each gun sounds like. The arc is heard with its lightning, and the lance is a sound that goes on. */
const GUN_SOUNDS: Partial<Record<WeaponId, SfxId>> = {
  pulse: 'pulse',
  scatter: 'scatter',
  disc: 'blade',
  swarm: 'swarm',
  rail: 'rail',
};

/** Loudness and pitch of a breaking rock, from pebble to giant. */
const ROCK_GAIN = [0.6, 0.85, 1.1, 1.35];
const ROCK_RATE = [1.35, 1.1, 0.9, 0.74];

const BOSS_SONGS: Record<BossId, SongId> = {
  harrow: 'harrow',
  leviathan: 'leviathan',
  anvil: 'anvil',
  twins: 'twins',
  eclipse: 'eclipse',
  loom: 'loom',
  pharos: 'pharos',
  matriarch: 'matriarch',
  echo: 'echo',
  nyx: 'nyx',
};

/** Which instruments play in the menus. The score adds them one by one. */
const MENU_HEAT: Record<Exclude<SoundScene, 'flight' | 'ending'>, number> = {
  title: 0.3,
  map: 0.42,
  hangar: 0.6,
  results: 0.42,
};

/** The highest step of the melody that salvage plays. Anything above hurts the ears. */
const SALVAGE_TOP = 7;

const semitones = (n: number): number => 2 ** (n / 12);

/** Listens to the game and decides what is heard. */
export class Sound {
  readonly player = new AudioPlayer();
  private scene: SoundScene = 'title';
  private sector: SectorId = 'rime';
  private song: SongId | null = null;
  private heat = 0.3;
  /** Next song and the seconds until it starts. */
  private next: { song: SongId; in: number; fadeIn: number } | null = null;
  private salvageStep = 0;
  private salvageT = 0;
  private alarmT = 0;
  private open = 1;
  private rate = 1;

  /** Starts the sound. Only allowed after a key or click. */
  async start(): Promise<void> {
    await this.player.start();
  }

  // ---------------------------------------------------------------- where the player is

  setScene(scene: SoundScene, sector?: SectorId): void {
    this.scene = scene;
    this.alarmT = 0;
    if (sector) this.sector = sector;
    if (scene === 'flight') {
      this.next = null;
      this.heat = 0.24;
      this.play(this.sector, 1, 0.8);
      this.player.play('warp', { delay: 0.25 });
      return;
    }
    if (scene === 'ending') {
      this.next = null;
      this.heat = 0.85;
      this.play('ending', 2, 3);
      return;
    }
    // After a flight the fanfare or the sad melody may finish first.
    if (scene === 'results') return;
    if (this.song !== 'menu') this.play('menu', 1.6, 2.2);
    this.next = null;
  }

  private play(song: SongId, fadeOut: number, fadeIn: number, wait: 'now' | 'bar' = 'now'): void {
    this.song = song;
    this.player.music(song, { fadeOut, fadeIn, wait });
  }

  /** Endless mode moves to another place. */
  travel(sector: SectorId): void {
    this.sector = sector;
    this.player.play('warp');
    this.play(sector, 1.5, 1, 'bar');
  }

  ui(id: SfxId, rate = 1): void {
    this.player.play(id, { ui: true, rate });
  }

  // ---------------------------------------------------------------- events of the fight

  /** A sound at a place in the arena. */
  private at(id: SfxId, x: number, z: number, gain = 1, rate = 1): void {
    // Things far ahead are a little quieter.
    const near = lerp(0.72, 1, clamp01((z - ARENA.minZ) / (ARENA.maxZ - ARENA.minZ)));
    this.player.play(id, { pan: clamp(x / ARENA.halfW, -1, 1) * 0.72, gain: gain * near, rate: rate * this.rate });
  }

  /** A bell on a note of the chord that is playing right now. */
  private bell(id: 'ping' | 'chime', step: number, gain = 1, pan = 0): void {
    const midi = chordNote(this.player.harmony, step, 74);
    this.player.play(id, { rate: semitones(midi - PING_NOTE), gain, pan });
  }

  handle(events: readonly SimEvent[], w: World): void {
    if (w.config.mode === 'demo') return;
    const { player } = this;
    for (const e of events) {
      switch (e.t) {
        case 'fire': {
          const id = GUN_SOUNDS[e.weapon];
          if (id) this.at(id, e.x, e.z, 0.9 + e.level * 0.05, 1.06 - e.level * 0.03);
          break;
        }
        case 'arc':
          this.at('zap', e.points[0]!, e.points[1]!, 0.85 + e.power * 0.05, 1.08 - e.power * 0.03);
          break;
        case 'launch':
          this.at('launch', e.x, e.z);
          break;
        case 'droneFire':
          this.at('drone', e.x, e.z);
          break;
        case 'enemyFire':
          this.at(e.kind === 'heavy' || e.size >= 1.4 ? 'enemyShotBig' : 'enemyShot', e.x, e.z);
          break;
        case 'hit':
          this.at(
            e.surface === 'hull'
              ? 'hitHull'
              : e.surface === 'rock'
                ? 'hitRock'
                : e.surface === 'shield'
                  ? 'hitShield'
                  : 'hitArmor',
            e.x,
            e.z,
          );
          break;
        case 'splash':
          this.at('killSmall', e.x, e.z, 0.7, 1.15);
          break;
        case 'kill':
          this.at(SIZE[e.enemy] ?? 'killSmall', e.x, e.z, e.elite ? 1.25 : 1, e.elite ? 0.88 : 1);
          break;
        case 'shieldBreak':
          this.at('shieldBreak', e.x, e.z);
          break;
        case 'rockBreak':
          this.at('rockBreak', e.x, e.z, ROCK_GAIN[e.size], ROCK_RATE[e.size]);
          if (e.rich) this.bell('chime', 3, 0.8, e.x / ARENA.halfW / 2);
          break;
        case 'mineBlast':
          this.at('mineBlast', e.x, e.z);
          break;
        case 'dartRush':
          this.at('dart', e.x, e.z);
          break;
        case 'beamWarn':
          this.at('beamWarn', e.x, e.z);
          break;
        case 'beamFire':
          this.at('beamFire', e.x, e.z, 0.8 + e.width * 0.15, 1.15 - Math.min(0.4, e.width * 0.12));
          break;
        case 'pickup':
          this.pickup(e.kind, e.x);
          break;
        case 'graze':
          this.at('graze', e.x, e.z);
          break;
        case 'shieldHit':
          this.at('shieldHit', e.x, e.z);
          break;
        case 'shieldDown':
          player.play('shieldDown');
          break;
        case 'shieldFull':
          player.play('shieldFull');
          break;
        case 'hullHit':
          this.at('hullHit', e.x, e.z);
          player.duck(0.6, 0.6);
          break;
        case 'playerDeath':
          player.play('playerDeath');
          player.duck(0.22, 2.6);
          break;
        case 'respawn':
          player.play('respawn');
          break;
        case 'dash':
          this.at('dash', e.x, e.z);
          break;
        case 'nova':
          player.play(e.sun);
          player.duck(0.3, 2);
          break;
        case 'gates':
          player.play('gates');
          break;
        case 'power':
          player.play(e.card.kind === 'fusion' ? 'fusion' : 'power');
          this.rise(e.card.kind === 'fusion' ? 5 : 3, (e.x / ARENA.halfW) * 0.5);
          break;
        case 'eaten':
          this.at('gulp', e.x, e.z);
          break;
        case 'mirror':
          this.at('mirror', e.x, e.z);
          break;
        case 'glassUp':
          player.play('glassUp');
          break;
        case 'glassHit':
          this.at('clink', e.x, e.z);
          break;
        case 'rebirth':
          player.play('rebirth');
          player.duck(0.25, 1.6);
          break;
        case 'reflex':
          player.play('reflex');
          break;
        case 'lifeline':
          player.play('rebirth');
          player.duck(0.25, 1.6);
          break;
        case 'meet':
          player.play('meet');
          player.duck(0.5, 1.4);
          break;
        case 'lesson':
          this.bell('chime', 2, 0.8);
          break;
        case 'lessonDone':
          // Not for somebody who has let the time run out.
          if (e.alone) this.rise(3, 0);
          break;
        case 'checkpoint':
          player.play('wave');
          this.rise(4, 0);
          break;
        case 'overdrive':
          player.play(e.on ? 'overdriveOn' : 'overdriveOff');
          break;
        case 'overdriveReady':
          player.play('ready');
          break;
        case 'multiplier':
          if (e.up)
            for (let i = 0; i < 3; i++)
              this.player.play('chime', {
                rate: semitones(chordNote(this.player.harmony, e.value - 2 + i, 74) - PING_NOTE),
                gain: 0.75,
                delay: i * 0.062,
              });
          else player.play('multiplierLost');
          break;
        case 'extraLife':
          player.play('extraLife');
          break;
        case 'wave':
          if (e.index > 1) player.play('wave');
          break;
        case 'radio':
          player.play('radio');
          break;
        case 'bossWarning':
          player.play('siren');
          player.stopMusic(1.1);
          this.song = null;
          break;
        case 'bossStart':
          this.heat = 0.8;
          this.play(BOSS_SONGS[e.boss], 0.2, 0);
          break;
        case 'bossPhase':
          player.play('bossPhase');
          player.duck(0.5, 1.2);
          break;
        case 'bossPartDown':
          this.at('killBig', e.x, e.z);
          break;
        case 'bossBlast':
          this.at('bossBlast', e.x, e.z, clamp(0.55 + e.size * 0.14, 0.6, 1.2), clamp(1.25 - e.size * 0.1, 0.7, 1.2));
          break;
        case 'bossDown':
          player.stopMusic(0.5);
          this.song = null;
          break;
        case 'bossGone':
          player.play('bossGone');
          if (w.config.mode === 'endless') this.next = { song: this.sector, in: 2.4, fadeIn: 1.5 };
          else this.next = { song: 'victory', in: 1.5, fadeIn: 0 };
          break;
        case 'sectorClear':
          // The fanfare started when the boss blew up and ends on the result screen.
          this.next = { song: 'menu', in: 7.5, fadeIn: 2.5 };
          break;
        case 'gameOver':
          this.play('defeat', 0.8, 0);
          this.next = { song: 'menu', in: 17, fadeIn: 3 };
          break;
        default:
          break;
      }
    }
  }

  private pickup(kind: string, x: number): void {
    const pan = (x / ARENA.halfW) * 0.5;
    if (kind === 'salvage') {
      // Collecting a lot in a row climbs up the chord, two octaves, then down again and so on.
      if (this.salvageT <= 0) this.salvageStep = 0;
      const step = this.salvageStep++ % (SALVAGE_TOP * 2);
      this.bell('ping', step <= SALVAGE_TOP ? step : SALVAGE_TOP * 2 - step, 0.9, pan);
      this.salvageT = 0.9;
      return;
    }
    this.player.play('powerUp', { pan, rate: kind === 'power' || kind === 'nova' || kind === 'life' ? 1.12 : 1 });
    this.rise(3, pan);
  }

  /** A few bells up the chord that is playing right now. */
  private rise(count: number, pan: number): void {
    for (let i = 0; i < count; i++) {
      const midi = chordNote(this.player.harmony, i + 1, 74);
      this.player.play('chime', { rate: semitones(midi - PING_NOTE), gain: 0.7, pan, delay: 0.05 + i * 0.07 });
    }
  }

  // ---------------------------------------------------------------- every frame

  update(w: World | null, dt: number, state: SoundState): void {
    const { player, scene } = this;
    if (this.next && !state.paused) {
      this.next.in -= dt;
      if (this.next.in <= 0) {
        const { song, fadeIn } = this.next;
        this.next = null;
        this.play(song, 1.5, fadeIn);
      }
    }
    if (scene !== 'flight' || !w || w.config.mode === 'demo') {
      const target = scene === 'ending' ? 0.85 : scene === 'flight' ? 0.4 : MENU_HEAT[scene];
      this.heat = this.song === 'victory' || this.song === 'defeat' ? 1 : damp(this.heat, target, 1.2, dt);
      player.setHeat(this.heat);
      this.setOpen(1);
      player.loop('engine', 0, 1);
      player.loop('lance', 0, 1);
      return;
    }

    const p = w.player;
    const over = p.overdriveT > 0;
    this.salvageT -= dt;
    this.rate = lerp(0.55, 1, clamp01(state.timeScale));

    if (!state.paused) {
      const target = this.fightHeat(w);
      // The band joins in quickly when a fight starts and calms down slowly after it.
      this.heat = damp(this.heat, target, target > this.heat ? 1.1 : 0.32, dt);
      player.setHeat(this.song === 'victory' || this.song === 'defeat' ? 1 : this.heat);
    }
    this.setOpen(state.paused ? 0.22 : p.alive ? 1 : 0.3);

    const flying = p.alive && !state.paused;
    const speed = clamp01(Math.hypot(p.vx, p.vz) / 24);
    const push = w.phase === 'intro' ? 1 : w.phase === 'outro' ? 0.9 : 0;
    player.loop(
      'engine',
      flying ? 0.05 + speed * 0.05 + push * 0.12 + (over ? 0.04 : 0) : 0,
      (0.82 + speed * 0.3 + push * 0.35 + (over ? 0.2 : 0)) * this.rate,
      0.1,
    );
    const lance = flying && p.lance.active;
    player.loop(
      'lance',
      lance ? 0.1 + p.level * 0.012 + (p.lance.hitting ? 0.05 : 0) : 0,
      (0.96 + p.level * 0.03 + (p.lance.hitting ? 0.06 : 0) + (over ? 0.12 : 0)) * this.rate,
      0.03,
    );

    if (flying && w.playable && p.hull < p.stats.hull * 0.3) {
      this.alarmT -= dt;
      if (this.alarmT <= 0) {
        this.alarmT = 1.15;
        player.play('alarm');
      }
    } else this.alarmT = 0;
  }

  /** The pause menu and the moment after a crash sound muffled. */
  private setOpen(open: number): void {
    if (open === this.open) return;
    this.player.muffleMusic(open === 1 ? 1 : 0.35 + open * 0.4, open < this.open ? 0.1 : 0.35);
    this.player.muffleSounds(open === 1 ? 1 : 0.2 + open * 0.9, open < this.open ? 0.06 : 0.3);
    this.open = open;
  }

  /** 0 calm, 1 wild: how many enemies and shots there are, how far the sector is, how long the chain. */
  private fightHeat(w: World): number {
    if (w.phase === 'intro') return 0.24;
    if (w.phase === 'outro' || w.phase === 'complete') return 1;
    if (w.player.overdriveT > 0) return 1;
    const { boss } = w;
    if (boss && boss.state !== 'gone') return 0.78 + 0.22 * (1 - clamp01(boss.hp / boss.maxHp));
    const enemies = Math.min(1, w.enemies.count / 9);
    const shots = Math.min(1, w.hostile.count / 45);
    const progress = w.waveTotal > 0 ? w.waveIndex / w.waveTotal : Math.min(1, w.waveIndex / 12);
    const chain = (w.score.multiplier - 1) / 7;
    return clamp01(0.34 + enemies * 0.27 + shots * 0.12 + progress * 0.22 + chain * 0.16);
  }
}
