import { Vector2, Vector3 } from 'three';
import { Sound } from '@/audio/sound';
import { clamp } from '@/core/math';
import { FramePacer, GpuTimer } from '@/render/adaptive';
import { createPose, type Pose } from '@/render/cameraRig';
import { GameView } from '@/render/gameView';
import { gpuName, guessQuality } from '@/render/gpu';
import { QUALITIES, type QualityDef, type QualityId } from '@/render/quality';
import { Stage } from '@/render/stage';
import { warmUp } from '@/render/warmUp';
import type { SectorId } from '@/sim/types';
import { Input } from './input';
import type { GameScene } from './scene';
import { settings, type Settings } from './settings';

/** Runs the whole picture: owns the stage, draws the current scene and keeps the frame rate steady. */
export class Engine {
  readonly stage: Stage;
  readonly input: Input;
  readonly sound = new Sound();
  readonly pacer = new FramePacer();
  readonly gpu: string;
  view: GameView;
  scene: GameScene | null = null;
  quality: QualityDef;
  /** Called after every frame. The HUD moves its bars here instead of asking React to draw. */
  readonly afterFrame = new Set<(dt: number) => void>();
  /** Called when the graphics card was reset and the picture is gone. */
  onLost: () => void = () => {};
  /** Resolves as soon as the browser gives the graphics card back. Normally that is the case already. */
  card: Promise<void> = Promise.resolve();

  private readonly timer: GpuTimer;
  private readonly offSettings: () => void;
  private ghost: HTMLCanvasElement | null = null;
  private raf = 0;
  private last = 0;
  private applied: Settings;
  /** How often the graphics card was reset. */
  private losses = 0;
  /** What the player saw before the picture was gone. */
  private kept: { place: SectorId | null; sunFree: number } | null = null;
  /** No picture until everything is prepared again. */
  private away = false;
  private preparing: Promise<void> | null = null;

  constructor(readonly canvas: HTMLCanvasElement) {
    const options = settings.get();
    this.applied = options;
    // The name of the card is needed before the stage is built, so ask a tiny context of our own.
    const small = document.createElement('canvas');
    let reason = 'WebGL 2 is not available';
    small.addEventListener('webglcontextcreationerror', (e) => {
      reason = (e as WebGLContextEvent).statusMessage || reason;
    });
    const probe = small.getContext('webgl2');
    if (!probe) throw new Error(reason);
    this.gpu = gpuName(probe);
    probe.getExtension('WEBGL_lose_context')?.loseContext();

    this.quality = this.pickQuality(options.quality);
    this.stage = new Stage(canvas, this.quality);
    this.view = new GameView(this.stage, this.quality);
    this.input = new Input(canvas);
    this.timer = new GpuTimer(this.stage.renderer.getContext() as WebGL2RenderingContext);
    this.applyToView(options);
    this.applyToPacer(options);
    this.resize();
    window.addEventListener('resize', this.resize);
    canvas.addEventListener('webglcontextlost', this.lose);
    this.offSettings = settings.subscribe(this.onSettings);
  }

  private pickQuality(id: QualityId | 'auto'): QualityDef {
    return QUALITIES[id === 'auto' ? guessQuality(this.gpu, matchMedia('(pointer: coarse)').matches) : id];
  }

  /** Prepares all shaders and pictures. `report` gets the progress from 0 to 1. */
  prepare(report: (done: number) => void): Promise<void> {
    this.preparing ??= this.prepareAll(report).finally(() => (this.preparing = null));
    return this.preparing;
  }

  /** Begins again if the graphics card is reset in the meantime. */
  private async prepareAll(report: (done: number) => void): Promise<void> {
    for (let losses = -1; losses !== this.losses;) {
      await this.card;
      losses = this.losses;
      try {
        await warmUp(this.stage, this.view, report);
      } catch (error) {
        // Without the card everything fails, but the browser tells about the reset a moment later.
        await new Promise((done) => setTimeout(done, 200));
        if (losses === this.losses) throw error;
      }
    }
  }

  // ---------------------------------------------------------------- when the graphics card is reset

  /**
   * The browser takes the graphics card away after a driver update, when a laptop wakes up, or when a phone
   * needs the memory for another app. It comes back by itself, but with an empty memory.
   */
  private readonly lose = (): void => {
    this.losses++;
    if (!this.away) this.kept = { place: this.view.place, sunFree: this.stage.sunFree };
    this.away = true;
    this.card = new Promise((done) =>
      this.canvas.addEventListener('webglcontextrestored', () => done(), { once: true }),
    );
    this.onLost();
  };

  /** Prepares everything again and shows the same picture as before. */
  async recover(report: (done: number) => void): Promise<void> {
    await this.prepare(report);
    if (!this.away) return;
    this.away = false;
    this.timer.reset();
    this.pacer.reset();
    this.resize();
    this.attachAgain(this.kept?.place ?? null, this.kept?.sunFree);
    this.drawNow();
  }

  /** Connects the view with the scene again. It may show another place than the one the scene began with. */
  private attachAgain(place: SectorId | null, sunFree?: number): void {
    const { scene } = this;
    if (!scene) return;
    this.setUp(scene);
    this.view.attach(scene.world, place ?? scene.sector, scene.sky, sunFree ?? scene.sunFree);
  }

  start(): void {
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
  }

  dispose(): void {
    this.stop();
    this.offSettings();
    window.removeEventListener('resize', this.resize);
    this.canvas.removeEventListener('webglcontextlost', this.lose);
    this.input.dispose();
    this.view.dispose();
    this.stage.dispose();
  }

  // ---------------------------------------------------------------- scenes

  /** Switches to another scene. Do this behind the closed cover, because it takes a few frames. */
  show(scene: GameScene): void {
    const { stage } = this;
    this.scene?.leave?.();
    if (this.scene?.props) stage.scene.remove(this.scene.props);
    this.scene = scene;
    this.kept = null;
    if (scene.props) stage.scene.add(scene.props);
    this.view.attach(scene.world, scene.sector, scene.sky, scene.sunFree);
    this.pacer.skip();
  }

  /** Copies what the scene wants to look like. */
  private setUp(scene: GameScene): void {
    const { view, stage } = this;
    view.rig.pose = scene.pose;
    view.cruise = scene.cruise ?? 1;
    stage.daylight = scene.daylight ?? 1;
    if (scene.starlight !== undefined) stage.starlight = scene.starlight;
    if (scene.sunFree !== undefined) stage.sunFree = scene.sunFree;
    const { lamp } = scene;
    if (lamp) view.fx.lights.hold(lamp.at[0], lamp.at[1], lamp.at[2], lamp.color, lamp.power, lamp.reach);
  }

  /** Draws the scene without waiting for the next frame, so nothing is compiled in view of the player. */
  drawNow(): void {
    const { scene } = this;
    if (!scene) return;
    this.setUp(scene);
    this.view.update(scene.world, scene.alpha, 1 / 60, 1 / 60);
    this.stage.render();
    this.last = performance.now();
    this.pacer.skip();
  }

  /** Changes something big, like the sky, and fades from the old picture to the new one. */
  blend(change: () => void, ms = 650): void {
    const { canvas, stage } = this;
    this.ghost?.remove();
    const ghost = document.createElement('canvas');
    ghost.id = 'ghost';
    ghost.width = Math.min(1600, canvas.width);
    ghost.height = Math.round((ghost.width * canvas.height) / canvas.width);
    // The browser clears the canvas after every frame, so the copy must follow directly after drawing.
    stage.render();
    ghost.getContext('2d')?.drawImage(canvas, 0, 0, ghost.width, ghost.height);
    canvas.after(ghost);
    this.ghost = ghost;
    change();
    this.drawNow();
    const fade = ghost.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: ms,
      easing: 'ease-in-out',
      fill: 'forwards',
    });
    fade.onfinish = () => ghost.remove();
  }

  /** Draws the scene once in a high resolution and returns it as a PNG file. */
  snapshot(width = 3840): Promise<Blob | null> {
    const { stage, canvas } = this;
    stage.resize(window.innerWidth, window.innerHeight, 1);
    const scale = clamp(width / canvas.width, 1, 4);
    stage.resize(window.innerWidth, window.innerHeight, scale);
    this.drawNow();
    // The browser clears the canvas after every frame, so the copy must follow directly after drawing.
    const file = new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
    this.resize();
    this.drawNow();
    return file;
  }

  private readonly tick = (now: number): void => {
    this.raf = requestAnimationFrame(this.tick);
    if (this.away || !this.pacer.ready(now)) return;
    const since = now - this.last;
    this.last = now;
    const realDt = clamp(since / 1000, 0, 0.1);
    const { scene, view, stage } = this;
    if (!scene) return;

    if (!this.input.flying) this.input.pollMenu(realDt);
    const events = scene.frame(realDt);
    // The end of a flight can switch to another scene, so look again.
    if (this.scene !== scene) return;
    this.setUp(scene);
    view.handle(events, scene.world);
    this.sound.handle(events, scene.world);
    view.update(scene.world, scene.alpha, scene.dt, realDt);
    this.sound.update(scene.world, realDt, { paused: scene.paused ?? false, timeScale: scene.timeScale ?? 1 });

    this.timer.begin();
    stage.render();
    this.timer.end();
    for (const f of this.afterFrame) f(realDt);

    if (this.pacer.drawn(this.timer.read())) this.resize();
  };

  // ---------------------------------------------------------------- settings

  private readonly resize = (): void => {
    this.stage.resize(window.innerWidth, window.innerHeight, this.pacer.enabled ? this.pacer.scale : 1);
  };

  private readonly onSettings = (): void => {
    const next = settings.get();
    const before = this.applied;
    this.applied = next;
    this.applyToView(next);
    if (next.quality !== before.quality) this.setQuality(this.pickQuality(next.quality));
    else if (next.camera !== before.camera) this.refreshSky();
    if (next.adaptive !== before.adaptive || next.saver !== before.saver) {
      this.pacer.reset();
      this.applyToPacer(next);
      this.resize();
    }
  };

  private applyToView(s: Settings): void {
    const { view } = this;
    this.sound.player.setVolumes(s.master, s.music, s.sfx);
    view.cameraMode = s.camera;
    view.rig.shakeScale = s.shake;
    view.softFlashes = s.softFlashes;
    view.clearShots = s.clearShots;
  }

  private applyToPacer(s: Settings): void {
    this.pacer.enabled = s.adaptive;
    this.pacer.saver = s.saver;
  }

  /** The sky is painted for one camera angle. */
  private refreshSky(): void {
    const { scene, view } = this;
    if (scene) view.setSector(view.place ?? scene.sector, scene.sky);
  }

  /** Another quality means other models, lights and shaders, so the view is built again. */
  private setQuality(quality: QualityDef): void {
    if (quality.id === this.quality.id) return;
    this.quality = quality;
    const { place } = this.view;
    this.view.dispose();
    this.stage.setQuality(quality);
    this.view = new GameView(this.stage, quality);
    this.view.fx.bake();
    this.applyToView(settings.get());
    this.pacer.reset();
    this.resize();
    this.attachAgain(place, this.stage.sunFree);
  }
}

// ---------------------------------------------------------------- photo mode

/** Lets the player fly a free camera around a frozen fight. */
export class PhotoCamera {
  readonly pose: Pose = createPose();
  private yaw = 0;
  private pitch = 0.5;
  private dist = 22;
  private readonly at = new Vector3();
  private readonly move = new Vector2();

  constructor(engine: Engine) {
    // Starts where the game camera is right now.
    const { camera } = engine.stage;
    const forward = new Vector3();
    camera.getWorldDirection(forward);
    this.at.copy(camera.position).addScaledVector(forward, this.dist);
    this.yaw = Math.atan2(-forward.x, -forward.z);
    this.pitch = Math.asin(clamp(-forward.y, -0.99, 0.99));
    this.pose.fov = camera.fov;
    this.update();
  }

  get fov(): number {
    return this.pose.fov;
  }

  set fov(v: number) {
    this.pose.fov = clamp(v, 12, 90);
    this.update();
  }

  set roll(v: number) {
    this.pose.roll = v;
  }

  get roll(): number {
    return this.pose.roll;
  }

  turn(dx: number, dy: number): void {
    this.yaw -= dx * 0.005;
    this.pitch = clamp(this.pitch + dy * 0.004, -0.5, 1.5);
    this.update();
  }

  pan(dx: number, dy: number): void {
    const k = this.dist * 0.0014;
    this.move.set(-dx * k, -dy * k).rotateAround(ORIGIN, -this.yaw);
    this.at.x = clamp(this.at.x + this.move.x, -40, 40);
    this.at.z = clamp(this.at.z + this.move.y, -70, 25);
    this.update();
  }

  zoom(steps: number): void {
    this.dist = clamp(this.dist * 1.1 ** steps, 3, 70);
    this.update();
  }

  private update(): void {
    const { pose, at, yaw, pitch, dist } = this;
    const flat = Math.cos(pitch) * dist;
    pose.pos.set(at.x + Math.sin(yaw) * flat, at.y + Math.sin(pitch) * dist, at.z + Math.cos(yaw) * flat);
    pose.look.copy(at);
  }
}

const ORIGIN = new Vector2();
