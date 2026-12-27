import {
  Color,
  InstancedMesh,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ROCKS } from '@/content/enemies';
import { SECTOR_ORDER } from '@/content/sectors';
import { SHIP_ORDER } from '@/content/ships';
import { calmFor, skyCalm } from '@/render/calm';
import { LOOKS } from '@/render/backdrop/looks';
import { CameraRig } from '@/render/cameraRig';
import { Debris } from '@/render/fx/debris';
import { edgeWidth } from '@/render/gl/edge';
import { Kit } from '@/render/kit';
import { BOSS_PIECES, bossPiece } from '@/render/models/bosses';
import { twinOf } from '@/render/models/bosses/echo';
import { ENEMY_ORDER, enemyGeometry } from '@/render/models/enemyShips';
import { createBossView } from '@/render/views/bossView';
import { EnemiesView } from '@/render/views/enemiesView';
import { Flames } from '@/render/views/flames';
import { RocksView } from '@/render/views/rocksView';
import { Scenery } from '@/render/views/scenery';
import { ShieldView } from '@/render/views/shieldView';
import { startBoss } from '@/sim/boss';
import { idleInput } from '@/sim/bot';
import { BOSS_INTRO_TIME, BOSS_SIZE, INTRO_TIME } from '@/sim/config';
import type { BossId, EnemyId, RockSize } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, makeRun, steps } from '../helpers';

/**
 * Players could not tell the rocks that hit them from the rocks in the background.
 * The rule since then: during a fight every rock is a danger, and every danger has a bright edge.
 */
const drawn = (root: Object3D, material: string): number => {
  let n = 0;
  root.traverseVisible((o) => {
    if (!(o instanceof Mesh) || (o.material as Material).name !== material) return;
    n += o instanceof InstancedMesh ? o.count : 1;
  });
  return n;
};

describe('the background steps back', () => {
  it('while there is something to fight, and only then', () => {
    const w = makeRun();
    expect(calmFor(w)).toBe(0);
    steps(w, INTRO_TIME + 0.1);
    expect(w.phase).toBe('fight');
    expect(calmFor(w)).toBe(1);
    startBoss(w, 'harrow');
    steps(w, 0.5);
    expect(w.phase).toBe('boss');
    expect(calmFor(w)).toBe(1);
  });

  it('and comes back on the way home', () => {
    const w = emptyRun();
    w.setPhase('outro');
    expect(calmFor(w)).toBe(1);
    steps(w, 4);
    expect(w.phase).toBe('outro');
    expect(calmFor(w)).toBe(0);
  });

  it('never behind the menus', () => {
    const w = makeRun({ mode: 'demo' });
    steps(w, INTRO_TIME + 3);
    expect(w.phase).toBe('fight');
    expect(calmFor(w)).toBe(0);
  });

  it('lets the sky shine for a photo, because then the fight stands still', () => {
    const w = makeRun();
    steps(w, INTRO_TIME + 0.1);
    expect(skyCalm(w, 0)).toBe(1);
    expect(skyCalm(w, 1)).toBeLessThan(0.35);
    // The camera is not there at once, and neither is the light.
    expect(skyCalm(w, 0.5)).toBeGreaterThan(skyCalm(w, 1));
    expect(skyCalm(w, 0.5)).toBeLessThan(1);
  });

  it('slowly, so nobody sees a jump', () => {
    const w = makeRun();
    let last = 0;
    let jump = 0;
    steps(w, INTRO_TIME + 0.5, () => {
      const now = calmFor(w);
      jump = Math.max(jump, Math.abs(now - last));
      last = now;
      return idleInput();
    });
    expect(last).toBe(1);
    expect(jump).toBeLessThan(0.02);
  });

  it.each(SECTOR_ORDER)('%s has nothing solid in the background during a fight', (id) => {
    const scenery = new Scenery();
    scenery.setLook(LOOKS[id], 1);
    let seen = 0;
    for (let t = 0; t < 12; t += 1 / 30) {
      scenery.update(1 / 30, 1, t, false, 1);
      seen = Math.max(seen, drawn(scenery.group, 'rock') + drawn(scenery.group, 'hull'));
    }
    expect(seen).toBe(0);
  });

  it('the rocks of the title are still there', () => {
    const scenery = new Scenery();
    scenery.setLook(LOOKS.rime, 1);
    scenery.update(1 / 30, 1, 0, false, 0);
    expect(drawn(scenery.group, 'rock')).toBeGreaterThan(40);
  });
});

describe('what is left of a rock or a ship', () => {
  /** The largest and the longest living of many pieces that fly away. */
  const scattered = (size: number, wreck: boolean): { reach: number; life: number } => {
    const debris = new Debris(800);
    const emit = vi.spyOn(debris, 'emit');
    debris.scatter(400, 0, 0, 0, 20, size, [1, 1, 1], 0.1, true, 0, 8, wreck);
    expect(emit).toHaveBeenCalledTimes(400);
    // A chunk is a box whose corners lie up to 1.2 sizes apart.
    return {
      reach: Math.max(...emit.mock.calls.map((c) => c[7] * 0.6)),
      life: Math.max(...emit.mock.calls.map((c) => c[6])),
    };
  };
  const smallestRock = Math.min(...ROCKS.map((r) => r.r)) * 0.9;

  it.each([0.2, 0.6, 1.5])('crumbs of size %d never look like a rock that hits', (size) => {
    const { reach, life } = scattered(size, false);
    expect(reach).toBeLessThan(smallestRock / 3);
    expect(life).toBeLessThan(0.9);
  });

  it('only the wreck of a boss breaks into large pieces, because then nothing else is left', () => {
    const { reach, life } = scattered(1.2, true);
    expect(reach).toBeGreaterThan(smallestRock / 2);
    expect(life).toBeGreaterThan(1.2);
  });
});

describe('every danger has a bright edge', () => {
  it.each([360, 390, 720, 900, 1440])('that one can see on a screen %d pixels high', (height) => {
    expect(edgeWidth(height) * height).toBeGreaterThan(1.6);
    // Too thick, and small ships would be nothing but edge.
    expect(edgeWidth(height)).toBeLessThan(0.006);
  });

  it('rocks of all sizes', () => {
    const w = emptyRun();
    const view = new RocksView();
    view.update(w, 1);
    expect(drawn(view.group, 'edge')).toBe(0);
    for (let i = 0; i < 12; i++) w.spawnRock((i % 4) as RockSize, -18 + i * 3, -30, 0, 8, i === 5);
    view.update(w, 1);
    expect(drawn(view.group, 'edge')).toBe(12);
  });

  it('enemies of all kinds, mines too', () => {
    const w = emptyRun();
    const view = new EnemiesView();
    ENEMY_ORDER.forEach((kind, i) => w.spawnEnemy(kind, -16 + i * 4, -30));
    view.update(w, 1, 0, new Flames(), new ShieldView(), new Vector3(0, 21, 19));
    expect(drawn(view.group, 'edge')).toBe(ENEMY_ORDER.length);
  });

  it.each(Object.keys(BOSS_SIZE) as BossId[])('all pieces of the boss %s', (id) => {
    const w = emptyRun();
    startBoss(w, id);
    steps(w, BOSS_INTRO_TIME + 0.2);
    const view = createBossView(id);
    view.update(w.boss!, 1, 1);
    const pieces = drawn(view.group, 'hull');
    expect(pieces).toBeGreaterThan(1);
    expect(drawn(view.group, 'edge')).toBe(pieces);
  });
});

/** How bright a colour looks to the eye, 0 to 1. */
const light = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** The game camera, seen from an enemy whose nose (-z) points at the player. */
const FROM_NOSE = new Vector3(0, 0.75, -0.66);
/** The new bosses are built with their front at +z. They are far away, so one sees them less from above. */
const FROM_FRONT = new Vector3(0, 0.38, 0.925);

/** The part of the surface facing the player that is painted brightly or glows. */
const brightPart = (g: BufferGeometry, eye = FROM_NOSE): number => {
  const [pos, nor, color, mat] = ['position', 'normal', 'color', 'aMat'].map((n) => g.getAttribute(n));
  const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  let bright = 0;
  let all = 0;
  for (let i = 0; i < pos!.count; i += 3) {
    a.fromBufferAttribute(pos!, i);
    const area = b
      .fromBufferAttribute(pos!, i + 1)
      .sub(a)
      .cross(c.fromBufferAttribute(pos!, i + 2).sub(a))
      .length();
    const seen = area * Math.max(0, n.fromBufferAttribute(nor!, i).dot(eye));
    all += seen;
    if (mat!.getZ(i) > 0 || light(color!.getX(i), color!.getY(i), color!.getZ(i)) > 0.12) bright += seen;
  }
  return bright / all;
};

describe('warning colours', () => {
  it('a coat replaces the paints of a model, and only those it names', () => {
    const [grey, red, blue] = [{ color: 0x808080 }, { color: 0xff0000 }, { color: 0x0000ff }];
    const kit = new Kit(new Map([[grey, red]]));
    kit.box(1, 1, 1, grey, [0, 0, 0]);
    kit.box(1, 1, 1, () => blue, [3, 0, 0]);
    const color = kit.build().getAttribute('color');
    expect([color.getX(0), color.getY(0), color.getZ(0)]).toEqual([1, 0, 0]);
    const last = color.count - 1;
    expect([color.getX(last), color.getY(last), color.getZ(last)]).toEqual([0, 0, 1]);
  });

  it.each(ENEMY_ORDER)('%s is painted brightly on most of its body', (id) => {
    expect(brightPart(enemyGeometry(id))).toBeGreaterThan(0.6);
  });

  it.each(BOSS_PIECES.filter((id) => id !== 'eclipseCore'))('the boss piece %s too', (id) => {
    const front = /^(loom|pharos|matriarch|nyx)/.test(id) ? FROM_FRONT : FROM_NOSE;
    expect(brightPart(bossPiece(id), front)).toBeGreaterThan(0.5);
  });

  it.each(SHIP_ORDER)('the twin of the %s too', (ship) => {
    expect(brightPart(twinOf(ship).whole)).toBeGreaterThan(0.6);
  });

  it.each(SECTOR_ORDER)('the rocks of %s are pale stone with a red glow inside', (id) => {
    const { rock } = LOOKS[id];
    const stone = new Color(rock.base);
    expect(light(stone.r, stone.g, stone.b)).toBeGreaterThan(0.12);
    const vein = new Color(rock.vein);
    // Clearly red, never orange or gold, because gold is what one collects.
    expect(vein.r).toBeGreaterThan(5 * vein.g);
    expect(rock.veinGlow).toBeGreaterThan(1.5);
  });
});

/** The game camera above the middle of the arena. */
const gameCamera = (w: World): PerspectiveCamera => {
  const camera = new PerspectiveCamera(46, 16 / 9, 0.5, 420);
  const rig = new CameraRig();
  for (let i = 0; i < 120; i++) rig.update(camera, w, 1, 1 / 60);
  camera.updateMatrixWorld();
  return camera;
};

describe('far ships', () => {
  /** How much of its upper side a ship at this place shows to the camera: 0 from the side, 1 from above. */
  const fromAbove = (kind: EnemyId, z: number): number => {
    const w = emptyRun();
    w.spawnEnemy(kind, 4, z, { heading: Math.PI, pheading: Math.PI });
    const { position } = gameCamera(w);
    const view = new EnemiesView();
    view.update(w, 1, 0, new Flames(), new ShieldView(), position);
    const place = new Matrix4();
    view.group.traverseVisible((o) => {
      if (o instanceof InstancedMesh && (o.material as Material).name === 'hull') o.getMatrixAt(0, place);
    });
    const up = new Vector3().setFromMatrixColumn(place, 1).normalize();
    return up.dot(
      position
        .clone()
        .sub(new Vector3(4, 0, z))
        .normalize(),
    );
  };

  it.each(ENEMY_ORDER.filter((id) => id !== 'mine'))('%s leans towards the camera', (kind) => {
    expect(fromAbove(kind, -36)).toBeGreaterThan(0.64);
    expect(fromAbove(kind, -22)).toBeGreaterThan(0.64);
  });

  it('but close to the player they fly level', () => {
    const w = emptyRun();
    const { y, z } = gameCamera(w).position;
    expect(fromAbove('dart', 4)).toBeCloseTo(y / Math.hypot(4, y, z - 4), 2);
  });
});

describe('enemies are large enough', () => {
  it.each(ENEMY_ORDER)('%s, seen through the game camera from the middle of the arena', (kind) => {
    const w = emptyRun();
    const enemy = w.spawnEnemy(kind, 0, -20)!;
    const camera = gameCamera(w);
    const left = new Vector3(-enemy.r, 0, -20).project(camera).x;
    const right = new Vector3(enemy.r, 0, -20).project(camera).x;
    const pixels = ((right - left) / 2) * 1920;
    expect(pixels).toBeGreaterThan(kind === 'mine' ? 55 : 68);
  });
});
