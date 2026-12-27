/**
 * How far into the war a fight is. The first sector has heat 1, every sector after it one more, and endless
 * mode climbs a little with every wave and never stops. Everything that makes the same enemy stronger over time
 * comes from here, on top of the difficulty the player picked.
 */
export interface Heat {
  level: number;
  /** Health of enemies and rocks. It grows about as fast as the plane gets stronger on the way. */
  hp: number;
  /** Health of bosses. It grows slower: a later boss should be harder, not endless. */
  boss: number;
  /** Damage of everything that can hit the ship. */
  damage: number;
  /** Speed of enemy shots. */
  speed: number;
  /** How often they attack. */
  rate: number;
}

/** However angry the enemy gets, a warning keeps at least this much of its time. */
const SHORTEST = 0.75;

/**
 * How long a warning stays before the attack comes. A faster enemy (`tempo`) warns for a shorter time, but only about
 * a third as much shorter, and not without end: what one cannot see coming is not hard, only unfair.
 */
export const warning = (seconds: number, tempo: number): number => seconds * Math.max(SHORTEST, tempo ** -0.36);

export const heatOf = (level: number): Heat => {
  const n = level - 1;
  return {
    level,
    hp: 1 + 0.95 * n + 0.055 * n * n,
    boss: 1.4 + 0.45 * n,
    damage: 1 + 0.2 * n,
    // These two have a limit. A shot has to be seen before it can be dodged.
    speed: Math.min(1.46, 1.04 + 0.045 * n),
    rate: Math.min(2.3, 1.15 + 0.12 * n),
  };
};
