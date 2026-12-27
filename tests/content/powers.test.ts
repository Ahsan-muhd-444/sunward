import { describe, expect, it } from 'vitest';
import { ICONS } from '@/content/icons';
import { FUSIONS, OPENS, POWER_ORDER, POWERS, SUNS } from '@/content/powers';
import { SECTOR_ORDER } from '@/content/sectors';
import { WEAPON_ORDER, WEAPONS } from '@/content/weapons';
import type { PowerId, SectorId } from '@/sim/types';

describe('powers', () => {
  it('there are many of them, in every family', () => {
    expect(POWER_ORDER.length).toBeGreaterThanOrEqual(20);
    expect(new Set(POWER_ORDER).size).toBe(POWER_ORDER.length);
    for (const family of ['guns', 'friends', 'guard', 'sun'] as const)
      expect(POWER_ORDER.filter((id) => POWERS[id].family === family).length, family).toBeGreaterThanOrEqual(4);
    expect(WEAPON_ORDER.length).toBeGreaterThanOrEqual(7);
  });

  it.each(POWER_ORDER)('%s can be read at a glance', (id) => {
    const p = POWERS[id];
    expect(p.ranks).toHaveLength(3);
    // Every rank says something new, or nobody knows why to take it again.
    expect(new Set(p.ranks).size).toBe(3);
    expect(p.name.length).toBeLessThan(15);
    for (const text of p.ranks) {
      expect(text, text).toMatch(/^[A-Z0-9].*\.$/);
      expect(text, text).not.toMatch(/ {2}|\u2014/);
      expect(text.length, text).toBeLessThan(72);
    }
    expect(ICONS[p.icon]).toBeDefined();
  });

  it('every one looks different', () => {
    const icons = [...POWER_ORDER.map((id) => ICONS[POWERS[id].icon]), ...WEAPON_ORDER.map((id) => ICONS[id])];
    expect(new Set(icons).size).toBe(icons.length);
  });

  it('every weapon melts together with a power of its own', () => {
    const partners = WEAPON_ORDER.map((id) => FUSIONS[id].partner);
    expect(new Set(partners).size).toBe(WEAPON_ORDER.length);
    for (const id of WEAPON_ORDER) {
      expect(POWERS[FUSIONS[id].partner]).toBeDefined();
      expect(FUSIONS[id].name).not.toBe(WEAPONS[id].name);
      expect(FUSIONS[id].text, FUSIONS[id].text).toMatch(/^[A-Z].*\.$/);
    }
  });

  it('the powers of the sun take the place of the Nova', () => {
    for (const id of SUNS) if (id !== 'nova') expect(POWERS[id].family).toBe('sun');
    expect(SUNS).toHaveLength(4);
  });
});

describe('what opens on the way', () => {
  const steps = [OPENS.start, ...SECTOR_ORDER.map((id) => OPENS[id])];

  it('everything opens once and only once', () => {
    expect(steps.flatMap((s) => s.powers).sort()).toEqual([...POWER_ORDER].sort());
    expect(steps.flatMap((s) => s.weapons).sort()).toEqual([...WEAPON_ORDER].sort());
  });

  it('there is a real choice from the first flight on', () => {
    const { powers } = OPENS.start;
    const strong = powers.filter((id) => ['guns', 'friends'].includes(POWERS[id].family));
    expect(strong.length).toBeGreaterThanOrEqual(4);
    expect(powers.length - strong.length).toBeGreaterThanOrEqual(3);
  });

  const added = (id: SectorId): number => OPENS[id].powers.length + OPENS[id].weapons.length;

  it('every level has something new to look forward to, the first ones more than one thing', () => {
    for (const id of SECTOR_ORDER) expect(added(id), id).toBeGreaterThan(SECTOR_ORDER.indexOf(id) < 5 ? 1 : 0);
  });

  it('never more at once than the page after the flight can show', () => {
    for (const id of SECTOR_ORDER) expect(added(id), id).toBeLessThanOrEqual(4);
  });

  it('whoever opens a weapon can also melt it, and does not have to wait for its partner', () => {
    const open = new Set<PowerId>(OPENS.start.powers);
    for (const id of SECTOR_ORDER) {
      for (const p of OPENS[id].powers) open.add(p);
      for (const gun of OPENS[id].weapons)
        expect(open, `${FUSIONS[gun].partner} for ${gun}`).toContain(FUSIONS[gun].partner);
    }
  });
});
