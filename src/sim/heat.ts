/**
 * How far into the war a fight is. The first sector has heat 1, every sector after it one more, and endless
 * mode climbs a little with every wave and never stops. Everything that makes the same enemy stronger over time
 * comes from here, on top of the difficulty the player picked.
 */
export interface Heat {
  level: number;
  /** The same for everything that has to be dodged. It climbs more slowly than the level in the easier modes. */
  felt: number;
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

/** From the eighth level on every step is higher than the one before, up to a quarter more. */
const steeper = (n: number): number => Math.min(1.25, 1 + Math.max(0, n - 6) * 0.06);

/** `climb` says how much of the way up counts in the mode of this flight. Health always follows the plane. */
export const heatOf = (level: number, climb = 1): Heat => {
  const n = level - 1;
  const felt = n * climb * steeper(n);
  return {
    level,
    felt: 1 + felt,
    hp: 1 + 0.95 * n + 0.055 * n * n,
    boss: 1.4 + 0.45 * n,
    damage: 1 + 0.2 * felt,
    // These two have a limit. A shot has to be seen before it can be dodged.
    speed: Math.min(1.45, 1 + 0.045 * felt),
    rate: Math.min(2.3, 1 + 0.13 * felt),
  };
};

/** How many ships may attack at the same time, on top of what the mode allows in the first sector. */
export const moreAttackers = (heat: Heat): number => Math.min(6, Math.floor((heat.felt - 1) * 0.55));
