import type { SfxId } from '@/audio/sfx/recipes';
import { app } from '@/game/app';

/** Plays a menu sound. */
export const sfx = (id: SfxId, rate = 1): void => app.engine?.sound.ui(id, rate);
