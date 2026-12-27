import { useStore } from '@/game/store';
import { device } from '@/game/input';
import { settings, type Action } from '@/game/settings';

const NAMES: Record<string, string> = {
  Space: 'Space',
  Escape: 'Esc',
  ShiftLeft: 'Shift',
  ShiftRight: 'Right shift',
  ControlLeft: 'Ctrl',
  ControlRight: 'Right ctrl',
  AltLeft: 'Alt',
  AltRight: 'Right alt',
  ArrowUp: '\u2191',
  ArrowDown: '\u2193',
  ArrowLeft: '\u2190',
  ArrowRight: '\u2192',
  Enter: 'Enter',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
  CapsLock: 'Caps',
};

/** What is printed on the key with this code. */
export const keyName = (code: string): string => {
  if (!code) return 'None';
  const known = NAMES[code];
  if (known) return known;
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  return code;
};

const PAD_NAMES: Record<Action, string[]> = {
  up: ['Left stick'],
  down: [],
  left: [],
  right: [],
  fire: ['RT'],
  dash: ['A'],
  nova: ['X'],
  overdrive: ['Y'],
  camera: ['View'],
  pause: ['Menu'],
};

const MOUSE_NAMES: Partial<Record<Action, string[]>> = {
  up: ['Move the mouse'],
  down: [],
  left: [],
  right: [],
  fire: ['Left button'],
  dash: ['Right button'],
  nova: ['Middle button'],
};

/** The keys or buttons for some actions, on the device that is in use. */
export const useKeyNames = (actions: readonly Action[]): string[] => {
  const current = useStore(device, (d) => d.current);
  const keys = useStore(settings, (s) => s.keys);
  return actions.flatMap((a) => {
    if (current === 'pad') return PAD_NAMES[a];
    if (current === 'touch') return [];
    if (current === 'mouse') return MOUSE_NAMES[a] ?? [keyName(keys[a][0] || keys[a][1])];
    return [keyName(keys[a][0] || keys[a][1])];
  });
};
