import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, DIFFICULTY_ORDER, ENEMIES, type DifficultyDef } from '@/content/enemies';
import { FAMILY_TIPS, FLIGHT_TIPS, GATE_TIPS, PICKUP_TIPS } from '@/content/guide';
import { ICONS } from '@/content/icons';
import { LESSONS } from '@/content/lessons';
import { PATHS, samplePath, type PathId } from '@/content/paths';
import { PICKUP_COLORS, PICKUP_NAMES } from '@/content/pickups';
import { OPENS } from '@/content/powers';
import { SECTOR_ORDER, SECTORS } from '@/content/sectors';
import {
  buildStats,
  SHIP_ORDER,
  SHIPS,
  UPGRADE_ORDER,
  UPGRADES,
  upgradeCost,
  type UpgradeLevels,
} from '@/content/ships';
import { BRIEFINGS, ENDING, RADIO, SPEAKERS } from '@/content/story';
import { THREATS } from '@/content/threats';
import { WEAPONS } from '@/content/weapons';
import { BOSS_PHASES } from '@/game/hud';
import { LOOKS } from '@/render/backdrop/looks';

const source = (folder: string): string =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && /\.tsx?$/.test(f.name))
    .map((f) => readFileSync(join(f.parentPath, f.name), 'utf8'))
    .join('\n');

describe('sectors', () => {
  it('are complete and in order', () => {
    SECTOR_ORDER.forEach((id, i) => {
      const s = SECTORS[id];
      expect(s.id).toBe(id);
      expect(s.index).toBe(i + 1);
      expect(s.waves).toBeGreaterThan(4);
      for (const text of [s.name, s.place, s.text, s.bossName, s.bossTitle]) expect(text.length).toBeGreaterThan(2);
      expect(BOSS_PHASES[s.boss]).toBeGreaterThan(1);
      for (const t of s.threats) expect(ENEMIES[t]).toBeDefined();
      expect(LOOKS[id]).toBeDefined();
      expect(BRIEFINGS[id].lines.length).toBeGreaterThan(1);
      expect(BRIEFINGS[id].after.length).toBeGreaterThan(10);
    });
    expect(new Set(SECTOR_ORDER.map((id) => SECTORS[id].boss)).size).toBe(SECTOR_ORDER.length);
  });

  it('every radio line that is used exists, and every line that exists is used', () => {
    const used = new Set([...source('src').matchAll(/radio\('([\w.]+)'\)/g)].map((m) => m[1]));
    expect(used.size).toBeGreaterThan(10);
    expect([...used].sort()).toEqual(Object.keys(RADIO).sort());
    for (const line of Object.values(RADIO)) expect(SPEAKERS[line.who]).toBeDefined();
  });
});

describe('texts', () => {
  const texts = [
    ...Object.values(RADIO).map((r) => r.text),
    ...Object.values(BRIEFINGS).flatMap((b) => [...b.lines, b.after]),
    ...ENDING.map((e) => e.text),
    ...Object.values(THREATS).map((x) => x.answer),
    ...Object.values(LESSONS).flatMap((l) => [l.why, l.help]),
    ...FAMILY_TIPS.map((f) => f.text),
    ...FLIGHT_TIPS,
    ...GATE_TIPS,
    ...PICKUP_TIPS.map((t) => t.text),
    ...Object.values(UPGRADES).map((u) => u.text),
    ...Object.values(SHIPS).map((s) => s.text),
    ...Object.values(WEAPONS).map((w) => w.text),
  ];

  it('are clean sentences', () => {
    for (const t of texts) {
      expect(t, t).toMatch(/^[A-Z]/);
      expect(t, t).toMatch(/[.?!]$/);
      expect(t, t).not.toMatch(/ {2}|\s$|\u2014/);
    }
  });

  it('radio lines are short enough to read during a fight', () => {
    for (const r of Object.values(RADIO)) expect(r.text.length, r.text).toBeLessThan(110);
  });
});

describe('ships', () => {
  it('each one is best at something', () => {
    const best = (value: (s: ReturnType<typeof buildStats>) => number): string =>
      [...SHIP_ORDER].sort((a, b) => value(buildStats(b, {})) - value(buildStats(a, {})))[0]!;
    expect(best((s) => s.speed)).toBe('mistral');
    expect(best((s) => s.hull + s.shield)).toBe('bastion');
    expect(SHIPS.kestrel.cost).toBe(0);
    // Each one starts with a weapon of its own, and all of them can be had from the first flight on.
    const guns = SHIP_ORDER.map((id) => SHIPS[id].weapon);
    expect(new Set(guns).size).toBe(SHIP_ORDER.length);
    for (const gun of guns) expect(OPENS.start.weapons).toContain(gun);
  });

  it('every upgrade changes the ship at every level and never makes it worse', () => {
    const better = (a: UpgradeLevels, b: UpgradeLevels): string[] => {
      const from = buildStats('kestrel', a) as unknown as Record<string, number>;
      const to = buildStats('kestrel', b) as unknown as Record<string, number>;
      return Object.keys(from).filter((k) => typeof from[k] === 'number' && from[k] !== to[k]);
    };
    const lessIsMore = ['shieldDelay', 'dashCooldown'];
    for (const id of UPGRADE_ORDER) {
      for (let level = 0; level < UPGRADES[id].max; level++) {
        const a = { [id]: level };
        const b = { [id]: level + 1 };
        const changed = better(a, b);
        expect(changed.length, `${id} level ${level + 1} does nothing`).toBeGreaterThan(0);
        for (const k of changed) {
          const from = (buildStats('kestrel', a) as unknown as Record<string, number>)[k]!;
          const to = (buildStats('kestrel', b) as unknown as Record<string, number>)[k]!;
          expect(lessIsMore.includes(k) ? from - to : to - from, `${id} ${k}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('upgrade prices rise and stay round', () => {
    for (const id of UPGRADE_ORDER) {
      let last = 0;
      for (let level = 0; level < UPGRADES[id].max; level++) {
        const cost = upgradeCost(id, level);
        expect(cost).toBeGreaterThan(last);
        expect(cost % 10).toBe(0);
        last = cost;
      }
    }
  });

  it('the effect texts say what the upgrade does', () => {
    for (const id of UPGRADE_ORDER) {
      const lines = Array.from({ length: UPGRADES[id].max }, (_, i) => UPGRADES[id].effect(i + 1));
      expect(new Set(lines).size).toBe(lines.length);
      for (const l of lines) expect(l).not.toMatch(/NaN|undefined/);
      // The hangar has room for this many letters in one line.
      for (const l of lines) expect(l.length, l).toBeLessThanOrEqual(27);
    }
    // Two samples checked by hand.
    const s = buildStats('kestrel', { hull: 5, nova: 3 });
    expect(UPGRADES.hull.effect(5)).toBe('+70% hull');
    expect(s.hull).toBeCloseTo(170);
    expect(UPGRADES.nova.effect(3)).toBe('+45% blast, carry 5');
    expect(s.novaMax).toBe(5);
  });
});

describe('the three modes', () => {
  const values = (key: keyof DifficultyDef): number[] => DIFFICULTY_ORDER.map((id) => Number(DIFFICULTIES[id][key]));

  it('have names that everybody knows', () => {
    expect(DIFFICULTY_ORDER.map((id) => DIFFICULTIES[id].name)).toEqual(['Easy', 'Medium', 'Hard']);
  });

  it.each([
    'hp',
    'damage',
    'shotSpeed',
    'fireRate',
    'rocks',
    'crowd',
    'attackers',
    'early',
    'score',
    'salvage',
  ] as const)('ask for more, step by step: %s', (key) => {
    const [easy, medium, hard] = values(key);
    expect(easy).toBeLessThan(medium!);
    expect(medium).toBeLessThan(hard!);
  });

  it.each(['warn', 'flight', 'mercy', 'drops'] as const)('give less, step by step: %s', (key) => {
    const [easy, medium, hard] = values(key);
    expect(easy).toBeGreaterThan(medium!);
    expect(medium).toBeGreaterThan(hard!);
  });

  it('only Hard lets a ship go down while a Nova is still on board', () => {
    expect(DIFFICULTY_ORDER.map((id) => DIFFICULTIES[id].lifelines)).toEqual([Infinity, 1, 0]);
  });
});

describe('flight paths', () => {
  const ids = Object.keys(PATHS) as PathId[];

  it.each(ids)('%s is smooth and evenly sampled', (id) => {
    const path = PATHS[id];
    const out = { x: 0, y: 0, z: 0 };
    let last: typeof out | null = null;
    let heading = 0;
    for (let d = 0; d <= path.length; d += 0.5) {
      samplePath(path, d, out);
      if (last) {
        expect(Math.hypot(out.x - last.x, out.y - last.y, out.z - last.z)).toBeLessThan(0.52);
        const h = Math.atan2(out.x - last.x, out.z - last.z);
        const flat = Math.hypot(out.x - last.x, out.z - last.z);
        if (d > 1 && flat > 0.3 && heading !== 0) {
          const turn = Math.abs(Math.atan2(Math.sin(h - heading), Math.cos(h - heading)));
          expect(turn, `${id} at ${d}`).toBeLessThan(0.6);
        }
        heading = flat > 0.3 ? h : 0;
      }
      last = { ...out };
    }
  });

  it('every group is on the fight plane for a while, so it can be shot', () => {
    for (const id of ids) {
      const path = PATHS[id];
      const out = { x: 0, y: 0, z: 0 };
      let time = 0;
      for (let d = 0; d < path.length; d += 0.23) {
        samplePath(path, d, out);
        if (Math.abs(out.y) < 1.4 && Math.abs(out.x) < 22 && out.z > -58) time += 0.01;
      }
      expect(time, id).toBeGreaterThan(0.9);
    }
  });
});

describe('icons and names', () => {
  it('every icon is a drawable path', () => {
    for (const [id, d] of Object.entries(ICONS)) {
      expect(d, id).toMatch(/^M[\d .,a-zA-Z-]+$/);
      expect(d, id).not.toMatch(/NaN|undefined/);
    }
  });

  it('everything that can be picked up has a name, a colour and a tip', () => {
    for (const id of Object.keys(PICKUP_NAMES) as (keyof typeof PICKUP_NAMES)[]) {
      expect(PICKUP_COLORS[id]).toBeGreaterThan(0);
      expect(PICKUP_TIPS.some((t) => t.id === id)).toBe(true);
    }
    for (const id of Object.keys(ENEMIES)) expect(THREATS).toHaveProperty(id);
  });
});
