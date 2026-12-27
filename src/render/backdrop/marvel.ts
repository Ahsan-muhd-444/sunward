import type { SectorId } from '@/sim/types';
import { BlackHole } from './blackHole';
import type { Marvel, MarvelParts } from './common';
import { GlassSea } from './glassSea';
import { Hive } from './hive';
import type { SectorLook } from './looks';
import { Pulsar } from './pulsar';
import { Wake } from './wake';

export type { Marvel } from './common';

/** Builds what a level is remembered for, or nothing if it has no such thing. */
export const createMarvel = (look: SectorLook, parts: MarvelParts): Marvel | null => {
  const { marvel } = look;
  switch (marvel?.kind) {
    case 'hive':
      return new Hive(look);
    case 'sea':
      return new GlassSea(look, parts);
    case 'wake':
      return new Wake(marvel, parts.width);
    case 'pulsar':
      return new Pulsar(marvel);
    case 'hole':
      return new BlackHole(marvel, parts);
    default:
      return null;
  }
};

/** Behind the last level the stars come back while the black hole gives its light away. */
export const starlightOf = (sector: SectorId, sunFree: number): number => (sector === 'horizon' ? 1 + sunFree : 1);
