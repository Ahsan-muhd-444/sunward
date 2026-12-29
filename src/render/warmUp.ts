import { Color } from 'three';
import { MAX_RANK, POWER_ORDER } from '@/content/powers';
import { SECTOR_ORDER } from '@/content/sectors';
import { buildStats, SHIP_ORDER } from '@/content/ships';
import { startBoss } from '@/sim/boss';
import { idleInput } from '@/sim/bot';
import { BOSS_INTRO_TIME, STEP } from '@/sim/config';
import { lightFire } from '@/sim/fires';
import { GATE_ARRIVE, openGates } from '@/sim/gates';
import { useSun } from '@/sim/powers';
import type { Boss, BossId, EnemyId, HostileShot, PickupId, RockSize, ShipId } from '@/sim/types';
import { World } from '@/sim/world';
import { ShadersAhead } from './gl/ahead';
import { ENEMY_ORDER } from './models/enemyShips';
import { places } from './models/places';
import type { GameView } from './gameView';
import type { Stage } from './stage';

const SHOTS: readonly HostileShot[] = ['orb', 'needle', 'heavy', 'shard', 'seeker', 'veil'];
const PICKUPS: readonly PickupId[] = [
  'power',
  'weapon',
  'shield',
  'repair',
  'missile',
  'drone',
  'nova',
  'life',
  'star',
  'salvage',
];
const BOSSES: readonly BossId[] = [
  'harrow',
  'leviathan',
  'anvil',
  'twins',
  'eclipse',
  'loom',
  'pharos',
  'matriarch',
  'echo',
  'nyx',
];
/** Every boss once. Only Echo comes once for each ship, because it looks like the one that the player flies. */
export const FIGHTS: readonly (readonly [boss: BossId, against: ShipId])[] = BOSSES.flatMap((id) =>
  (id === 'echo' ? SHIP_ORDER : SHIP_ORDER.slice(0, 1)).map((ship) => [id, ship] as const),
);

/** Shows what a boss keeps for later: hidden parts, the weak spot behind its armour, the fire of its last phase. */
export const showWhole = (b: Boss): void => {
  for (const p of b.parts) if (p.state !== 'dead') p.state = 'open';
  b.open = b.popen = 1;
  b.rage = 1;
};

/**
 * Draws one of everything.
 *
 * Browsers prepare a shader the first time it is used, which takes long enough to see a stutter.
 * After this, the first explosion of the game is as smooth as the hundredth.
 * Yields the progress from 0 to 1 after each part.
 */
function* showEverything(stage: Stage, view: GameView): Generator<number, void> {
  const total = FIGHTS.length + SECTOR_ORDER.length + 5;
  let done = 0;
  const w = new World({
    seed: 1,
    mode: 'demo',
    sector: 'rime',
    difficulty: 'medium',
    stats: buildStats('kestrel', {}, 'lance'),
  });
  const input = idleInput();
  const draw = (): void => {
    view.handle(w.drainEvents(), w);
    view.update(w, 1, STEP, STEP);
    stage.render();
  };
  view.fx.bake();
  view.attach(w);
  draw();
  yield ++done / total;

  // Skip the flight into the scene.
  while (w.phase === 'intro') w.step(input);
  w.player.drones = 2;
  w.player.droneT = 99;
  w.player.missiles = 3;
  input.fire = true;
  ENEMY_ORDER.forEach((kind: EnemyId, i) => {
    w.spawnEnemy(kind, -16 + (i % 9) * 4, i < 9 ? -14 : -21, { elite: i % 2 === 0, shield: 40, shieldMax: 40 });
  });
  SHOTS.forEach((kind, i) => w.shootHostile(kind, -16 + i * 6, -20, Math.PI, 1));
  for (let size = 0; size < 4; size++) {
    for (let k = 0; k < 6; k++) w.spawnRock(size as RockSize, -17 + k * 7, -24 + size * 3, 0, 0, k === 0);
  }
  PICKUPS.forEach((kind, i) => w.spawnPickup(kind, -16 + i * 4, -8));
  w.spawnBeam({ x: -8, z: -30, heading: Math.PI, width: 1, warm: 5, live: 1 });
  w.spawnBeam({ x: 8, z: -30, heading: Math.PI, width: 1, warm: 0.001, live: 5 });
  for (let i = 0; i < 6; i++) w.step(input);
  draw();
  yield ++done / total;

  // Effects that only exist as a reaction to something.
  w.emit({ t: 'kill', enemy: 'brood', elite: true, x: 0, z: -12, vx: 0, vz: 0, r: 2, score: 100, mult: 2 });
  w.emit({ t: 'mineBlast', x: 4, z: -12 });
  w.emit({ t: 'nova', sun: 'nova', x: 0, z: 0 });
  w.emit({ t: 'shieldHit', x: 0, z: 0, dirX: 0, dirZ: -1, amount: 5 });
  w.emit({ t: 'dash', x: 0, z: 0, dirX: 1, dirZ: 0 });
  w.emit({ t: 'rockBreak', size: 2, x: -5, z: -12, vx: 0, vz: 0, rich: true, score: 50 });
  w.emit({ t: 'bossGone', boss: 'harrow', x: 0, z: -20 });
  // There are no score numbers behind the menus, but there will be in the first flight.
  const { popups } = view.fx;
  const numbers = popups.enabled;
  popups.enabled = true;
  popups.add(0, 1, -12, '100', 1, new Color('#ffffff'));
  w.novaWave.active = true;
  w.novaWave.r = 12;
  w.player.dashSpin = 0.5;
  for (let i = 0; i < 4; i++) {
    w.step(input);
    draw();
  }
  popups.enabled = numbers;
  yield ++done / total;

  // Everything a power can do, all of it at once.
  const p = w.player;
  for (const id of POWER_ORDER) p.powers[id] = MAX_RANK;
  p.starT = 3;
  for (const sun of ['hole', 'sunray', 'stasis'] as const) {
    p.sun = sun;
    useSun(w);
  }
  lightFire(w, { x: -9, z: -6, x2: 9, z2: -6, r: 1, life: 9, dps: 1, speed: 99 });
  w.emit({ t: 'arc', points: [0, 0, 4, -12, -3, -18], power: 3 });
  w.emit({ t: 'mirror', x: 0, z: 0, r: 9 });
  w.emit({ t: 'rebirth', x: 0, z: 0 });
  Object.assign(w.glass, { left: 1, life: 1 });
  w.emit({ t: 'glassHit', x: 20, z: -9 });
  for (let i = 0; i < 4; i++) {
    w.step(input);
    draw();
  }
  yield ++done / total;

  openGates(w);
  for (let t = 0; t < GATE_ARRIVE; t += STEP) w.step(input);
  draw();
  w.emit({ t: 'power', card: { kind: 'fusion', id: 'lance' }, x: 0, z: -14 });
  w.offer = null;
  for (let i = 0; i < 3; i++) {
    w.step(input);
    draw();
  }
  p.powers = {};
  yield ++done / total;

  for (const [id, ship] of FIGHTS) {
    w.config.stats = buildStats(ship, {}, 'lance');
    startBoss(w, id);
    for (let t = 0; t < BOSS_INTRO_TIME + 0.1; t += STEP) w.step(input);
    draw();
    showWhole(w.boss!);
    draw();
    yield ++done / total;
  }

  // Every sector has something of its own: lightning, lava, or the shell around the sun.
  const { station, observatory } = places();
  stage.scene.add(station.group, observatory);
  for (const id of SECTOR_ORDER) {
    view.setSector(id);
    stage.sunFree = 0.5;
    draw();
    yield ++done / total;
  }
  stage.scene.remove(station.group, observatory);
  stage.sunFree = 0;
}

/** Milliseconds. If a browser never says that its shaders are finished, the game starts anyway. */
const LONGEST = 20_000;
/** Lets the page do something else. Waiting for the next picture would take longer, the browser is busy. */
const breathe = (): Promise<void> => new Promise((done) => setTimeout(done));

/** Prepares all shaders while the loading screen is up. `report` gets the progress from 0 to 1. */
export const warmUp = async (stage: Stage, view: GameView, report: (done: number) => void): Promise<void> => {
  // Everything runs twice. The first time only the list of shaders is needed.
  const shaders = new ShadersAhead(stage.renderer);
  const list = showEverything(stage, view);
  for (let more = true; more; await breathe()) {
    shaders.ask(() => {
      const { value, done } = list.next();
      more = !done;
      if (value) report(value * 0.25);
    });
  }
  const start = performance.now();
  for (let done = 0; done < 1 && performance.now() - start < LONGEST; await breathe()) {
    done = shaders.done;
    report(0.25 + done * 0.55);
  }
  // The second time it is really drawn. The pictures of the skies and planets are painted here, too.
  // A sky is only painted again when the sector changes: the list ends with another one than it starts with.
  for (const done of showEverything(stage, view)) {
    report(0.8 + done * 0.2);
    await breathe();
  }
};
