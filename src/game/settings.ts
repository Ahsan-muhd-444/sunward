import type { CameraMode } from '@/render/cameraRig';
import type { QualityId } from '@/render/quality';
import type { PlayerInput } from '@/sim/types';
import { isRecord, load, num, oneOf, save } from './storage';
import { Store } from './store';

export type Action = 'up' | 'down' | 'left' | 'right' | 'fire' | 'dash' | 'nova' | 'overdrive' | 'camera' | 'pause';

export const ACTIONS: readonly { id: Action; name: string }[] = [
  { id: 'up', name: 'Forward' },
  { id: 'down', name: 'Back' },
  { id: 'left', name: 'Left' },
  { id: 'right', name: 'Right' },
  { id: 'fire', name: 'Fire' },
  { id: 'dash', name: 'Dash' },
  { id: 'nova', name: 'Nova' },
  { id: 'overdrive', name: 'Overdrive' },
  { id: 'camera', name: 'Change camera' },
  { id: 'pause', name: 'Pause' },
];

/** Two keys per action. The values are KeyboardEvent.code, so they work on every keyboard layout. */
export type Keys = Record<Action, [string, string]>;

export const DEFAULT_KEYS: Keys = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  fire: ['Space', 'KeyJ'],
  dash: ['ShiftLeft', 'KeyK'],
  nova: ['KeyE', 'KeyL'],
  overdrive: ['KeyQ', 'KeyI'],
  camera: ['KeyC', ''],
  pause: ['Escape', 'KeyP'],
};

const GATE_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'];

/** Which gate a key chooses, or 0. A key that the player has put on something else keeps doing that. */
export const gateOfKey = (keys: Keys, code: string): PlayerInput['pick'] => {
  const i = GATE_KEYS.indexOf(code);
  if (i < 0 || Object.values(keys).some((pair) => pair.includes(code))) return 0;
  return ([1, 2, 3] as const)[i % 3]!;
};

export interface KeySlot {
  action: Action;
  index: 0 | 1;
}

/** Puts a key on an action. If another action had it, that one gets the old key instead. */
export const bindKey = (keys: Keys, { action, index }: KeySlot, code: string): Keys => {
  const next = Object.fromEntries(Object.entries(keys).map(([id, pair]) => [id, [...pair]])) as Keys;
  const old = next[action][index];
  for (const { id } of ACTIONS) {
    for (const i of [0, 1] as const) if (next[id][i] === code && !(id === action && i === index)) next[id][i] = old;
  }
  next[action][index] = code;
  return next;
};

export interface Settings {
  /** auto picks a quality that suits the graphics card. */
  quality: QualityId | 'auto';
  adaptive: boolean;
  /** Draws only every second frame on fast screens, which doubles the battery life. */
  saver: boolean;
  camera: CameraMode;
  shake: number;
  /** Softer flashes, for people who are sensitive to them. */
  softFlashes: boolean;
  /** Dark rim and brighter core around enemy shots. */
  clearShots: boolean;
  showFps: boolean;
  autoFire: boolean;
  /** Steer with the mouse pointer. */
  mouse: boolean;
  rumble: boolean;
  master: number;
  music: number;
  sfx: number;
  hudScale: number;
  keys: Keys;
}

export const DEFAULT_SETTINGS: Settings = {
  quality: 'auto',
  adaptive: true,
  saver: false,
  camera: 'cinematic',
  shake: 1,
  softFlashes: false,
  clearShots: false,
  showFps: false,
  autoFire: false,
  mouse: true,
  rumble: true,
  master: 0.8,
  music: 0.75,
  sfx: 0.85,
  hudScale: 1,
  keys: DEFAULT_KEYS,
};

const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

/** Accepts anything and returns valid settings. Old or damaged saves must never break the game. */
export const readSettings = (raw: unknown): Settings => {
  const d = DEFAULT_SETTINGS;
  if (!isRecord(raw)) return { ...d, keys: { ...d.keys } };
  const keys = { ...DEFAULT_KEYS };
  if (isRecord(raw.keys)) {
    for (const { id } of ACTIONS) {
      const pair = raw.keys[id];
      if (Array.isArray(pair) && typeof pair[0] === 'string' && typeof pair[1] === 'string')
        keys[id] = [pair[0], pair[1]];
    }
  }
  return {
    quality: oneOf(raw.quality, ['auto', 'low', 'medium', 'high', 'ultra'] as const, d.quality),
    adaptive: bool(raw.adaptive, d.adaptive),
    saver: bool(raw.saver, d.saver),
    camera: oneOf(raw.camera, ['cinematic', 'arcade', 'chase'] as const, d.camera),
    shake: num(raw.shake, d.shake, 0, 1),
    softFlashes: bool(raw.softFlashes, d.softFlashes),
    clearShots: bool(raw.clearShots, d.clearShots),
    showFps: bool(raw.showFps, d.showFps),
    autoFire: bool(raw.autoFire, d.autoFire),
    mouse: bool(raw.mouse, d.mouse),
    rumble: bool(raw.rumble, d.rumble),
    master: num(raw.master, d.master, 0, 1),
    music: num(raw.music, d.music, 0, 1),
    sfx: num(raw.sfx, d.sfx, 0, 1),
    hudScale: num(raw.hudScale, d.hudScale, 0.8, 1.3),
    keys,
  };
};

export const settings = new Store<Settings>(readSettings(load('settings')));
settings.subscribe(() => save('settings', settings.get()));
