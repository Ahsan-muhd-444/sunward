import {
  Group,
  Mesh,
  MeshBasicMaterial,
  ShaderMaterial,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { buildStats } from '@/content/ships';
import { smoothstep } from '@/core/math';
import { startBoss } from '@/sim/boss';
import { Bot, idleInput } from '@/sim/bot';
import { createRun } from '@/sim/run';
import { BOSS_INTRO_TIME, STEP } from '@/sim/config';
import type { BossId, GameMode, SectorId, ShipId, WeaponId } from '@/sim/types';
import { World } from '@/sim/world';
import { createBossView } from '@/render/views/bossView';
import { GameView } from '@/render/gameView';
import type { CameraMode } from '@/render/cameraRig';
import { LOOKS } from '@/render/backdrop/looks';
import { createHullMaterial } from '@/render/materials/hull';
import { ENEMY_ORDER, enemyGeometry } from '@/render/models/enemyShips';
import { moonGeometry, wingmanGeometry } from '@/render/models/friends';
import { gearGeometry, type GearId } from '@/render/models/gear';
import { droneGeometry, shipModel } from '@/render/models/playerShips';
import { QUALITIES, type QualityId } from '@/render/quality';
import { Stage } from '@/render/stage';

/**
 * Development tool: draws models and scenes into one contact sheet.
 * `tools/shoot.ts` opens this page and saves the sheets as images.
 */
interface Cell {
  /** Name of a model, or empty for the backdrop alone. Ships can wear parts: `kestrel+wings3+tempo2`. */
  model?: string;
  look?: SectorId;
  yaw?: number;
  pitch?: number;
  dist?: number;
  fov?: number;
  /** In-game camera instead of a turntable. */
  game?: boolean;
  time?: number;
  fx?: [number, number, number, number];
  /** Camera angle the sky is composed for, in degrees. */
  skyPitch?: number;
  /** Black background, for portraits. */
  dark?: boolean;
  /** Only the sun and its shell: how much is closed and how much is broken off. */
  sun?: { closed: number; broken: number };
  /** Hides sky and stars, and leaves only planets and marvels. */
  alone?: boolean;
  /** The picture has no corners. It ends in a soft circle. */
  round?: boolean;
  /** How far the sun or the black hole is set free, 0..1. */
  free?: number;
  /** 0 without stars, 1 normal, 2 with all that have come back. */
  stars?: number;
  /** 1 is the dimmed background of a fight. */
  calm?: number;
  /** Shows a boss in its fight pose. */
  boss?: BossId;
  open?: number;
  /** More about its pose: how angry it is, how far it has charged, which parts are gone and which are there early. */
  rage?: number;
  charge?: number;
  gone?: string[];
  here?: string[];
  /** Seconds that the fight has been going on. Decides where a boss looks and how far its ring has turned. */
  after?: number;
  ship?: ShipId;
  /** Lets the autopilot play a real run and takes the picture at `t` seconds. */
  play?: Play;
}

interface Play {
  t: number;
  /** Wait for this phase or event before the clock of `t` starts. */
  after?: string;
  sector?: SectorId;
  mode?: GameMode;
  ship?: ShipId;
  weapon?: WeaponId;
  level?: number;
  drones?: number;
  missiles?: number;
  seed?: number;
  camera?: CameraMode;
  overdrive?: boolean;
  skill?: number;
  /** Skips straight to the boss of the sector. */
  skipTo?: BossId;
}

const canvas = document.createElement('canvas');
const params = new URLSearchParams(location.search);
const stage = new Stage(canvas, QUALITIES[(params.get('quality') as QualityId) ?? 'high']);
const hull = createHullMaterial({ panelScale: 2.6 });

const geometries: Record<string, () => BufferGeometry> = {
  kestrel: () => shipModel('kestrel').geometry,
  mistral: () => shipModel('mistral').geometry,
  bastion: () => shipModel('bastion').geometry,
  drone: droneGeometry,
  wingman: wingmanGeometry,
  moon: moonGeometry,
  ...Object.fromEntries(ENEMY_ORDER.map((id) => [id, () => enemyGeometry(id)])),
};
const built = new Map<string, Object3D>();
const object = (name: string): Object3D => {
  let o = built.get(name);
  if (!o) {
    const [base, ...parts] = name.split('+');
    const make = geometries[base!];
    if (!make) throw new Error(`Unknown model ${name}`);
    const list = [
      make(),
      ...parts.map((part) => gearGeometry(base as ShipId, part.slice(0, -1) as GearId, Number(part.at(-1)))),
    ];
    o = new Group();
    for (const geometry of list) {
      if (!geometry) continue;
      const mesh = new Mesh(geometry, hull);
      mesh.castShadow = mesh.receiveShadow = true;
      o.add(mesh);
    }
    built.set(name, o);
  }
  return o;
};

const boss = (id: BossId, cell: Cell): Object3D => {
  const open = cell.open ?? 0;
  const { rage = 0, charge = 0, gone = [], here = [], after = 0.4, ship = 'kestrel', time = 3 } = cell;
  const key = `boss:${id}:${JSON.stringify([open, rage, charge, gone, here, after, ship, time, cell.dark])}`;
  let o = built.get(key);
  if (!o) {
    const w = new World({
      seed: 5,
      mode: 'sector',
      sector: 'rime',
      difficulty: 'medium',
      stats: buildStats('kestrel', {}),
    });
    startBoss(w, id);
    const input = idleInput();
    for (let t = 0; t < BOSS_INTRO_TIME + after; t += STEP) w.step(input);
    const b = w.boss!;
    b.open = b.popen = open;
    b.rage = rage;
    for (const p of b.parts) {
      if (gone.some((name) => p.key.startsWith(name))) p.state = 'dead';
      else if (here.some((name) => p.key.startsWith(name))) p.state = 'open';
      if (p.state === 'open') p.charge = charge;
    }
    const view = createBossView(id, ship);
    // Whatever unfolds needs a moment.
    for (let t = 0; t <= 1; t += 0.05) view.update(b, 1, time + t);
    view.group.position.set(-b.x, 0, -b.z);
    // A light in the dust has no edge, so on a clear background the edge of the picture would cut it off.
    if (cell.dark) view.group.getObjectsByProperty('name', 'light').forEach((light) => light.removeFromParent());
    o = view.group;
    built.set(key, o);
  }
  return o;
};

let game: GameView | null = null;

/** Plays without drawing until shortly before the wanted moment. Returns the live run. */
const prepare = (
  o: Play,
  w: number,
  h: number,
  live: number,
): { world: World; view: GameView; bot: Bot; left: number } => {
  if (!game) {
    game = new GameView(stage, QUALITIES[(params.get('quality') as QualityId) ?? 'high']);
    game.fx.bake();
  }
  const view = game;
  for (const x of built.values()) stage.scene.remove(x);
  const stats = buildStats(o.ship ?? 'kestrel', {}, o.weapon);
  if (o.level) stats.startLevel = o.level;
  if (o.missiles) stats.startMissiles = o.missiles;
  const world = createRun({
    seed: o.seed ?? 3,
    mode: o.mode ?? 'sector',
    sector: o.sector ?? 'rime',
    difficulty: 'medium',
    stats,
  });
  if (o.drones) {
    world.player.drones = o.drones;
    world.player.droneT = 999;
  }
  const bot = new Bot(o.skill ?? 0.9);
  view.cameraMode = o.camera ?? 'cinematic';
  view.attach(world);
  stage.resize(w, h, 1);
  let steps = 0;
  if (o.skipTo) {
    world.script.stopAll();
    for (; world.phase === 'intro' && steps < 2000; steps++) world.step(bot.think(world));
    startBoss(world, o.skipTo);
    world.script.start((function* () {})(), 'none');
  }
  let started = !o.after;
  let left = Math.round(o.t / STEP);
  const seen = (e: { t: string }): boolean => e.t === o.after;
  for (; (!started || left > live) && steps < 60 * 400 && !world.finished; steps++) {
    world.step(bot.think(world));
    const events = world.drainEvents();
    if (!started && (world.phase === o.after || events.some(seen))) started = true;
    if (started) left--;
  }
  if (o.overdrive) world.player.overdrive = 1;
  return { world, view, bot, left };
};

/** Draws the last moments in real time and leaves the final frame on the canvas. */
const play = (o: Play, w: number, h: number): void => {
  let { world, view, bot, left } = prepare(o, w, h, 260);
  while (left > 0 && !world.finished) {
    for (let i = 0; i < 2; i++) {
      world.step(bot.think(world));
      left--;
    }
    view.handle(world.drainEvents(), world);
    view.update(world, 1, STEP * 2, STEP * 2);
  }
  stage.render();
};

const draw = (cell: Cell, w: number, h: number): void => {
  if (cell.play) {
    play(cell.play, w, h);
    return;
  }
  if (cell.sun) {
    // Forces the sun to be built again with this shell.
    LOOKS.corona.planets[0]!.shell = cell.sun;
    stage.setLook('rime', 0);
  }
  stage.setLook(cell.look ?? 'rime', cell.skyPitch ?? -40);
  stage.sunFree = cell.free ?? 0;
  stage.starlight = cell.stars ?? 1;
  stage.calm = cell.calm ?? 0;
  stage.far.visible = !cell.dark;
  const others = stage.far.children[0]!.children.filter((c) => c.visible && !(c as { isGroup?: boolean }).isGroup);
  if (cell.sun || cell.alone) for (const o of others) o.visible = false;
  stage.resize(w, h, 1);
  const { camera, scene } = stage;
  for (const o of built.values()) scene.remove(o);
  if (cell.model) {
    const o = object(cell.model);
    scene.add(o);
    hull.fx.set(...(cell.fx ?? [0, 0, 0, 0]));
  }
  if (cell.boss) scene.add(boss(cell.boss, cell));
  camera.fov = cell.fov ?? (cell.game ? 46 : 32);
  if (cell.game) {
    camera.position.set(0, 23, 19.5);
    camera.lookAt(0, 0, -8);
  } else {
    const yaw = ((cell.yaw ?? 30) * Math.PI) / 180;
    const pitch = ((cell.pitch ?? 32) * Math.PI) / 180;
    const d = cell.dist ?? 9;
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d);
    camera.lookAt(new Vector3(0, 0, 0));
  }
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  stage.time = cell.time ?? 10;
  stage.update(1 / 60);
  stage.render();
  for (const o of others) o.visible = true;
};

const sheet = (cells: Cell[], cols: number, w: number, h: number): string => {
  const out = document.querySelector<HTMLCanvasElement>('#sheet')!;
  out.width = cols * w;
  out.height = Math.ceil(cells.length / cols) * h;
  const ctx = out.getContext('2d')!;
  cells.forEach((cell, i) => {
    draw(cell, w, h);
    ctx.drawImage(canvas, (i % cols) * w, Math.floor(i / cols) * h, w, h);
  });
  return out.toDataURL('image/png');
};

const flat = new MeshBasicMaterial({ color: 0xffffff, fog: false });

/** The same surface in plain white. Its holes and torn edges stay. */
const whiteRag = (m: ShaderMaterial): ShaderMaterial => {
  const white = m.clone();
  white.uniforms = m.uniforms;
  white.fragmentShader = m.fragmentShader.replace(/\}\s*$/, 'gl_FragColor = vec4(1.);\n}');
  return white;
};

/** Draws the solid parts of the scene in plain white. */
const drawMask = (): void => {
  const { scene, camera, renderer } = stage;
  const hidden: Object3D[] = [];
  const rags: { mesh: Mesh; material: ShaderMaterial }[] = [];
  scene.traverse((o) => {
    const material = (o as Mesh).material as Material | undefined;
    if (!o.visible || !material) return;
    const rag = material instanceof ShaderMaterial && material.fragmentShader.includes('discard;');
    if (rag && !material.transparent) rags.push({ mesh: o as Mesh, material });
    if (rag || material.transparent) {
      o.visible = false;
      hidden.push(o);
    }
  });
  scene.overrideMaterial = flat;
  renderer.setRenderTarget(null);
  renderer.clear();
  renderer.render(scene, camera);
  scene.overrideMaterial = null;
  for (const { mesh, material } of rags) {
    const white = whiteRag(material);
    white.depthTest = false;
    mesh.material = white;
    mesh.visible = true;
    renderer.render(mesh, camera);
    mesh.material = material;
    white.dispose();
  }
  for (const o of hidden) o.visible = true;
};

const copyOfCanvas = (): CanvasRenderingContext2D => {
  const c = document.createElement('canvas');
  c.width = canvas.width;
  c.height = canvas.height;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(canvas, 0, 0);
  return ctx;
};

/** Scales in steps of at most two, which keeps thin lines clean. */
const shrink = (
  from: HTMLCanvasElement,
  x: number,
  y: number,
  sw: number,
  sh: number,
  w: number,
  h: number,
): HTMLCanvasElement => {
  const out = document.createElement('canvas');
  const half = sw > w * 2.2;
  out.width = Math.round(half ? sw / 2 : w);
  out.height = Math.round(half ? sh / 2 : h);
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(from, x, y, sw, sh, 0, 0, out.width, out.height);
  return half ? shrink(out, 0, 0, out.width, out.height, w, h) : out;
};

/** Takes the corners away, and lets the rest end softly. */
const fadeOut = (c: HTMLCanvasElement): HTMLCanvasElement => {
  const ctx = c.getContext('2d')!;
  const r = c.width / 2;
  const fade = ctx.createRadialGradient(r, r, r * 0.6, r, r, r);
  for (let i = 0; i <= 8; i++) fade.addColorStop(i / 8, `rgb(0 0 0 / ${1 - smoothstep(0, 1, i / 8)})`);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
};

/**
 * One cell as a small WebP picture for the menus.
 * With `dark` the model is cut out, glow included, and made as large as the picture allows.
 */
const picture = (cell: Cell, w: number, h: number, quality: number): string => {
  draw(cell, w * 3, h * 3);
  const ctx = copyOfCanvas();
  if (!cell.dark) {
    const small = shrink(ctx.canvas, 0, 0, w * 3, h * 3, w, h);
    return (cell.round ? fadeOut(small) : small).toDataURL('image/webp', quality);
  }

  drawMask();
  const { width, height } = ctx.canvas;
  const mask = copyOfCanvas().getImageData(0, 0, width, height).data;
  const image = ctx.getImageData(0, 0, width, height);
  const { data } = image;
  let [x0, y0, x1, y1] = [width, height, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    const light = Math.max(data[i]!, data[i + 1]!, data[i + 2]!);
    const a = Math.max(mask[i]!, Math.min(255, Math.max(0, (light - 5) * 1.02)));
    const k = a > 0 ? 255 / a : 0;
    data[i] = Math.min(255, data[i]! * k);
    data[i + 1] = Math.min(255, data[i + 1]! * k);
    data[i + 2] = Math.min(255, data[i + 2]! * k);
    data[i + 3] = a;
    if (a > 26) {
      const x = (i / 4) % width;
      const y = Math.floor(i / 4 / width);
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  ctx.putImageData(image, 0, 0);
  if (x0 === 0 || y0 === 0 || x1 === width - 1 || y1 === height - 1)
    console.warn(`${cell.model ?? cell.boss} touches the edge, move the camera back`);
  const sw = x1 - x0 + 1;
  const sh = y1 - y0 + 1;
  const scale = Math.min(w / sw, h / sh);
  return shrink(ctx.canvas, x0, y0, sw, sh, Math.round(sw * scale), Math.round(sh * scale)).toDataURL(
    'image/webp',
    quality,
  );
};

interface Timing {
  /** Average and slow frames in milliseconds, with the graphics card forced to finish each frame. */
  frame: number;
  p95: number;
  worst: number;
  /** Time that JavaScript needs per frame. */
  script: number;
  calls: number;
  triangles: number;
  shots: number;
  /** Frames that took much longer than the others: number, milliseconds, shader programs so far, events. */
  spikes: string[];
}

/** Measures how long real frames take. */
const bench = (o: Play, w: number, h: number, frames: number): Timing => {
  const { world, view, bot } = prepare(o, w, h, 0);
  const gl = stage.renderer.getContext() as WebGL2RenderingContext;
  const pixel = new Uint8Array(4);
  const times: number[] = [];
  let script = 0;
  let shots = 0;
  const spikes: string[] = [];
  let programs = stage.renderer.info.programs?.length ?? 0;
  for (let i = 0; i < frames + 30; i++) {
    const start = performance.now();
    for (let k = 0; k < 2; k++) world.step(bot.think(world));
    const events = world.drainEvents();
    const names = events.map((e) => e.t).join(' ');
    view.handle(events, world);
    view.update(world, 1, STEP * 2, STEP * 2);
    stage.render();
    const done = performance.now();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    if (i < 30) continue;
    const now = stage.renderer.info.programs?.length ?? 0;
    const took = performance.now() - start;
    if (took > 25)
      spikes.push(
        `#${i} ${took.toFixed(0)}ms (script ${(done - start).toFixed(0)}) +${now - programs} programs [${names}]`,
      );
    programs = now;
    times.push(took);
    script += done - start;
    shots += world.hostile.count + world.friendly.count;
  }
  times.sort((a, b) => a - b);
  const { calls, triangles } = stage.renderer.info.render;
  return {
    frame: times.reduce((a, b) => a + b, 0) / frames,
    p95: times[Math.floor(frames * 0.95)]!,
    worst: times[frames - 1]!,
    script: script / frames,
    calls,
    triangles,
    shots: shots / frames,
    spikes,
  };
};

const api = {
  sheet,
  picture,
  bench,
  stage,
  gpu: gpuName(),
  ships: ['kestrel', 'mistral', 'bastion'] satisfies ShipId[],
};
declare global {
  interface Window {
    lab: typeof api;
  }
}
window.lab = api;

function gpuName(): string {
  const gl = stage.renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown';
}
