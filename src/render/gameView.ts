import { Color } from 'three';
import { clamp01, damp, lerp } from '@/core/math';
import { OUTRO_TIME } from '@/sim/config';
import type { SimEvent } from '@/sim/events';
import type { SectorId, ShipId } from '@/sim/types';
import type { World } from '@/sim/world';
import { starlightOf } from './backdrop/marvel';
import { calmFor, skyCalm } from './calm';
import { CameraRig, VIEWS, type CameraMode } from './cameraRig';
import { Fx } from './fx/fx';
import { setRockLook } from './materials/rock';
import type { QualityDef } from './quality';
import type { Stage } from './stage';
import { BeamsView } from './views/beamsView';
import { BoltsView } from './views/boltsView';
import { createBossView, type BossView } from './views/bossView';
import { Dust } from './views/dust';
import { EnemiesView } from './views/enemiesView';
import { FiresView } from './views/firesView';
import { Flames } from './views/flames';
import { FriendsView } from './views/friendsView';
import { GatesView } from './views/gatesView';
import { GlassView } from './views/glassView';
import { NovaView } from './views/novaView';
import { PickupsView } from './views/pickupsView';
import { PlayerView } from './views/playerView';
import { RocksView } from './views/rocksView';
import { Scenery } from './views/scenery';
import { ShieldView } from './views/shieldView';
import { ShotsView } from './views/shotsView';
import { SunsView } from './views/sunsView';

/** Speed of space rushing past, in units per second. */
const CRUISE = 46;
/** Seconds of build-up before the sky changes. */
const JUMP_TIME = 0.7;

/** Seconds until the last piece of the shell has fallen into the sun. */
export const BREAK_TIME = 16;

/** How the sky stands behind a scene. */
export interface SkySetup {
  /** Camera angle in degrees that the planets are composed for. Empty means the game camera. */
  pitch?: number;
  /** Turns the whole sky in degrees. 180 puts the sun behind the ship. */
  yaw?: number;
}

const RED = new Color(0.32, 0.015, 0.02);
const GOLD = new Color(0.16, 0.085, 0.01);
const FROST = new Color(0.02, 0.1, 0.16);

/**
 * Draws a World. It reads the state and the events of the simulation and never changes them,
 * so the same code shows the real game, the demo behind the menu and a replayed test.
 */
export class GameView {
  readonly fx: Fx;
  readonly rig = new CameraRig();
  private readonly dust: Dust;
  private readonly scenery = new Scenery();
  private readonly flames = new Flames();
  private readonly shields = new ShieldView();
  private readonly shots = new ShotsView();
  private readonly beams = new BeamsView();
  private readonly nova = new NovaView();
  private readonly rocks = new RocksView();
  private readonly enemies = new EnemiesView();
  private readonly pickups = new PickupsView();
  private readonly gates = new GatesView();
  private readonly glass = new GlassView();
  private readonly friends = new FriendsView();
  private readonly bolts = new BoltsView();
  private readonly fires = new FiresView();
  private readonly suns: SunsView;
  private player: PlayerView | null = null;
  private playerId: ShipId | null = null;
  private boss: BossView | null = null;
  private bossKey = 0;
  private sector: SectorId | null = null;
  private time = 0;
  private hurt = 0;
  private flash = 0;
  private warp = 0;
  private aberration = 0;
  private over = 0;
  private frost = 0;
  private jump: { to: SectorId; t: number; done: boolean } | null = null;
  /** The last boss is gone and the shell comes apart. */
  private breaking = false;
  /** 1 while the player takes a photo. */
  private photo = 0;
  /** Softer flashes for people who are sensitive to them. */
  softFlashes = false;
  /** Speed of the flight, 1 is normal. 0 is for places that stand still. */
  cruise = 1;

  constructor(
    private readonly stage: Stage,
    private readonly quality: QualityDef,
  ) {
    this.fx = new Fx(stage, quality.density, quality.lights);
    this.fx.onShake = (amount) => this.rig.shake(amount);
    this.dust = new Dust(700);
    this.suns = new SunsView(stage.warp);
    stage.scene.add(
      this.gates.group,
      this.glass.quads.mesh,
      this.friends.group,
      this.bolts.mesh,
      this.fires.mesh,
      this.suns.group,
      this.dust.mesh,
      this.scenery.group,
      this.flames.mesh,
      this.shields.mesh,
      this.shots.group,
      this.beams.group,
      this.nova.group,
      this.rocks.group,
      this.enemies.group,
      this.pickups.group,
    );
  }

  get ship(): PlayerView | null {
    return this.player;
  }

  /** The sector whose sky is shown right now. */
  get place(): SectorId | null {
    return this.sector;
  }

  set clearShots(on: boolean) {
    this.shots.clear = on;
  }

  set cameraMode(mode: CameraMode) {
    this.rig.mode = mode;
  }

  setSector(id: SectorId, sky: SkySetup = {}): void {
    this.sector = id;
    this.stage.setLook(id, sky.pitch ?? VIEWS[this.rig.mode].pitch, sky.yaw);
    const { look } = this.stage;
    setRockLook(look.rock);
    this.scenery.setLook(look, this.quality.density);
    this.dust.setLook(look.dust.color, look.dust.count * this.quality.density, look.scenery === 'embers');
    this.fx.setLook(look);
  }

  /** Flies to another place in the middle of a run: a stretch, a flash, and the sky is a different one. */
  jumpTo(to: SectorId): void {
    if (to !== this.sector) this.jump = { to, t: 0, done: false };
  }

  /** Prepares the view for a new run. `sunFree` is 0 while the shell is around the sun, 1 when it is gone. */
  attach(w: World, sector: SectorId = w.config.sector, sky?: SkySetup, sunFree = 0): void {
    this.jump = null;
    this.breaking = false;
    this.stage.sunFree = sunFree;
    this.stage.starlight = starlightOf(sector, sunFree);
    this.setSector(sector, sky);
    const id = w.player.stats.ship;
    if (this.playerId !== id || !this.player) {
      if (this.player) {
        this.stage.scene.remove(this.player.group);
        this.player.dispose();
      }
      this.player = new PlayerView(id);
      this.playerId = id;
      this.stage.scene.add(this.player.group);
    }
    this.player.reset(w);
    this.friends.reset(w);
    this.gates.clear();
    this.glass.clear();
    this.bolts.clear();
    this.removeBoss();
    this.fx.clear();
    // The demo behind the menu shows no points.
    this.fx.popups.enabled = w.config.mode !== 'demo';
    this.rig.reset();
    this.hurt = this.flash = this.warp = this.aberration = this.over = this.frost = 0;
  }

  handle(events: readonly SimEvent[], w: World): void {
    this.fx.shipX = w.player.x;
    this.fx.shipZ = w.player.z;
    for (const e of events) {
      this.fx.handle(e);
      this.player?.handle(e);
      this.gates.handle(e);
      this.glass.handle(e);
      this.bolts.handle(e);
      switch (e.t) {
        case 'gates':
          if (w.offer) this.player?.prepare(w.player, w.offer.cards);
          break;
        case 'power':
          this.flash = Math.max(this.flash, e.card.kind === 'fusion' ? 0.5 : 0.24);
          this.aberration = Math.max(this.aberration, 0.4);
          break;
        case 'rebirth':
          this.flash = 0.45;
          this.aberration = 1.2;
          break;
        case 'mirror':
          this.flash = Math.max(this.flash, 0.2);
          break;
        case 'shieldHit':
          this.aberration = Math.max(this.aberration, 0.35);
          break;
        case 'hullHit':
          this.hurt = 1;
          this.aberration = 1;
          break;
        case 'playerDeath':
          this.hurt = 1;
          this.aberration = 1.6;
          this.flash = 0.35;
          break;
        case 'nova':
          this.flash = e.sun === 'nova' ? 0.42 : e.sun === 'hole' ? 0.12 : 0.3;
          this.aberration = 0.9;
          break;
        case 'overdrive':
          if (e.on) this.aberration = 1.1;
          break;
        case 'bossDown':
          this.flash = 0.4;
          break;
        case 'bossGone':
          this.flash = 0.85;
          this.aberration = 1.4;
          // The shell around the sun bursts, and later the black hole gives its light away.
          if ((e.boss === 'eclipse' || e.boss === 'nyx') && w.config.mode === 'sector') this.breaking = true;
          break;
        default:
          break;
      }
    }
  }

  /**
   * `alpha` is how far we are between two simulation steps, `dt` the game time and
   * `realDt` the time on the clock. They differ in slow motion.
   */
  update(w: World, alpha: number, dt: number, realDt: number): void {
    const { stage, fx } = this;
    this.time += dt;
    const { time } = this;
    const p = w.player;

    if (this.breaking) {
      stage.sunFree = Math.min(1, stage.sunFree + dt / BREAK_TIME);
      if (this.sector) stage.starlight = starlightOf(this.sector, stage.sunFree);
    }

    // How fast space goes by. Overdrive slows the world, the way out of a sector is a sprint.
    let speed = w.hostileScale * this.cruise;
    if (w.phase === 'outro') {
      const k = clamp01((w.phaseT - OUTRO_TIME * 0.5) / (OUTRO_TIME * 0.4));
      speed = 1 + k * k * 5;
      this.warp = damp(this.warp, k * k, 5, realDt);
    } else {
      this.warp = damp(
        this.warp,
        w.phase === 'intro' ? clamp01(1 - w.phaseT / 1.6) * 0.6 : p.dashSpin > 0 ? 0.12 : 0,
        6,
        realDt,
      );
    }

    this.updateJump(realDt);

    this.flames.begin(time);
    this.shields.begin(time);
    this.rocks.update(w, alpha);
    this.enemies.update(w, alpha, time, this.flames, this.shields, stage.camera.position);
    this.player?.update(w, alpha, time, dt, CRUISE * speed, this.flames, this.shields, fx);
    this.friends.update(w, alpha, dt, time, this.flames, stage.camera.position.y);
    this.shots.update(w, alpha, time, this.flames);
    this.fires.update(w, alpha, time, this.flames);
    this.bolts.update(dt, p.overdriveT > 0);
    this.suns.update(w, alpha, time, dt);
    this.gates.update(w, alpha, time, dt);
    this.glass.update(w, time, dt);
    this.beams.update(w, alpha, time, dt, this.player?.model.muzzleZ ?? -1.4);
    this.nova.update(w, alpha, time);
    this.pickups.update(w, alpha, time);
    this.updateBoss(w, alpha, time);
    this.flames.end();
    this.shields.end();

    const calm = calmFor(w);
    this.photo = damp(this.photo, this.rig.pose ? 1 : 0, 5, realDt);
    stage.calm = skyCalm(w, this.photo);
    const strike = this.scenery.update(dt, speed, time, this.softFlashes, calm);
    if (strike)
      fx.lights.flash(
        strike.x * 0.4,
        -3,
        Math.max(-50, strike.z),
        [0.75, 0.95, 1],
        (this.softFlashes ? 400 : 1500) * (1 - 0.7 * calm),
        0.34,
        80,
      );
    this.dust.update(dt, CRUISE * 1.5 * speed, time, this.warp, calm, w.stream);
    fx.update(dt);

    this.rig.update(stage.camera, w, alpha, realDt);
    this.updateScreen(w, realDt);
    stage.update(dt);
  }

  private updateJump(dt: number): void {
    const j = this.jump;
    if (!j) return;
    j.t += dt;
    if (!j.done) {
      const k = clamp01(j.t / JUMP_TIME);
      this.warp = Math.max(this.warp, k);
      this.flash = Math.max(this.flash, k * k * k * 1.3);
      if (k < 1) return;
      j.done = true;
      this.setSector(j.to);
    } else this.jump = null;
  }

  private updateBoss(w: World, alpha: number, time: number): void {
    const b = w.boss;
    if (!b) {
      this.removeBoss();
      return;
    }
    if (this.bossKey !== b.id) {
      this.removeBoss();
      this.boss = createBossView(b.kind, w.config.stats.ship);
      this.bossKey = b.id;
      this.stage.scene.add(this.boss.group);
    }
    this.boss!.prey.set(w.player.x, w.player.y, w.player.z);
    this.boss!.update(b, alpha, time, this.flames);
  }

  private removeBoss(): void {
    if (!this.boss) return;
    this.stage.scene.remove(this.boss.group);
    this.boss.dispose();
    this.boss = null;
    this.bossKey = 0;
  }

  /** Everything that happens to the whole picture: flashes, red edges, blur. */
  private updateScreen(w: World, dt: number): void {
    const { state } = this.stage.post;
    const p = w.player;
    this.hurt = Math.max(0, this.hurt - dt * 1.8);
    this.flash = Math.max(0, this.flash - dt * 1.9);
    this.aberration = Math.max(0, this.aberration - dt * 2.4);
    const over = (this.over = damp(this.over, p.overdriveT > 0 ? 1 : 0, 6, dt));
    // The edges pulse red while the hull is nearly gone.
    const low = p.alive && p.hull < p.stats.hull * 0.3 ? 0.3 + 0.2 * Math.sin(this.time * 6.5) : 0;
    const red = Math.max(this.hurt * 0.9, low);
    this.frost = damp(this.frost, SunsView.frost(w), 9, dt);
    const { frost } = this;
    const gold = p.starT > 0 ? 1 : over * 0.5;
    state.vignetteColor.setRGB(
      RED.r * red + GOLD.r * gold + FROST.r * frost,
      RED.g * red + GOLD.g * gold + FROST.g * frost,
      RED.b * red + GOLD.b * gold + FROST.b * frost,
    );
    // Stopped time takes the colour out of the world in the same way.
    state.overdrive = Math.max(over, frost);
    state.flash = this.flash * this.flash * (this.softFlashes ? 0.25 : 1);
    state.radial = lerp(0, 0.85, this.warp);
    state.aberration = 0.0032 + this.aberration * 0.022 + this.warp * 0.012;
    state.vignette = 0.5 + over * 0.2;
  }

  dispose(): void {
    this.removeBoss();
    this.stage.scene.remove(
      this.gates.group,
      this.glass.quads.mesh,
      this.friends.group,
      this.bolts.mesh,
      this.fires.mesh,
      this.suns.group,
      this.dust.mesh,
      this.scenery.group,
      this.flames.mesh,
      this.shields.mesh,
      this.shots.group,
      this.beams.group,
      this.nova.group,
      this.rocks.group,
      this.enemies.group,
      this.pickups.group,
    );
    if (this.player) this.stage.scene.remove(this.player.group);
    this.player?.dispose();
    this.fx.dispose();
    this.dust.dispose();
    this.scenery.dispose();
    this.flames.dispose();
    this.shields.dispose();
    this.shots.dispose();
    this.beams.dispose();
    this.nova.dispose();
    this.rocks.dispose();
    this.enemies.dispose();
    this.pickups.dispose();
    this.gates.dispose();
    this.glass.dispose();
    this.friends.dispose();
    this.bolts.dispose();
    this.fires.dispose();
    this.suns.dispose();
  }
}
