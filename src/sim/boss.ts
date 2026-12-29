import { clamp01 } from '@/core/math';
import { anvil } from './bosses/anvil';
import { echo } from './bosses/echo';
import { eclipse } from './bosses/eclipse';
import { harrow } from './bosses/harrow';
import { leviathan } from './bosses/leviathan';
import { loom } from './bosses/loom';
import { matriarch } from './bosses/matriarch';
import { nyx } from './bosses/nyx';
import { pharos } from './bosses/pharos';
import { twins } from './bosses/twins';
import { bossRegistry, updateHp, type BossDef } from './bossKit';
import { BOSS_INTRO_TIME } from './config';
import type { Boss, BossId } from './types';
import type { World } from './world';

export const BOSS_DEFS: Record<BossId, BossDef> = {
  harrow,
  leviathan,
  anvil,
  twins,
  eclipse,
  loom,
  pharos,
  matriarch,
  echo,
  nyx,
};
Object.assign(bossRegistry, BOSS_DEFS);

const DYING_TIME = 3.4;

export const startBoss = (w: World, id: BossId): void => {
  const b: Boss = {
    id: w.newId(),
    kind: id,
    x: 0,
    y: 0,
    z: -95,
    px: 0,
    py: 0,
    pz: -95,
    vx: 0,
    vz: 0,
    r: 6,
    age: 0,
    heading: Math.PI,
    pheading: Math.PI,
    bank: 0,
    pbank: 0,
    parts: [],
    hp: 0,
    maxHp: 0,
    phase: 1,
    state: 'intro',
    stateT: 0,
    open: 0,
    popen: 0,
    spin: 0,
    pspin: 0,
    rage: 0,
    vars: {},
  };
  w.boss = b;
  BOSS_DEFS[id].create(w, b);
  BOSS_DEFS[id].intro(w, b, 0);
  for (const p of b.parts) {
    p.px = p.x;
    p.py = p.y;
    p.pz = p.z;
  }
  updateHp(b);
  b.maxHp = b.hp;
  // The stage belongs to the boss: nothing else is left on it.
  w.clearHostileShots();
  for (let i = 0; i < w.enemies.count; i++) w.enemies.items[i]!.dead = true;
  w.setPhase('boss');
};

export const updateBoss = (w: World, dt: number): void => {
  const b = w.boss;
  if (!b) return;
  b.px = b.x;
  b.py = b.y;
  b.pz = b.z;
  b.pheading = b.heading;
  b.pbank = b.bank;
  b.popen = b.open;
  b.pspin = b.spin;
  for (const p of b.parts) {
    p.px = p.x;
    p.py = p.y;
    p.pz = p.z;
    p.pangle = p.angle;
    p.flash = Math.max(0, p.flash - dt * 9);
  }
  b.age += dt;
  b.stateT += dt;
  const def = BOSS_DEFS[b.kind];
  w.source = b.kind;

  switch (b.state) {
    case 'intro':
      def.intro(w, b, clamp01(w.phaseT / BOSS_INTRO_TIME));
      if (w.phase !== 'boss' || w.phaseT >= BOSS_INTRO_TIME) {
        b.state = 'fight';
        b.stateT = 0;
        w.setPhase('fight');
        w.emit({ t: 'bossStart', boss: b.kind });
        w.bossScript.start(def.attack(w, b), 'attack');
      }
      break;
    case 'fight':
      w.stats.bossTime += dt;
      w.bossScript.update(dt);
      if (b.state === 'fight') def.update(w, b, dt);
      break;
    case 'dying': {
      w.player.invuln = Math.max(w.player.invuln, 1);
      // Small blasts all over the wreck, faster and faster, then one huge one.
      const step = (t: number): number => Math.floor(t * (3 + t * 3.2));
      if (step(b.stateT) !== step(b.stateT - dt)) {
        const p = w.rng.pick(b.parts);
        w.emit({
          t: 'bossBlast',
          x: p.x + w.rng.range(-1, 1) * p.r,
          z: p.z + w.rng.range(-1, 1) * p.r,
          size: w.rng.range(1.4, 3),
        });
      }
      b.y -= dt * b.stateT * 0.5;
      b.bank += dt * 0.06;
      b.z -= dt * 1.2;
      for (const p of b.parts) {
        p.y -= dt * b.stateT * 0.5;
        p.z -= dt * 1.2;
      }
      if (b.stateT >= DYING_TIME) {
        b.state = 'gone';
        w.emit({ t: 'bossGone', boss: b.kind, x: b.x, z: b.z });
        // Only now the pilot knows how it is done.
        w.known.add(b.kind);
        w.loot.salvage(b.x, b.z, 60);
        w.boss = null;
      }
      break;
    }
    default:
      break;
  }
};
