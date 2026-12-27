import type { PostQuality } from './post';

export type QualityId = 'low' | 'medium' | 'high' | 'ultra';

export interface QualityDef extends PostQuality {
  id: QualityId;
  name: string;
  /** Highest pixel ratio that is used, on top of the adaptive resolution. */
  pixelRatio: number;
  /** Size of the shadow map. 0 turns shadows off. */
  shadow: number;
  sky: number;
  planet: number;
  /** 0..1, amount of scenery, dust and debris. */
  density: number;
  lights: number;
}

export const QUALITIES: Record<QualityId, QualityDef> = {
  low: {
    id: 'low',
    name: 'Low',
    pixelRatio: 0.8,
    samples: 0,
    bloomLevels: 4,
    shafts: false,
    distortion: false,
    fxaa: true,
    compact: true,
    shadow: 0,
    sky: 512,
    planet: 1024,
    density: 0.4,
    lights: 2,
  },
  medium: {
    id: 'medium',
    name: 'Medium',
    pixelRatio: 1,
    samples: 0,
    bloomLevels: 5,
    shafts: true,
    distortion: true,
    fxaa: true,
    compact: true,
    shadow: 1024,
    sky: 1024,
    planet: 2048,
    density: 0.7,
    lights: 4,
  },
  high: {
    id: 'high',
    name: 'High',
    pixelRatio: 1.25,
    samples: 4,
    bloomLevels: 6,
    shafts: true,
    distortion: true,
    fxaa: false,
    compact: false,
    shadow: 2048,
    sky: 1024,
    planet: 4096,
    density: 1,
    lights: 6,
  },
  ultra: {
    id: 'ultra',
    name: 'Ultra',
    pixelRatio: 2,
    samples: 4,
    bloomLevels: 7,
    shafts: true,
    distortion: true,
    fxaa: true,
    compact: false,
    shadow: 4096,
    sky: 2048,
    planet: 4096,
    density: 1,
    lights: 8,
  },
};

export const QUALITY_ORDER: readonly QualityId[] = ['low', 'medium', 'high', 'ultra'];
