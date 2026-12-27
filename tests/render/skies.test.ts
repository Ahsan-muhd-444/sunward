import {
  BufferGeometry,
  Mesh,
  Points,
  ShaderMaterial,
  WebGLCoordinateSystem,
  type Object3D,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { describe, expect, it } from 'vitest';
import { SECTOR_ORDER } from '@/content/sectors';
import { LOOKS, toward } from '@/render/backdrop/looks';
import { createMarvel, starlightOf, type Marvel } from '@/render/backdrop/marvel';
import { Sky } from '@/render/backdrop/sky';
import { FIRST_NEW, Stars } from '@/render/backdrop/stars';
import { calmShared } from '@/render/calm';
import { Scenery } from '@/render/views/scenery';
import type { SectorId } from '@/sim/types';

/** The levels behind the sun. Each of them has one thing that a player remembers it for. */
const NEW: readonly SectorId[] = ['wake', 'beacon', 'nest', 'glass', 'horizon'];

/** Paints nothing, but remembers what it was asked to paint on. */
const noCard = (): { renderer: WebGLRenderer; painted: Set<WebGLRenderTarget> } => {
  const painted = new Set<WebGLRenderTarget>();
  const renderer = {
    setRenderTarget: (t: WebGLRenderTarget | null) => void (t && painted.add(t)),
    getRenderTarget: () => null,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    render: () => {},
    xr: { enabled: false },
    coordinateSystem: WebGLCoordinateSystem,
  } as unknown as WebGLRenderer;
  return { renderer, painted };
};
const { renderer } = noCard();

const marvelOf = (id: SectorId, card = renderer): Marvel => {
  const marvel = createMarvel(LOOKS[id], { renderer: card, width: 64, sky: new Sky(card, 16) });
  if (!marvel) throw new Error(`${id} has no marvel`);
  return marvel;
};

type Drawn = Mesh<BufferGeometry, ShaderMaterial> | Points<BufferGeometry, ShaderMaterial>;
const parts = (root: Object3D): Drawn[] => {
  const list: Drawn[] = [];
  root.traverse((o) => void ((o instanceof Mesh || o instanceof Points) && list.push(o as Drawn)));
  return list;
};
const uniform = (root: Object3D, name: string): number =>
  parts(root).find((p) => name in p.material.uniforms)!.material.uniforms[name]!.value as number;

/** All colours of a look with the path that leads to them. */
const colours = (o: object, path = ''): [string, number][] =>
  Object.entries(o).flatMap(([key, v]): [string, number][] => {
    const at = path ? `${path}.${key}` : key;
    if (typeof v === 'object' && v !== null) return colours(v as object, at);
    const isColour = /deep|gas|color|sky|ground|atmosphere$|base|light|vein$|shadows|highlights|lid|glow$/i.test(at);
    return typeof v === 'number' && isColour && Number.isInteger(v) && v > 0xff ? [[at, v]] : [];
  });
const numbers = (o: object): number[] =>
  Object.values(o).flatMap((v) => (typeof v === 'number' ? [v] : typeof v === 'object' && v ? numbers(v) : []));

const hue = (c: number): { angle: number; saturation: number } => {
  const [r, g, b] = [(c >> 16) & 255, (c >> 8) & 255, c & 255] as const;
  const high = Math.max(r, g, b);
  const span = high - Math.min(r, g, b);
  if (span === 0) return { angle: 0, saturation: 0 };
  const part = high === r ? ((g - b) / span + 6) % 6 : high === g ? (b - r) / span + 2 : (r - g) / span + 4;
  return { angle: part * 60, saturation: span / high };
};

describe('every level is a place of its own', () => {
  it.each(SECTOR_ORDER)('%s has a complete look', (id) => {
    const look = LOOKS[id];
    for (const part of ['sky', 'sun', 'key', 'fill', 'rim', 'haze', 'rock', 'dust', 'grade'] as const)
      expect(look[part], part).toBeTypeOf('object');
    expect(numbers(look).every(Number.isFinite)).toBe(true);
    expect(Math.hypot(...look.key.dir)).toBeGreaterThan(0.5);
    expect(look.grade.exposure).toBeGreaterThan(0.5);
  });

  it('the levels behind the sun have one marvel each, and no two have the same', () => {
    const kinds = NEW.map((id) => LOOKS[id].marvel?.kind);
    expect(kinds).not.toContain(undefined);
    expect(new Set(kinds).size).toBe(NEW.length);
  });

  it('what drifts past there is new, too', () => {
    const before = SECTOR_ORDER.filter((id) => !NEW.includes(id)).map((id) => LOOKS[id].scenery);
    const now = NEW.map((id) => LOOKS[id].scenery);
    expect(new Set(now).size).toBe(NEW.length);
    expect(now.filter((s) => before.includes(s))).toEqual([]);
  });

  it.each(NEW)('%s steps back far enough in a fight', (id) => {
    expect(LOOKS[id].dim).toBeGreaterThan(1.4);
  });

  it.each(NEW)('%s has no purple in it', (id) => {
    const list = colours(LOOKS[id]);
    expect(list.length).toBeGreaterThan(15);
    const purple = list.filter(([, c]) => {
      const { angle, saturation } = hue(c);
      return saturation > 0.12 && angle > 232 && angle < 345;
    });
    expect(purple.map(([at, c]) => `${at} ${c.toString(16)}`)).toEqual([]);
  });
});

describe('a marvel', () => {
  it('stands only behind the levels of the second chapter', () => {
    const card = noCard();
    for (const id of SECTOR_ORDER.filter((s) => !NEW.includes(s)))
      expect(
        createMarvel(LOOKS[id], { renderer: card.renderer, width: 64, sky: new Sky(card.renderer, 16) }),
      ).toBeNull();
  });

  it.each(NEW)('of %s steps back in a fight, all of it', (id) => {
    const marvel = marvelOf(id);
    const list = parts(marvel.group);
    expect(list.length).toBeGreaterThan(0);
    for (const { material } of list) {
      // Without this the shader is as bright in a fight as on the title.
      expect(material.fragmentShader, material.name).toContain('calm(');
      expect(material.uniforms.uCalm, material.name).toBe(calmShared.uCalm);
      expect(material.uniforms.uDim, material.name).toBe(calmShared.uDim);
    }
    marvel.dispose();
  });

  it.each(NEW)('of %s moves, but only a little from one picture to the next', (id) => {
    const marvel = marvelOf(id);
    let last = NaN;
    for (let t = 0; t < 30; t += 1 / 30) {
      marvel.update(t, 1, 0);
      const now = uniform(marvel.group, 'uTime');
      if (!Number.isNaN(last)) {
        expect(now).toBeGreaterThan(last);
        expect(now - last).toBeLessThan(0.05);
      }
      last = now;
    }
    marvel.dispose();
  });

  it.each(NEW)('of %s gives back what it took from the graphics card', (id) => {
    // The first material of a kind stays, so that its shader does not have to be built again.
    marvelOf(id).dispose();
    const card = noCard();
    const sky = new Sky(card.renderer, 16);
    const marvel = createMarvel(LOOKS[id], { renderer: card.renderer, width: 64, sky })!;
    const waiting = new Set<object>();
    const wait = (thing: { addEventListener: (type: 'dispose', f: () => void) => void }): void => {
      waiting.add(thing);
      thing.addEventListener('dispose', () => waiting.delete(thing));
    };
    for (const { geometry, material } of parts(marvel.group)) {
      // The sea shows the stars of the sky a second time. They still belong to the sky.
      if (geometry !== sky.stars.mesh.geometry) wait(geometry);
      wait(material);
    }
    for (const target of card.painted) wait(target);
    expect(waiting.size).toBeGreaterThan(1);
    marvel.dispose();
    expect([...waiting].map((x) => (x as { name?: string }).name ?? x.constructor.name)).toEqual([]);
  });

  it('of the last level gives its light back when Nyx is gone', () => {
    const hole = marvelOf('horizon');
    hole.burst = 0;
    expect(uniform(hole.group, 'uFree')).toBe(0);
    hole.burst = 0.6;
    expect(uniform(hole.group, 'uFree')).toBe(0.6);
    hole.dispose();
  });

  it('is the light of its place where there is no other sun', () => {
    expect(NEW.filter((id) => marvelOf(id).shines)).toEqual(['beacon', 'horizon']);
  });
});

describe('the wake', () => {
  it('has pieces of the shell on the title, and nothing solid in a fight', () => {
    const wake = marvelOf('wake');
    const pieces = parts(wake.group).find((p) => p.material.name === 'wake-pieces')!;
    wake.update(1, 1, 0);
    expect(pieces.visible).toBe(true);
    wake.update(2, 1, 1);
    expect(pieces.visible).toBe(false);
    wake.dispose();
  });
});

describe('the beacon', () => {
  it('turns without a jump when a fight begins, and more slowly during the fight', () => {
    const beacon = marvelOf('beacon');
    const turned = (from: number, seconds: number, calm: (k: number) => number): number => {
      const start = uniform(beacon.group, 'uPhase');
      let last = start;
      for (let t = 0; t < seconds; t += 1 / 60) {
        beacon.update(from + t, 1, calm(t / seconds));
        const now = uniform(beacon.group, 'uPhase');
        expect(now - last).toBeGreaterThanOrEqual(0);
        expect(now - last).toBeLessThan(0.03);
        last = now;
      }
      return last - start;
    };
    beacon.update(0, 1, 0);
    const free = turned(0, 4, () => 0);
    turned(4, 1, (k) => k);
    const fight = turned(5, 4, () => 1);
    expect(fight).toBeGreaterThan(0.1);
    expect(fight).toBeLessThan(free * 0.6);
    beacon.dispose();
  });

  it('never flashes: the light on the planet swells and fades', () => {
    const beacon = marvelOf('beacon');
    let last = NaN;
    let [low, high, step] = [9, 0, 0];
    for (let t = 0; t < 40; t += 1 / 60) {
      beacon.update(t, 1, 0);
      const now = beacon.flash;
      low = Math.min(low, now);
      high = Math.max(high, now);
      if (!Number.isNaN(last)) step = Math.max(step, Math.abs(now - last));
      last = now;
    }
    expect(high).toBeGreaterThan(0.8);
    expect(low).toBeLessThan(0.1);
    // At 60 pictures a second it needs at least a third of a second from dark to bright.
    expect(step).toBeLessThan(0.05);
    beacon.dispose();
  });
});

describe('the glass sea', () => {
  it('mirrors the very stars that stand above it', () => {
    const sky = new Sky(renderer, 16);
    const sea = createMarvel(LOOKS.glass, { renderer, width: 64, sky })!;
    const mirrored = parts(sea.group).find((p) => p instanceof Points)!;
    expect(mirrored.geometry).toBe(sky.stars.mesh.geometry);
    expect(mirrored.material.uniforms.uStarlight).toBe(sky.stars.mesh.material.uniforms.uStarlight);
    sea.dispose();
  });

  it('covers the sky, so the sky behind it is never painted', () => {
    const sky = new Sky(renderer, 16);
    const sea = createMarvel(LOOKS.glass, { renderer, width: 64, sky })!;
    const water = parts(sea.group).find((p) => p instanceof Mesh)!;
    expect(water.renderOrder).toBeLessThan(sky.mesh.renderOrder);
    expect(water.material.depthWrite).toBe(true);
    expect(sky.mesh.material.depthTest).toBe(true);
    sea.dispose();
  });
});

describe('starlight', () => {
  const births = (stars: Stars): [number, number][] => {
    const a = stars.mesh.geometry.getAttribute('aBirth');
    return Array.from({ length: a.count }, (_, i) => [a.getX(i), a.getY(i)]);
  };
  const drawn = (stars: Stars): number => stars.mesh.geometry.drawRange.count;

  it('is a normal sky at 1: all the old stars, none of the new ones', () => {
    const stars = new Stars();
    stars.starlight = 1;
    const all = births(stars);
    expect(drawn(stars)).toBe(FIRST_NEW);
    expect(all.length).toBeGreaterThan(FIRST_NEW * 2);
    expect(all.slice(0, FIRST_NEW).every(([first]) => first < 0.97)).toBe(true);
    expect(all.slice(FIRST_NEW).every(([first, full]) => first > 2 && full >= 1)).toBe(true);
  });

  it('is empty at 0', () => {
    const stars = new Stars();
    stars.starlight = 0;
    expect(stars.mesh.visible).toBe(false);
    stars.starlight = 0.01;
    expect(stars.mesh.visible).toBe(true);
  });

  it('brings the new stars back one after the other', () => {
    const stars = new Stars();
    stars.starlight = 1.001;
    expect(drawn(stars)).toBe(births(stars).length);
    const times = births(stars)
      .slice(FIRST_NEW)
      .map(([, full]) => full);
    expect(Math.min(...times)).toBeLessThan(1.02);
    expect(Math.max(...times)).toBeLessThan(1.97);
    // In every twentieth of the way a few of them appear, and never a whole crowd.
    for (let from = 1; from < 1.94; from += 0.05) {
      const n = times.filter((t) => t >= from && t < from + 0.05).length / times.length;
      expect(n, `from ${from.toFixed(2)}`).toBeGreaterThan(0.02);
      expect(n, `from ${from.toFixed(2)}`).toBeLessThan(0.1);
    }
  });

  it('a level with a dark sky gets its full light only when the stars come back', () => {
    const stars = new Stars();
    stars.power = 0.05;
    const { uPower, uFull } = stars.mesh.material.uniforms;
    expect(uFull!.value).toBeGreaterThan((uPower!.value as number) * 10);
    stars.power = 1;
    expect(uFull!.value).toBeCloseTo(uPower!.value as number);
  });

  it('rises with the light of the black hole, and nowhere else', () => {
    expect(starlightOf('horizon', 0)).toBe(1);
    expect(starlightOf('horizon', 0.5)).toBe(1.5);
    expect(starlightOf('horizon', 1)).toBe(2);
    expect(starlightOf('corona', 1)).toBe(1);
  });

  it('the last level is nearly without stars until then', () => {
    expect(LOOKS.horizon.sky.stars).toBeLessThan(0.15);
    expect(LOOKS.horizon.sky.faint).toBeLessThan(0.15);
  });
});

describe('what drifts past below the fight', () => {
  it.each(NEW)('%s: is there on the title, and hardly to be seen in a fight', (id) => {
    const scenery = new Scenery();
    scenery.setLook(LOOKS[id], 1);
    const motes = (): Drawn => parts(scenery.group).find((p) => p.material.name?.startsWith('motes'))!;
    scenery.update(1 / 30, 1, 0, false, 0);
    expect(motes().visible).toBe(true);
    const free = motes().material.uniforms.uPower!.value as number;
    scenery.update(1 / 30, 1, 1 / 30, false, 1);
    const fight = motes().visible ? (motes().material.uniforms.uPower!.value as number) : 0;
    expect(free).toBeGreaterThan(0);
    expect(fight).toBeLessThan(free * 0.4);
    scenery.dispose();
  });

  it('is gone when the ship travels on to an old level', () => {
    const scenery = new Scenery();
    scenery.setLook(LOOKS.wake, 1);
    scenery.setLook(LOOKS.rime, 1);
    scenery.update(1 / 30, 1, 0, false, 0);
    expect(parts(scenery.group).filter((p) => p.material.name?.startsWith('motes'))).toEqual([]);
    scenery.dispose();
  });
});

describe('the sky', () => {
  it('bends the stars around the black hole, and only there', () => {
    const sky = new Sky(renderer, 16);
    const { uLens } = sky.stars.mesh.material.uniforms;
    const bent = SECTOR_ORDER.filter((id) => {
      sky.bend(LOOKS[id]);
      return uLens!.value.w > 0;
    });
    expect(bent).toEqual(['horizon']);
    sky.bend(LOOKS.horizon);
    expect(uLens!.value.w).toBeGreaterThan(0.01);
    // The lens lies exactly behind the hole.
    const { marvel } = LOOKS.horizon;
    expect(uLens!.value.toArray().slice(0, 3)).toEqual(toward(marvel!.yaw, marvel!.pitch));
  });

  it('keeps its faint stars in a layer of their own, so that they can go out as well', () => {
    const sky = new Sky(renderer, 16);
    sky.starlight = 0;
    expect(sky.mesh.material.uniforms.uFaint!.value).toBe(0);
    sky.starlight = 1;
    expect(sky.mesh.material.uniforms.uFaint!.value).toBe(1);
  });
});
