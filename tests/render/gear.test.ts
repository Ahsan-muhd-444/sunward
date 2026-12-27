import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FUSIONS, GIFTS, MAX_RANK, POWER_ORDER, readCard } from '@/content/powers';
import { SHIP_ORDER } from '@/content/ships';
import { WEAPON_ORDER } from '@/content/weapons';
import { gearEngines, gearGeometry, gearOf, type GearId } from '@/render/models/gear';
import { GATE_ICONS } from '@/render/views/gatesView';
import { CRATE_ICONS } from '@/render/views/pickupsView';
import type { Card, PickupId, PowerId } from '@/sim/types';

/** These two fly next to the plane, see friendsView.ts. */
const FRIENDS: readonly PowerId[] = ['wingmen', 'moons'];
const PARTS: readonly GearId[] = [
  ...POWER_ORDER.filter((id) => !FRIENDS.includes(id)),
  'canards',
  'blades',
  'crown',
  'fusion',
];

describe('parts on the plane', () => {
  describe.each(SHIP_ORDER)('%s', (ship) => {
    it.each(PARTS)('%s is a clean part, the same on the left and on the right', (id) => {
      for (let rank = 1; rank <= MAX_RANK; rank++) {
        const g = gearGeometry(ship, id, rank)!;
        for (const name of ['position', 'normal', 'color', 'aMat'])
          expect(g.getAttribute(name).array.every(Number.isFinite), `${name} at rank ${rank}`).toBe(true);
        expect(g.getAttribute('position').count / 3).toBeGreaterThan(20);
        g.computeBoundingBox();
        const { min, max } = g.boundingBox!;
        expect(Math.abs(min.x + max.x), `rank ${rank}`).toBeLessThan(0.05);
      }
    });
  });

  it('every power can be seen: it has a part, or it flies along', () => {
    for (const id of POWER_ORDER) expect(gearGeometry('kestrel', id, 1) === null, id).toBe(FRIENDS.includes(id));
  });

  it('every rank looks different from the one before', () => {
    const shape = (id: PowerId, rank: number): string => {
      const g = gearGeometry('kestrel', id, rank)!;
      const { min, max } = new Box3().setFromBufferAttribute(g.getAttribute('position') as never);
      return [g.getAttribute('position').count, ...min.toArray(), ...max.toArray()].join(' ');
    };
    for (const id of POWER_ORDER.filter((x) => !FRIENDS.includes(x)))
      expect(new Set([1, 2, 3].map((rank) => shape(id, rank))).size, id).toBe(3);
  });

  it('the fullest plane is still light enough for a phone', () => {
    const size = (id: GearId): number => (gearGeometry('bastion', id, 3)?.getAttribute('position').count ?? 0) / 3;
    const heaviest = POWER_ORDER.map(size)
      .sort((a, b) => b - a)
      .slice(0, 10);
    const grown = (['canards', 'blades', 'crown', 'fusion'] as const).map(size);
    expect([...heaviest, ...grown].reduce((a, b) => a + b)).toBeLessThan(34_000);
  });

  it('the plane grows with its powers', () => {
    const grown = (powers: Partial<Record<PowerId, number>>): string[] =>
      [...gearOf({ powers, fused: null, weapon: 'pulse' }).keys()].filter((id) => !(id in powers));
    expect(grown({ wings: 3 })).toEqual([]);
    expect(grown({ wings: 3, tempo: 1 })).toEqual(['canards']);
    expect(grown({ wings: 3, tempo: 3, burn: 3, rack: 1 })).toEqual(['canards', 'blades']);
    expect(grown({ wings: 3, tempo: 3, burn: 3, rack: 3, moons: 3, cells: 3 })).toEqual(['canards', 'blades', 'crown']);
  });

  it('gold rings only on the weapon that was melted', () => {
    const rings = (weapon: 'pulse' | 'arc'): boolean => gearOf({ powers: {}, fused: 'arc', weapon }).has('fusion');
    expect([rings('arc'), rings('pulse')]).toEqual([true, false]);
  });

  it('only the fire dash brings engines along', () => {
    expect(gearEngines('mistral', 'phase', 2)).toHaveLength(2);
    expect(gearEngines('mistral', 'rack', 2)).toHaveLength(0);
  });
});

describe('icons in 3D', () => {
  it('every card has its icon inside its gate', () => {
    const cards: Card[] = [
      ...POWER_ORDER.map((id): Card => ({ kind: 'power', id, ranks: 1 })),
      ...WEAPON_ORDER.map((id): Card => ({ kind: 'fusion', id })),
      ...(Object.keys(GIFTS) as (keyof typeof GIFTS)[]).map((id): Card => ({ kind: 'gift', id })),
    ];
    expect(Object.keys(FUSIONS)).toHaveLength(WEAPON_ORDER.length);
    for (const card of cards) expect(GATE_ICONS.list, card.id).toContain(readCard(card, 0).icon);
  });

  it('every crate has its icon', () => {
    const plain: PickupId[] = ['power', 'missile', 'drone', 'nova', 'shield', 'repair', 'life', 'star', 'salvage'];
    for (const id of [...plain, ...WEAPON_ORDER]) expect(CRATE_ICONS.list, id).toContain(id);
  });

  it.each([
    ['gates', GATE_ICONS],
    ['crates', CRATE_ICONS],
  ])('all icons of the %s fit into their picture, each one once', (_name, { list, grid }) => {
    expect(new Set(list).size).toBe(list.length);
    expect(list.length).toBeLessThanOrEqual(grid * grid);
  });
});
