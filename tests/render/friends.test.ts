import { InstancedMesh, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { buildStats } from '@/content/ships';
import { Flames } from '@/render/views/flames';
import { FriendsView } from '@/render/views/friendsView';
import { World } from '@/sim/world';

/** The moons around a plane, seen by a camera that is `height` above the field. */
const moons = (height: number): { size: number; away: number }[] => {
  const w = new World({ seed: 1, mode: 'demo', sector: 'rime', difficulty: 'cadet', stats: buildStats('kestrel', {}) });
  w.player.powers = { moons: 3 };
  Object.assign(w.player, { x: 0, px: 0, z: 0, pz: 0 });
  const view = new FriendsView();
  view.reset(w);
  view.update(w, 1, 0, 0, new Flames(), height);
  const mesh = view.group.children.filter((c) => c instanceof InstancedMesh)[1]!;
  return Array.from({ length: mesh.count }, (_, i) => {
    const m = new Matrix4();
    mesh.getMatrixAt(i, m);
    const place = new Vector3().setFromMatrixPosition(m);
    return { size: new Vector3().setFromMatrixScale(m).x, away: Math.hypot(place.x, place.z) };
  });
};

describe('moons around the plane', () => {
  it('in flight they are as big as the circle that hits', () => {
    expect(moons(24)).toHaveLength(3);
    for (const { size, away } of moons(24)) expect([size, away]).toEqual([expect.closeTo(1), expect.closeTo(3.5)]);
  });

  it('close up they are small, so that they do not hide the plane', () => {
    expect(moons(2.5)).toHaveLength(3);
    for (const { size } of moons(2.5)) expect(size).toBeLessThan(0.6);
  });
});
