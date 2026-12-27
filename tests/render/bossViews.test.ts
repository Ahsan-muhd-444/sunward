import { existsSync } from 'node:fs';
import {
  Box3,
  InstancedMesh,
  Mesh,
  PerspectiveCamera,
  Raycaster,
  Vector3,
  type InstancedBufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { describe, expect, it } from 'vitest';
import { SHIP_ORDER } from '@/content/ships';
import { VIEWS } from '@/render/cameraRig';
import { PIECES_OF } from '@/render/models/bosses';
import { twinOf } from '@/render/models/bosses/echo';
import { shipModel } from '@/render/models/playerShips';
import { bend } from '@/render/views/bosses/limb';
import { createBossView, type BossView } from '@/render/views/bossView';
import { FIGHTS, showWhole } from '@/render/warmUp';
import { startBoss } from '@/sim/boss';
import { damagePart } from '@/sim/bossKit';
import { BOSS_INTRO_TIME, BOSS_SIZE } from '@/sim/config';
import type { Boss, BossId, BossPart, ShipId } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, steps } from '../helpers';

const ALL = Object.keys(BOSS_SIZE) as BossId[];
const NEW = ['loom', 'pharos', 'matriarch', 'echo', 'nyx'] as const;
/** The part behind the armour of each new boss. Echo has none. */
const HEART = { loom: 'core', pharos: 'lamp', matriarch: 'heart', echo: 'echo', nyx: 'eye' } as const;
const ARMOURED = NEW.filter((id) => id !== 'echo');

interface Meeting {
  w: World;
  b: Boss;
  view: BossView;
  /** Lets the fight go on and shows the result. */
  go(seconds: number): void;
  show(time?: number): void;
}

/** A boss right after its entrance. */
const meet = (id: BossId, ship: ShipId = 'kestrel'): Meeting => {
  const w = emptyRun({ ship });
  startBoss(w, id);
  const b = w.boss!;
  const view = createBossView(id, ship);
  const m: Meeting = {
    w,
    b,
    view,
    go(seconds) {
      w.player.invuln = 999;
      steps(w, seconds);
      m.show();
    },
    show: (time = b.age) => view.update(b, 1, time),
  };
  m.go(BOSS_INTRO_TIME + 0.2);
  return m;
};

const vitalGuards = (b: Boss): BossPart[] => b.parts.filter((p) => p.vital && p.state === 'open');
/** Breaks everything that protects the heart, the way a player does it. */
const breakOpen = (m: Meeting): void => {
  for (const p of vitalGuards(m.b)) damagePart(m.w, m.b, p, 1e9);
  m.go(5);
};
/** Shoots at the heart until almost nothing is left of it. */
const lastPhase = (m: Meeting, id: (typeof NEW)[number]): void => {
  if (id !== 'echo') breakOpen(m);
  const heart = m.b.parts.find((p) => p.key === HEART[id])!;
  damagePart(m.w, m.b, heart, heart.hp - heart.maxHp * 0.02);
  m.go(5);
};

/** An invisible parent hides a thing as well. */
const shown = (o: Object3D | null): boolean => !o || (o.visible && shown(o.parent));
const placeOf = (o: Object3D): Vector3 => {
  o.updateWorldMatrix(true, false);
  return new Vector3().setFromMatrixPosition(o.matrixWorld);
};
const pieceOf = (view: BossView, p: BossPart): Object3D => {
  const piece = view.pieces.get(p.key);
  if (!piece) throw new Error(`nothing is drawn for "${p.key}"`);
  return piece;
};

describe('every boss has a body of its own', () => {
  it('and a view of its own', () => {
    const views = ALL.map((id) => createBossView(id).constructor);
    expect(new Set(views).size).toBe(ALL.length);
  });

  it('nobody wears the pieces of somebody else', () => {
    const worn = new Set<string>();
    for (const id of ALL) {
      for (const piece of PIECES_OF[id]) {
        expect(worn.has(piece), `${id} borrows ${piece}`).toBe(false);
        worn.add(piece);
      }
    }
  });

  it.each(ALL)('%s: there is a picture of it for the menus', (id) => {
    expect(existsSync(`src/assets/bosses/${id}.webp`), `run node tools/portraits.ts bosses/${id}`).toBe(true);
  });
});

describe('one sees what the rules know', () => {
  it.each(ALL)('%s: every part that can be hit is drawn where it is', (id) => {
    const m = meet(id);
    const check = (): void => {
      for (const p of m.b.parts.filter((q) => q.state === 'open')) {
        const piece = pieceOf(m.view, p);
        expect(shown(piece), `${p.key} is invisible`).toBe(true);
        const at = placeOf(piece);
        expect(Math.hypot(at.x - p.x, at.z - p.z), `${p.key} is somewhere else`).toBeLessThan(p.r * 0.3);
        expect(Math.abs(at.y - p.y), `${p.key} flies above or below its place`).toBeLessThan(p.r * 0.65);
      }
    };
    check();
    for (let i = 0; i < 4; i++) {
      m.go(1.7);
      check();
    }
  });

  it.each(NEW)('%s: a part that moves takes its piece along', (id) => {
    const m = meet(id);
    for (const p of m.b.parts) {
      if (p.key === HEART[id]) continue;
      p.state = 'open';
      m.show();
      const before = placeOf(pieceOf(m.view, p));
      p.x = p.px += 4;
      p.z = p.pz += 9;
      m.show();
      const after = placeOf(pieceOf(m.view, p));
      expect(after.x - before.x, p.key).toBeCloseTo(4, 0);
      expect(after.z - before.z, p.key).toBeCloseTo(9, 0);
    }
  });

  it.each(ALL)('%s: what is gone or still hidden cannot be seen', (id) => {
    const m = meet(id);
    for (const p of m.b.parts) {
      const piece = m.view.pieces.get(p.key);
      if (!piece || p.key === 'core' || p.key === 'head') continue;
      const before = p.state;
      for (const state of ['hidden', 'dead'] as const) {
        p.state = state;
        m.show();
        expect(shown(piece), `${p.key} is ${state}`).toBe(false);
      }
      p.state = before;
    }
  });

  it.each(NEW)('%s: what can be hit is as large as its circle', (id) => {
    const m = meet(id);
    const box = new Box3();
    const size = new Vector3();
    for (const p of m.b.parts) if (p.state === 'hidden') p.state = 'open';
    for (let i = 0; i < 6; i++) {
      m.go(0.55);
      for (const p of m.b.parts.filter((q) => q.state === 'open')) {
        const piece = pieceOf(m.view, p);
        m.view.group.updateMatrixWorld(true);
        const { x } = box.setFromObject(piece, true).getSize(size);
        expect(x / 2, `${p.key} is smaller than it plays`).toBeGreaterThan(p.r * 0.75);
        // Wings may stick out, like those of the player. Everything else ends where its circle ends.
        if (id !== 'echo') expect(x / 2, `${p.key} is larger than it plays`).toBeLessThan(p.r * 1.75);
      }
    }
  });
});

/** The game camera above the middle of the arena. */
const gameCamera = (): PerspectiveCamera => {
  const { height, back, lookZ, fov } = VIEWS.cinematic;
  const camera = new PerspectiveCamera(fov, 16 / 9, 0.5, 420);
  camera.position.set(0, height, back);
  camera.lookAt(0, 0, lookZ);
  camera.updateMatrixWorld();
  return camera;
};

/** What the player sees in the circle of a part: the names of the materials in front, light and lines left out. */
const lookAtPart = (view: BossView, p: BossPart, width: number): string[] => {
  const camera = gameCamera();
  const solid: Object3D[] = [];
  view.group.updateMatrixWorld(true);
  view.group.traverseVisible((o) => {
    if (o instanceof Mesh && !(o.material as Material).transparent && (o.material as Material).name !== 'edge')
      solid.push(o);
  });
  const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const ray = new Raycaster();
  const names: string[] = [];
  for (let i = -4; i <= 4; i++) {
    for (let k = -4; k <= 4; k++) {
      const to = new Vector3(p.x, p.y, p.z)
        .addScaledVector(right, (i / 4) * width * p.r)
        .addScaledVector(up, (k / 4) * width * p.r);
      ray.set(camera.position, to.sub(camera.position).normalize());
      const hit = ray.intersectObjects(solid, false)[0];
      names.push(hit ? ((hit.object as Mesh).material as Material).name : 'nothing');
    }
  }
  return names;
};

describe('armour', () => {
  it.each(ARMOURED)('%s: closed, the player sees nothing but plates', (id) => {
    const m = meet(id);
    const heart = m.b.parts.find((p) => p.key === HEART[id])!;
    expect(heart.state).toBe('armored');
    const seen = lookAtPart(m.view, heart, 0.55);
    // A thin line of light between two plates is allowed.
    expect(seen.filter((name) => name === 'hull').length / seen.length).toBeGreaterThan(0.8);
  });

  it.each(ARMOURED)('%s: open, the weak spot burns in the middle', (id) => {
    const m = meet(id);
    breakOpen(m);
    const heart = m.b.parts.find((p) => p.key === HEART[id])!;
    expect(heart.state).toBe('open');
    const seen = lookAtPart(m.view, heart, 0.4);
    expect(seen.filter((name) => name !== 'hull' && name !== 'nothing').length / seen.length).toBeGreaterThan(0.75);
  });
});

describe('arms', () => {
  it.each([2, 9, 40])('reach from the shoulder to the claw over a distance of %d', (far) => {
    const from = new Vector3(1, 0.5, -2);
    const to = new Vector3(1 + far * 0.6, 0, -2 + far * 0.8);
    const joints = Array.from({ length: 6 }, () => new Vector3());
    bend(joints, from, to, 3, 0.5);
    expect(joints[0]!.distanceTo(from)).toBeLessThan(1e-6);
    expect(joints[5]!.distanceTo(to)).toBeLessThan(1e-6);
    for (let i = 1; i < 6; i++) {
      const step = joints[i]!.distanceTo(joints[i - 1]!);
      expect(step).toBeGreaterThan(0.02);
      expect(step).toBeLessThan((far + 6) * 0.5);
    }
    // They bend upwards in the middle.
    expect(joints[2]!.y).toBeGreaterThan(1.5);
  });

  /** All links of all arms that can be seen. */
  const links = (view: BossView): number => {
    let n = 0;
    view.group.traverseVisible((o) => {
      if (o instanceof InstancedMesh && (o.material as Material).name === 'hull') n += o.count;
    });
    return n;
  };

  it('Nyx has eight, and a broken one is gone from its root', () => {
    const m = meet('nyx');
    const whole = links(m.view);
    expect(whole).toBeGreaterThan(8 * 4);
    damagePart(
      m.w,
      m.b,
      m.b.parts.find((p) => p.key === 'arm3')!,
      1e9,
    );
    m.go(0.1);
    expect(links(m.view)).toBe((whole / 8) * 7);
  });

  it('the Matriarch has two', () => {
    const m = meet('matriarch');
    const whole = links(m.view);
    expect(whole).toBeGreaterThan(5);
    damagePart(
      m.w,
      m.b,
      m.b.parts.find((p) => p.key === 'claw1')!,
      1e9,
    );
    m.go(0.1);
    expect(links(m.view)).toBe(whole / 2);
  });
});

it('a spindle of the Loom that breaks takes its threads along', () => {
  const m = meet('loom');
  const threads = (): number => {
    let n = 0;
    m.view.group.traverseVisible((o) => {
      if (o instanceof Mesh && (o.material as Material).name === 'threads')
        n += (o.geometry as InstancedBufferGeometry).instanceCount;
    });
    return n;
  };
  const whole = threads();
  expect(whole).toBeGreaterThan(12);
  damagePart(
    m.w,
    m.b,
    m.b.parts.find((p) => p.key === 'spindle2')!,
    1e9,
  );
  m.go(0.6);
  expect(threads()).toBeLessThan(whole);
});

describe('Echo', () => {
  it.each(SHIP_ORDER)('is the %s, only broken and larger', (ship) => {
    const { view } = meet('echo', ship);
    const size = new Box3().setFromObject(view.pieces.get('echo')!, true).getSize(new Vector3());
    const own = shipModel(ship);
    own.geometry.computeBoundingBox();
    const real = own.geometry.boundingBox!.getSize(new Vector3());
    expect(size.x / real.x).toBeGreaterThan(1.95);
    expect(size.x / real.x).toBeLessThan(2.6);
    expect(size.z / real.z).toBeGreaterThan(1.95);
    expect(size.z / real.z).toBeLessThan(2.6);
  });

  it.each(SHIP_ORDER)('the twin of the %s is not too heavy for a phone', (ship) => {
    const twin = twinOf(ship);
    const all = [twin.inside, ...twin.shards].reduce((n, g) => n + g.getAttribute('position').count / 3, 0);
    expect(twin.shards.length).toBeGreaterThan(3);
    expect(all).toBeLessThan(24_000);
  });

  it('shows its nose to the player', () => {
    const { view, b } = meet('echo');
    const nose = view.pieces.get('echo')!.localToWorld(new Vector3(0, 0, -2));
    expect(nose.z).toBeGreaterThan(b.z + 1);
  });

  it('the images flicker, so that whoever looks closely knows which one is real', () => {
    const m = meet('echo');
    lastPhase(m, 'echo');
    const parts = ['echo', 'image0', 'image1'].map((key) => m.b.parts.find((p) => p.key === key)!);
    const glitches = parts.map(() => 0);
    const frames = 60 * 6;
    for (let i = 0; i < frames; i++) {
      m.show(20 + i / 60);
      parts.forEach((p, k) => {
        const piece = pieceOf(m.view, p);
        const off = Math.hypot(placeOf(piece).x - p.x, placeOf(piece).z - p.z);
        if (!shown(piece) || off > 0.25) glitches[k]!++;
      });
    }
    expect(glitches[0]).toBe(0);
    for (const n of glitches.slice(1)) {
      expect(n).toBeGreaterThan(12);
      // But most of the time they look like the real one.
      expect(n).toBeLessThan(frames * 0.3);
    }
  });

  it('breaks like a mirror when it dies', () => {
    const m = meet('echo');
    const { b, view } = m;
    const width = (): number => new Box3().setFromObject(view.pieces.get('echo')!, true).getSize(new Vector3()).x;
    const before = width();
    b.state = 'dying';
    b.parts[0]!.state = 'dead';
    b.stateT = 1.4;
    m.show();
    expect(shown(view.pieces.get('echo')!)).toBe(true);
    expect(width()).toBeGreaterThan(before * 1.2);
  });
});

describe('smooth', () => {
  const meshes = (view: BossView): Mesh[] => {
    const list: Mesh[] = [];
    view.group.traverse((o) => {
      if (o instanceof Mesh) list.push(o);
    });
    return list;
  };

  it.each(NEW)('%s: nothing new is built during the fight', (id) => {
    const m = meet(id);
    const before = meshes(m.view);
    lastPhase(m, id);
    const after = meshes(m.view);
    expect(m.b.phase).toBeGreaterThan(2);
    expect(after.length).toBe(before.length);
    expect(after.every((mesh, i) => mesh.material === before[i]!.material)).toBe(true);
  });

  it.each(ALL)('%s: the loading screen has drawn every piece once', (id) => {
    const m = meet(id);
    const seen = new Set<Mesh>();
    const look = (): void => {
      for (const mesh of meshes(m.view)) if (shown(mesh)) seen.add(mesh);
    };
    look();
    showWhole(m.b);
    m.show();
    look();
    const missing = meshes(m.view).filter((mesh) => !seen.has(mesh));
    expect(missing.map((mesh) => (mesh.material as Material).name)).toEqual([]);
  });

  it('the loading screen shows every boss, and Echo as the twin of every ship', () => {
    expect(new Set(FIGHTS.map(([id]) => id))).toEqual(new Set(ALL));
    // Breaking a ship into shards takes a tenth of a second. In a fight one would see that as a jerk.
    expect(FIGHTS.filter(([id]) => id === 'echo').map(([, ship]) => ship)).toEqual(SHIP_ORDER);
  });
});
