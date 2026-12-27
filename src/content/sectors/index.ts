import type { SectorId } from '@/sim/types';
import { beacon } from './beacon';
import { cinder } from './cinder';
import { corona } from './corona';
import type { SectorDef } from './def';
import { ORDER } from './endless';
import { foundry } from './foundry';
import { glass } from './glass';
import { horizon } from './horizon';
import { nest } from './nest';
import { rime } from './rime';
import { tempest } from './tempest';
import { wake } from './wake';

export type { SectorDef } from './def';
export { endless, ENDLESS_BOSS_EVERY, endlessSector } from './endless';

export const SECTORS: Record<SectorId, SectorDef> = {
  rime,
  tempest,
  foundry,
  cinder,
  corona,
  wake,
  beacon,
  nest,
  glass,
  horizon,
};

export const SECTOR_ORDER = ORDER;
