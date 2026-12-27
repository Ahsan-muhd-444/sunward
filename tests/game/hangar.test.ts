import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DemoScene, HangarScene } from '@/game/menuScenes';
import { skyFor } from '@/game/profile';
import { gearGeometry, gearOf } from '@/render/models/gear';
import { shipModel } from '@/render/models/playerShips';
import type { Card, PowerId, ShipId } from '@/sim/types';

/** What is free for the ship between the title, the workshop and its own name, and the window around it. */
const SPACES = [
  { where: 'on a wide screen', box: { left: 0, top: 0, width: 1247, height: 1080 }, window: [1920, 1080] },
  { where: 'in half of a screen', box: { left: 0, top: 73, width: 451, height: 599 }, window: [960, 1040] },
  { where: 'in a quarter of a screen', box: { left: 0, top: 62, width: 530, height: 227 }, window: [960, 540] },
  { where: 'on a tablet', box: { left: 0, top: 62, width: 594, height: 395 }, window: [1024, 768] },
  { where: 'on an upright tablet', box: { left: 0, top: 77, width: 820, height: 279 }, window: [820, 1180] },
  { where: 'in a small upright window', box: { left: 0, top: 62, width: 600, height: 170 }, window: [600, 800] },
  { where: 'on a phone', box: { left: 0, top: 51, width: 386, height: 178 }, window: [844, 390] },
  {
    where: 'on a phone with the bar of its browser',
    box: { left: 0, top: 51, width: 351, height: 156 },
    window: [812, 325],
  },
  { where: 'on a small phone', box: { left: 0, top: 51, width: 235, height: 138 }, window: [667, 331] },
] as const;

const camera = (scene: HangarScene, width: number, height: number): PerspectiveCamera => {
  const c = new PerspectiveCamera(scene.pose.fov, width / height);
  c.position.copy(scene.pose.pos);
  c.lookAt(scene.pose.look);
  c.updateMatrixWorld();
  return c;
};

const power = (id: PowerId, ranks = 1): Card => ({ kind: 'power', id, ranks });
/** The sky of somebody who has not won anything yet. */
const START = skyFor({ finished: false, starsBack: false }, 'rime');

/** What a plane can wear, from nothing to the biggest parts there are. */
const DRESSES: Record<string, Card[]> = {
  '': [],
  ' with guns on its wings': [power('wings', 3)],
  ' with everything': (['wings', 'heavy', 'rack', 'shatter', 'phase', 'storm', 'cells', 'burn'] as const).map((id) =>
    power(id, 3),
  ),
};

/** The outer corners of a plane and its parts. Thousands of corners in the middle would only cost time. */
const cornersOf = (ship: ShipId, scene: HangarScene): Vector3[] => {
  const parts = [...gearOf(scene.world.player)].map(([id, rank]) => gearGeometry(ship, id, rank));
  const found = new Map<string, Vector3>();
  for (const geometry of [shipModel(ship).geometry, ...parts]) {
    const all = geometry?.getAttribute('position');
    for (let i = 0; i < (all?.count ?? 0); i++) {
      const p = new Vector3().fromBufferAttribute(all!, i);
      if (Math.hypot(p.x, p.z) > 1.4 || p.y > 0.5)
        found.set(
          p
            .toArray()
            .map((v) => v.toFixed(1))
            .join(),
          p,
        );
    }
  }
  return [...found.values()];
};

describe('hangar', () => {
  for (const [ship, dress] of (['kestrel', 'mistral', 'bastion'] as const).flatMap((s) =>
    Object.keys(DRESSES).map((d) => [s, d] as const),
  )) {
    it.each(SPACES)(`the whole ${ship}${dress} stands next to the workshop $where`, ({ box, window: [w, h] }) => {
      const scene = new HangarScene('rime', ship, 'pulse', START, DRESSES[dress]);
      scene.fit(box, w, h);
      const corners = cornersOf(ship, scene);
      const p = new Vector3();

      // It turns all the time, so this looks at it from all sides.
      const outside: string[] = [];
      for (let i = 0; i < 40; i++) {
        scene.frame(1);
        const view = camera(scene, w, h);
        let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
        for (const corner of corners) {
          p.copy(corner).project(view);
          left = Math.min(left, ((p.x + 1) / 2) * w);
          right = Math.max(right, ((p.x + 1) / 2) * w);
          top = Math.min(top, ((1 - p.y) / 2) * h);
          bottom = Math.max(bottom, ((1 - p.y) / 2) * h);
        }
        if (left < box.left || right > box.left + box.width || top < box.top || bottom > box.top + box.height)
          outside.push([left, right, top, bottom].map(Math.round).join(' '));
      }
      expect(outside).toEqual([]);
    });
  }

  it.each(SPACES)('the ship stays in its place while the player turns it $where', ({ box, window: [w, h] }) => {
    const scene = new HangarScene('rime', 'kestrel', 'pulse', START);
    scene.fit(box, w, h);
    const p = new Vector3();
    // From below, from the side and from straight above, as far as it goes.
    for (const pull of [-2000, 200, 150, 100, 2000]) {
      for (let i = 0; i < 12; i++) {
        scene.drag(170, i === 0 ? pull : 0);
        p.set(0, 0, 0).project(camera(scene, w, h));
        expect(Math.abs(((p.x + 1) / 2) * w - box.left - box.width / 2)).toBeLessThan(box.width * 0.2);
        expect(Math.abs(((1 - p.y) / 2) * h - box.top - box.height / 2)).toBeLessThan(box.height * 0.2);
      }
    }
  });

  it('the ship wears everything from the power road, and changes with it', () => {
    const scene = new HangarScene('rime', 'kestrel', 'pulse', START, [power('wings'), power('cells'), power('wings')]);
    expect(scene.world.player.powers).toEqual({ wings: 2, cells: 1 });
    scene.dress('arc', [power('storm'), { kind: 'fusion', id: 'arc' }]);
    expect(scene.world.player).toMatchObject({ powers: { storm: 1 }, weapon: 'arc', fused: 'arc', sun: 'nova' });
  });

  it('the camera glides back when the plane gets longer parts, it does not jump', () => {
    const scene = new HangarScene('rime', 'kestrel', 'pulse', START);
    scene.fit({ left: 0, top: 51, width: 386, height: 178 }, 844, 390);
    scene.frame(1 / 60);
    const near = scene.pose.pos.length();
    scene.dress('pulse', [power('wings', 3)]);
    scene.frame(1 / 60);
    expect(scene.pose.pos.length() - near).toBeLessThan(0.4);
    for (let i = 0; i < 120; i++) scene.frame(1 / 60);
    expect(scene.pose.pos.length() - near).toBeGreaterThan(1.5);
  });

  it('its moons go around it', () => {
    const scene = new HangarScene('rime', 'kestrel', 'pulse', START, [power('moons')]);
    const { moonA } = scene.world.player;
    for (let i = 0; i < 60; i++) scene.frame(1 / 60);
    expect(scene.world.player.moonA).toBeGreaterThan(moonA + 0.5);
  });

  it('stands under the sky that the player has won', () => {
    const won = { finished: true, starsBack: true };
    const scene = new HangarScene('horizon', 'kestrel', 'pulse', skyFor(won, 'horizon'));
    expect(scene).toMatchObject({ sunFree: 1, starlight: 2 });
    // Another ship on the stage does not change the sky.
    expect(new HangarScene('horizon', 'mistral', 'arc', scene, [], scene)).toMatchObject({ sunFree: 1, starlight: 2 });
  });
});

describe('behind the menus', () => {
  it('the light changes with the place that is chosen on the chart', () => {
    const before = { finished: true, starsBack: false };
    const demo = new DemoScene('corona', 'kestrel', 'pulse', skyFor(before, 'corona'));
    expect(demo).toMatchObject({ sunFree: 1, starlight: 1 });
    // The sun is free, but the hole behind it is still hungry.
    demo.shine(skyFor(before, 'horizon'));
    expect(demo).toMatchObject({ sunFree: 0, starlight: 1 });
    demo.shine(skyFor({ finished: true, starsBack: true }, 'horizon'));
    expect(demo).toMatchObject({ sunFree: 1, starlight: 2 });
  });
});
