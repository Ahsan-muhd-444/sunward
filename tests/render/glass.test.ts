import type { ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { GlassView } from '@/render/views/glassView';
import { GLASS_X } from '@/sim/config';
import type { World } from '@/sim/world';
import { emptyRun } from '../helpers';

const FRAME = 1 / 60;

/** What the shader gets: the walls first, then the rings that shots leave on them. */
const drawn = (view: GlassView): { walls: number[][]; rings: number[][] } => {
  const { quads } = view;
  const list = Array.from({ length: quads.mesh.visible ? quads.count : 0 }, (_, i) =>
    Array.from(quads.data.subarray(i * 8, i * 8 + 8)),
  );
  return { walls: list.filter((q) => q[3] === 0), rings: list.filter((q) => q[3] === 1) };
};

const run = (view: GlassView, w: World, seconds: number): void => {
  for (let t = 0; t < seconds; t += FRAME) {
    w.glass.left = Math.max(0, w.glass.left - FRAME);
    view.update(w, t, FRAME);
  }
};

describe('walls of glass', () => {
  it('stand exactly where the shots come back, one on each side', () => {
    const view = new GlassView();
    const w = emptyRun();
    view.update(w, 0, FRAME);
    expect(drawn(view).walls).toEqual([]);
    Object.assign(w.glass, { left: 9, life: 9 });
    run(view, w, 1.5);
    const { walls } = drawn(view);
    expect(walls.map((q) => q[0]!).sort((a, b) => a - b)).toEqual([-GLASS_X, GLASS_X].map(Math.fround));
    // From far behind the ships to below the player.
    for (const q of walls) {
      expect(Math.min(q[1]!, q[2]!)).toBeLessThan(-60);
      expect(Math.max(q[1]!, q[2]!)).toBeGreaterThan(7);
      expect(q[4]).toBeCloseTo(1);
    }
  });

  it('come in quickly and melt when their time is over, also when a boss breaks them', () => {
    const view = new GlassView();
    const w = emptyRun();
    Object.assign(w.glass, { left: 9, life: 9 });
    const open: number[] = [];
    for (let i = 0; i < 60; i++) {
      run(view, w, FRAME / 2);
      open.push(drawn(view).walls[0]?.[4] ?? 0);
    }
    expect(open[3]).toBeLessThan(0.5);
    expect(open.at(-1)).toBeCloseTo(1);
    for (let i = 1; i < open.length; i++) expect(open[i]!).toBeGreaterThanOrEqual(open[i - 1]!);
    w.glass.left = 0;
    run(view, w, 0.1);
    expect(drawn(view).walls).toHaveLength(2);
    run(view, w, 0.6);
    expect(drawn(view).walls).toEqual([]);
    expect(view.quads.mesh.visible).toBe(false);
  });

  it('have panes of one even brightness each', () => {
    // A value between two corners is never exactly the same for two pixels. A random number made of it is only noise.
    const { fragmentShader } = new GlassView().quads.mesh.material as ShaderMaterial;
    const seeds = [...fragmentShader.matchAll(/[^t] hash\(([^()]*)\)/g)].map((m) => m[1]!);
    expect(seeds.length).toBeGreaterThan(0);
    for (const seed of seeds) expect(seed).not.toMatch(/\bv[A-Z]/);
  });

  it('ring where a shot hits them', () => {
    const view = new GlassView();
    const w = emptyRun();
    Object.assign(w.glass, { left: 9, life: 9 });
    run(view, w, 1);
    view.handle({ t: 'glassHit', x: 20.1, z: -13 });
    run(view, w, 0.1);
    const { rings } = drawn(view);
    expect(rings).toHaveLength(1);
    expect(rings[0]![0]).toBeCloseTo(GLASS_X);
    expect(rings[0]![1]).toBeCloseTo(-13);
    run(view, w, 0.6);
    expect(drawn(view).rings).toEqual([]);
  });

  it('can take a whole curtain of shots at once', () => {
    const view = new GlassView();
    const w = emptyRun();
    Object.assign(w.glass, { left: 9, life: 9 });
    for (let i = 0; i < 200; i++) view.handle({ t: 'glassHit', x: -20.1, z: -i * 0.3 });
    run(view, w, FRAME);
    const { walls, rings } = drawn(view);
    expect(walls).toHaveLength(2);
    expect(rings.length).toBeGreaterThan(15);
    // The newest hits are the ones that stay.
    expect(Math.min(...rings.map((q) => q[1]!))).toBeCloseTo(-199 * 0.3, 3);
  });

  it('are gone when a new flight starts', () => {
    const view = new GlassView();
    const w = emptyRun();
    Object.assign(w.glass, { left: 9, life: 9 });
    run(view, w, 1);
    view.clear();
    view.update(emptyRun(), 0, FRAME);
    expect(drawn(view).walls).toEqual([]);
  });
});
