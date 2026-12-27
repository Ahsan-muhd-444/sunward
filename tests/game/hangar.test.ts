import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { HangarScene } from '@/game/menuScenes';
import { shipModel } from '@/render/models/playerShips';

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

describe('hangar', () => {
  for (const ship of ['kestrel', 'mistral', 'bastion'] as const) {
    it.each(SPACES)(`the whole ${ship} stands next to the workshop $where`, ({ box, window: [w, h] }) => {
      const scene = new HangarScene('rime', ship, 'pulse', 0);
      scene.fit(box, w, h);
      const corners = shipModel(ship).geometry.getAttribute('position');
      const p = new Vector3();

      // It turns all the time, so this looks at it from all sides.
      const outside: string[] = [];
      for (let i = 0; i < 40; i++) {
        scene.frame(1);
        const view = camera(scene, w, h);
        let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
        for (let c = 0; c < corners.count; c++) {
          p.fromBufferAttribute(corners, c).project(view);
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
    const scene = new HangarScene('rime', 'kestrel', 'pulse', 0);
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
});
