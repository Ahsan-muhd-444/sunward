import { SECTOR_ORDER } from '@/content/sectors';
import { LETTERS, type ChoiceId } from '@/content/story';
import type { Checkpoint, DifficultyId, SectorId, ShipId, WeaponId } from '@/sim/types';
import type { AchievementId } from './achievements';
import { EndingScene, filmAfter, type FilmId } from './ending';
import { Engine, PhotoCamera } from './engine';
import { fillScreen } from './fullScreen';
import { dailyFor, dayOf, type DailyFlight } from './daily';
import { DemoScene, HangarScene } from './menuScenes';
import { choose, keepCheckpoint, nextSector, profile, resumeFor, skyFor, type Profile } from './profile';
import { letterAfter } from './letters';
import { wholeRoad } from './road';
import { award, settle, type RunResult } from './results';
import type { RunSetup } from './runSetup';
import { Session } from './session';
import { settings } from './settings';
import { Store } from './store';

export type Screen = 'loading' | 'title' | 'map' | 'hangar' | 'records' | 'run' | 'results' | 'letter' | 'ending';
export type Overlay = 'pause' | 'settings' | 'help' | 'photo';

export interface AppState {
  screen: Screen;
  /** Windows on top of the screen. The last one is in front. */
  overlays: readonly Overlay[];
  /** The black disc covers the picture while the scene changes. */
  covered: boolean;
  /** Loading progress from 0 to 1. */
  progress: number;
  /** Everything is loaded, the game waits for the first key or click. */
  ready: boolean;
  /** All screens are being shown behind the cover, so the browser gets to know them. */
  rehearsing: boolean;
  /** The graphics card was reset. The picture is gone until everything is prepared again. */
  lost: boolean;
  /** Why the game cannot go on: no WebGL, no graphics card after a reset, or the browser blocks both. */
  problem: 'webgl' | 'lost' | 'blocked' | null;
  /** Choice on the star chart. */
  sector: SectorId;
  endless: boolean;
  /** Ship on the hangar stage. It may be one that is not owned yet. */
  viewing: ShipId;
  /** Which part of the workshop is open. */
  bench: 'upgrades' | 'road';
  /** The gate on the power road that is being changed. */
  station: { sector: SectorId; index: number } | null;
  result: RunResult | null;
  /** The letter that is open. */
  letter: SectorId | null;
  /** Achievements that wait to be shown. */
  awards: readonly AchievementId[];
}

const newSeed = (): number => (Math.random() * 2 ** 31) | 0;
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const nextFrame = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => done()));
/** Waits too, but only counts the time in which the browser draws pictures. In a hidden tab it does not. */
const watched = async (ms: number): Promise<void> => {
  let last = performance.now();
  for (let seen = 0; seen < ms;) {
    await nextFrame();
    const now = performance.now();
    seen += Math.min(1000, now - last);
    last = now;
  }
};

/** How long the player waits for a lost picture before the game suggests to reload the page, in milliseconds. */
const PATIENCE = 8000;

/** How long the cover needs to close, in milliseconds. The style sheet uses the same number. */
export const COVER_TIME = 420;

/** Moves the player through the game: title, star chart, flight, result and back. */
export class App {
  readonly state = new Store<AppState>({
    screen: 'loading',
    overlays: [],
    covered: false,
    progress: 0,
    ready: false,
    rehearsing: false,
    lost: false,
    problem: null,
    sector: nextSector(profile.get()),
    endless: false,
    viewing: profile.get().ship,
    bench: 'upgrades',
    station: null,
    result: null,
    letter: null,
    awards: [],
  });
  engine: Engine | null = null;
  session: Session | null = null;
  hangar: HangarScene | null = null;
  photo: PhotoCamera | null = null;
  /** Called with the part of the screens that have been shown, from 0 to 1, see `rehearse`. */
  rehearsed: (part: number) => void = () => {};
  private demo: DemoScene | null = null;
  private busy = false;

  /** Builds the engine and prepares everything, while the loading screen is up. */
  async boot(canvas: HTMLCanvasElement): Promise<void> {
    if (this.engine) return;
    try {
      this.engine = new Engine(canvas);
    } catch (error) {
      console.error(error);
      // After two resets in a short time Chrome refuses 3D graphics to all pages for two minutes.
      this.state.set({ problem: /blocked/.test(String(error)) ? 'blocked' : 'webgl' });
      return;
    }
    const { engine } = this;
    engine.input.onAction = this.onAction;
    engine.onLost = () => void this.recover();
    await Promise.all([
      document.fonts.load('800 40px "Big Shoulders Variable"'),
      document.fonts.load('16px "B612"'),
    ]).catch(() => undefined);
    engine.view.fx.popups.refreshFont();

    // Sounds, shaders and screens are prepared at the same time. The browser does most of it on other threads.
    const { player } = engine.sound;
    const parts = { sounds: 0, shaders: 0, screens: 0 };
    const report = (part: keyof typeof parts, done: number): void => {
      parts[part] = done;
      this.state.set({ progress: parts.sounds * 0.25 + parts.shaders * 0.4 + parts.screens * 0.35 });
    };
    const sound = player.load((done) => report('sounds', done)).then(() => player.prepare());
    const screens = this.rehearse((done) => report('screens', done));
    await engine.prepare((done) => report('shaders', done));
    this.openDemo();
    engine.drawNow();
    engine.start();
    // Nothing of this may ever keep the player waiting for long.
    await Promise.race([Promise.all([sound, screens]), watched(6000)]);
    this.state.set({ progress: 1, ready: true, rehearsing: false });
    addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', () => {
      this.onBlur();
      engine.sound.player.sleep(document.hidden);
    });
  }

  /**
   * Shows all screens once behind the cover, see Rehearsal.tsx. It takes a few seconds on the first visit.
   * After that the browser remembers most of what it has prepared, and it takes one.
   */
  private rehearse(onProgress: (part: number) => void): Promise<void> {
    this.state.set({ rehearsing: true });
    return new Promise((done) => {
      this.rehearsed = (part) => {
        onProgress(part);
        if (part >= 1) done();
      };
    });
  }

  /** The graphics card was reset. Nothing goes on until the picture is back. */
  private async recover(): Promise<void> {
    const { engine, state } = this;
    if (!engine) return;
    const { player } = engine.sound;
    this.pause();
    player.sleep(true);
    state.set({ lost: true, progress: 0 });
    const late = setTimeout(() => state.set({ problem: 'lost' }), PATIENCE);
    await engine.card;
    clearTimeout(late);
    state.set({ problem: null });
    await engine.recover((progress) => state.set({ progress }));
    state.set({ lost: false });
    player.sleep(document.hidden);
  }

  /** The first key or click. Browsers only allow sound after it. */
  enter(): void {
    if (!this.state.get().ready || this.state.get().screen !== 'loading') return;
    void this.engine?.sound.start();
    fillScreen();
    this.show('title');
  }

  // ---------------------------------------------------------------- moving between screens

  /** Closes the cover, runs `change` behind it and opens it again. */
  private async behindCover(change: () => void): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.state.set({ covered: true });
    await wait(COVER_TIME);
    change();
    this.engine?.drawNow();
    await nextFrame();
    await nextFrame();
    this.state.set({ covered: false });
    this.busy = false;
  }

  private show(screen: Screen, patch: Partial<AppState> = {}): void {
    this.state.set({ screen, overlays: [], station: null, ...patch });
    this.setFlying(screen === 'run');
    this.engine?.sound.setScene(
      screen === 'run'
        ? 'flight'
        : screen === 'records' || screen === 'loading'
          ? 'map'
          : screen === 'letter'
            ? 'results'
            : screen,
      this.session?.sector,
    );
    if (this.demo) this.demo.asideTarget = screen === 'title' ? 0 : 1;
  }

  private setFlying(on: boolean): void {
    if (this.engine) this.engine.input.flying = on;
  }

  private openDemo(sector?: SectorId): void {
    const p = profile.get();
    this.session = null;
    this.hangar = null;
    const place = sector ?? demoSector(p);
    this.demo = new DemoScene(place, p.ship, p.weapons[p.ship], skyFor(p, place), wholeRoad(p));
    this.engine?.show(this.demo);
  }

  openTitle(): void {
    if (this.demo) this.show('title');
    else {
      void this.behindCover(() => {
        this.openDemo();
        this.show('title');
      });
    }
  }

  openMap(): void {
    if (this.engine && this.demo) {
      const { sector } = this.state.get();
      if (this.engine.view.place !== sector) this.look(sector);
      this.show('map');
    } else {
      void this.behindCover(() => {
        this.openDemo(this.state.get().sector);
        this.show('map');
      });
    }
  }

  /** The sky behind the menu blends over to another place. */
  private look(sector: SectorId): void {
    const { engine, demo } = this;
    if (!engine || !demo) return;
    engine.blend(() => {
      demo.shine(skyFor(profile.get(), sector));
      engine.view.setSector(sector, demo.sky);
    });
  }

  openRecords(): void {
    this.show('records');
  }

  openHangar(): void {
    void this.behindCover(() => {
      const p = profile.get();
      this.demo = null;
      this.session = null;
      const { sector } = this.state.get();
      this.hangar = new HangarScene(sector, p.ship, p.weapons[p.ship], skyFor(p, sector), wholeRoad(p));
      this.engine?.show(this.hangar);
      this.show('hangar', { viewing: p.ship });
    });
  }

  /** Puts another ship on the hangar stage. */
  viewShip(ship: ShipId, weapon?: WeaponId): void {
    const { hangar, engine } = this;
    if (!hangar || !engine) return;
    const p = profile.get();
    const gun = weapon ?? p.weapons[ship];
    this.hangar = new HangarScene(hangar.sector, ship, gun, hangar, wholeRoad(p), hangar);
    engine.show(this.hangar);
    this.state.set({ viewing: ship });
  }

  /** The ship on the hangar stage puts on what the player has just changed. */
  dress(): void {
    const { hangar } = this;
    const p = profile.get();
    hangar?.dress(p.weapons[hangar.ship], wholeRoad(p));
  }

  openOverlay(id: Overlay): void {
    this.state.set({ overlays: [...this.state.get().overlays.filter((o) => o !== id), id] });
  }

  closeOverlay(): void {
    const { overlays } = this.state.get();
    const top = overlays[overlays.length - 1];
    if (top === 'pause') this.resume();
    else if (top === 'photo') this.leavePhoto();
    else this.state.set({ overlays: overlays.slice(0, -1) });
  }

  /** Chooses a sector on the star chart. The sky behind the chart changes with it. */
  choose(sector: SectorId, endless = false): void {
    const before = this.state.get();
    if (before.sector === sector && before.endless === endless) return;
    this.state.set({ sector, endless });
    if (before.screen === 'map') this.look(sector);
  }

  /** Escape, or B on a gamepad: one step back, wherever the player is. */
  back(): void {
    const { screen, overlays, covered, lost, station } = this.state.get();
    if (covered || lost) return;
    if (overlays.length > 0) this.closeOverlay();
    else if (station) this.state.set({ station: null });
    else if (screen === 'map' || screen === 'records') this.openTitle();
    else if (screen === 'hangar') this.openMap();
    else if (screen === 'results') this.openMap();
    else if (screen === 'ending') this.finishEnding();
    else if (screen === 'letter') this.closeLetter();
  }

  // ---------------------------------------------------------------- flying

  launch(setup?: Partial<RunSetup>): void {
    fillScreen();
    const { sector, endless } = this.state.get();
    const full: RunSetup = {
      mode: endless ? 'endless' : 'sector',
      sector,
      difficulty: profile.get().difficulty,
      seed: newSeed(),
      ...setup,
    };
    void this.behindCover(() => {
      const { engine } = this;
      if (!engine) return;
      this.demo = null;
      this.hangar = null;
      this.session = new Session(full, profile.get(), engine.input, engine.stage.camera, {
        award: this.award,
        end: this.onEnd,
        learned: (ids) => profile.set({ learned: [...new Set([...profile.get().learned, ...ids])] }),
        saved: (from) => !full.daily && profile.set(keepCheckpoint(profile.get(), full.sector, full.difficulty, from)),
        travel: (to) => {
          engine.view.jumpTo(to);
          engine.sound.travel(to);
        },
      });
      engine.show(this.session);
      this.show('run', { sector: full.sector, endless: full.mode === 'endless', result: null });
    });
  }

  /** The same flight once more, from the start. */
  restart(): void {
    this.fly({ again: false });
  }

  /** Goes on from the last checkpoint, or from the start if there is none. */
  retry(difficulty?: DifficultyId): void {
    if (difficulty) profile.set({ difficulty });
    this.fly({ again: true, ...(difficulty && { difficulty }) });
  }

  /** The checkpoint of the flight that is going on. */
  get checkpoint(): Checkpoint | null {
    const setup = this.session?.setup;
    return setup?.mode === 'sector' && !setup.daily ? resumeFor(profile.get(), setup.sector, setup.difficulty) : null;
  }

  private fly(change: Partial<RunSetup>): void {
    const { session } = this;
    if (!session) return;
    const { setup } = session;
    this.launch({ ...setup, school: false, seed: setup.daily ? setup.seed : newSeed(), ...change });
  }

  /** What flies today. Null until the first level is won. */
  get daily(): DailyFlight | null {
    return dailyFor(profile.get(), dayOf(new Date()));
  }

  launchDaily(): void {
    const { daily } = this;
    if (daily)
      this.launch({ mode: 'sector', sector: daily.sector, seed: daily.seed, twist: daily.twist, daily: daily.day });
  }

  pause(): void {
    const { session, state } = this;
    if (!session || session.paused || state.get().screen !== 'run' || session.world.finished) return;
    session.pause();
    this.setFlying(false);
    this.openOverlay('pause');
  }

  resume(): void {
    fillScreen();
    this.state.set({ overlays: [] });
    this.setFlying(true);
    this.session?.resume();
  }

  /** For somebody who has flown before: the flight school ends, and the first level goes on without it. */
  skipLessons(): void {
    this.session?.skipLessons();
    this.resume();
  }

  /** Gives up the flight. The salvage that was collected stays. */
  abandon(): void {
    const { session } = this;
    if (!session) return;
    profile.set(settle(profile.get(), session.world, session.watcher, false, Date.now(), session.setup.daily).profile);
    this.openMap();
  }

  private readonly onEnd = (cleared: boolean): void => {
    const { session } = this;
    if (!session) return;
    const w = session.world;
    const { profile: after, result } = settle(
      profile.get(),
      w,
      session.watcher,
      cleared,
      Date.now(),
      session.setup.daily,
    );
    profile.set(after);
    if (cleared && result.rank) session.watcher.cleared(w, result.sector, result.rank.rank, profile.get());
    this.setFlying(false);
    const next = cleared && !result.daily ? SECTOR_ORDER[SECTOR_ORDER.indexOf(result.sector) + 1] : undefined;
    this.state.set({ overlays: [], result, sector: next ?? result.sector });
    // The film about the sun comes first. The last letter asks how the last film shall end.
    const letter = letterAfter(result);
    if (letter && !(result.finale && result.sector === 'corona')) this.showLetter(letter);
    else if (result.finale) this.playFinale();
    else this.showResults();
  };

  private playFinale(): void {
    const { result } = this.state.get();
    if (result) this.engine?.blend(() => this.showEnding(filmAfter(result.sector, profile.get().choices)), 1500);
  }

  private showResults(): void {
    this.engine?.sound.setScene('results');
    this.state.set({ screen: 'results', letter: null });
  }

  // ---------------------------------------------------------------- letters from home

  private showLetter(letter: SectorId): void {
    this.engine?.sound.setScene('results');
    this.state.set({ screen: 'letter', letter });
  }

  /** Reads a letter again, from the star chart. */
  openLetter(sector: SectorId): void {
    this.state.set({ result: null });
    this.showLetter(sector);
  }

  /** Goes on after a letter. One that asks something waits for the answer. */
  closeLetter(): void {
    const { letter, result } = this.state.get();
    if (!letter) return;
    const { choice } = LETTERS[letter];
    if (!result) {
      this.openMap();
      return;
    }
    if (choice && !profile.get().choices[choice]) return;
    if (result.finale && letter === 'horizon') this.playFinale();
    else this.showResults();
  }

  /** The answer to the question in a letter. */
  decide(id: ChoiceId, option: string): void {
    profile.set(choose(profile.get(), id, option));
    this.closeLetter();
  }

  // ---------------------------------------------------------------- the two films

  /** Watches an ending again, from the star chart. */
  openEnding(film: FilmId = 'sun'): void {
    this.state.set({ result: null });
    void this.behindCover(() => this.showEnding(film));
  }

  private showEnding(film: FilmId): void {
    const { engine } = this;
    if (!engine) return;
    const p = profile.get();
    this.demo = null;
    this.hangar = null;
    this.session = null;
    const scene = new EndingScene(film, p.ship, p.weapons[p.ship], {
      cut: (change) => engine.blend(change, 1000),
      place: (sector, sky) => engine.view.setSector(sector, sky),
      play: (id, options) => engine.sound.player.play(id, options),
      aspect: () => engine.stage.width / engine.stage.height,
    });
    engine.show(scene);
    this.show('ending');
  }

  /** The film is over, or the player has seen enough. */
  finishEnding(): void {
    const { result } = this.state.get();
    if (!result) this.openMap();
    else if (result.sector === 'corona' && letterAfter(result)) this.showLetter('corona');
    else this.showResults();
  }

  /** Hands out an achievement, once. */
  readonly award = (id: AchievementId): void => {
    const patch = award(profile.get(), id, Date.now());
    if (!patch) return;
    profile.set(patch);
    this.state.set({ awards: [...this.state.get().awards, id] });
  };

  awardSeen(): void {
    this.state.set({ awards: this.state.get().awards.slice(1) });
  }

  // ---------------------------------------------------------------- photo mode

  openPhoto(): void {
    const { engine, session } = this;
    if (!engine || !session) return;
    this.photo = new PhotoCamera(engine);
    session.pose = this.photo.pose;
    this.openOverlay('photo');
  }

  /** Takes a picture of the frozen scene and returns it for saving. */
  async takePhoto(): Promise<Blob | null> {
    if (!this.engine || !this.photo) return null;
    const file = await this.engine.snapshot();
    if (file) this.award('photo');
    return file;
  }

  private leavePhoto(): void {
    if (this.session) this.session.pose = null;
    this.photo = null;
    this.state.set({ overlays: this.state.get().overlays.filter((o) => o !== 'photo') });
  }

  // ---------------------------------------------------------------- keys and focus

  private readonly onAction = (action: 'camera' | 'pause'): void => {
    if (this.state.get().lost) return;
    if (action === 'camera') {
      const order = ['cinematic', 'arcade', 'chase'] as const;
      settings.set({ camera: order[(order.indexOf(settings.get().camera) + 1) % order.length]! });
    } else if (this.state.get().overlays.length > 0) this.closeOverlay();
    else this.pause();
  };

  private readonly onBlur = (): void => {
    if (document.hidden || !document.hasFocus()) this.pause();
  };
}

/** The title shows the place the player has reached. In the end that is the free sun, under all the stars. */
const demoSector = (p: Profile): SectorId => (p.starsBack ? 'corona' : nextSector(p));

export const app = new App();
