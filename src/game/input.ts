import { Plane, Raycaster, Vector2, Vector3, type PerspectiveCamera } from 'three';
import { clamp } from '@/core/math';
import { ARENA } from '@/sim/config';
import type { PlayerInput } from '@/sim/types';
import { gamepad } from './gamepad';
import { gateOfKey, settings, type Action } from './settings';
import { Store } from './store';

export type Device = 'keys' | 'mouse' | 'pad' | 'touch';

/** Which device was used last. The menus and hints show the matching buttons. */
export const device = new Store<{ current: Device }>({
  current: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys',
});

type Special = 'dash' | 'nova' | 'overdrive';
/** A press counts for this long, so pressing dash a moment too early still works. */
const BUFFER: Record<Special, number> = { dash: 0.16, nova: 0.12, overdrive: 0.12 };
/** The gates need a moment to arrive. Whoever already knows what to take does not have to wait for them. */
const PICK_BUFFER = 1.2;

/** Standard gamepad layout. */
const PAD = {
  a: 0,
  b: 1,
  x: 2,
  y: 3,
  lb: 4,
  rb: 5,
  lt: 6,
  rt: 7,
  view: 8,
  menu: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const;
const DEAD_ZONE = 0.18;
/** Seconds until a direction that is held moves the menu again. The first wait is longer, so a slow thumb skips nothing. */
const REPEAT = { first: 0.42, next: 0.13 } as const;

const fightPlane = new Plane(new Vector3(0, 1, 0), 0);
const ray = new Raycaster();
const hit = new Vector3();

export interface PadMenu {
  move: (dx: number, dy: number) => void;
  accept: () => void;
  back: () => void;
}

/**
 * Turns keyboard, mouse, gamepad and touch into one PlayerInput.
 * Whatever was used last is in charge, so there is nothing to configure.
 */
export class Input {
  readonly state: PlayerInput = {
    moveX: 0,
    moveZ: 0,
    target: null,
    fire: false,
    dash: false,
    nova: false,
    overdrive: false,
    pick: 0,
  };
  /** Pause, camera and similar keys that do not steer the ship. */
  onAction: (action: 'camera' | 'pause') => void = () => {};
  /** Set while a menu is open: the gamepad then moves the selection. */
  menu: PadMenu | null = null;
  /** Only while flying are game keys kept away from the browser. */
  flying = false;

  private readonly held = new Set<string>();
  private readonly buffer: Record<Special, number> = { dash: 0, nova: 0, overdrive: 0 };
  private readonly pointer = new Vector2();
  private pointerIn = false;
  private pickT = 0;
  private buttons = 0;
  private touchId: number | null = null;
  private readonly touchFrom = new Vector2();
  private readonly shipFrom = new Vector2();
  private readonly touchMove = new Vector2();
  private padBefore: boolean[] = [];
  private padRepeat = 0;
  private padHeld = false;
  private readonly off: (() => void)[] = [];

  constructor(surface: HTMLElement) {
    const on = <K extends keyof WindowEventMap>(
      target: Window | HTMLElement,
      type: K,
      fn: (e: WindowEventMap[K]) => void,
      options?: AddEventListenerOptions,
    ): void => {
      target.addEventListener(type, fn as EventListener, options);
      this.off.push(() => target.removeEventListener(type, fn as EventListener, options));
    };
    on(window, 'keydown', this.keyDown);
    on(window, 'keyup', (e) => this.held.delete(e.code));
    on(window, 'blur', this.release);
    on(surface, 'pointerdown', this.pointerDown);
    on(window, 'pointermove', this.pointerMove);
    on(window, 'pointerup', this.pointerUp);
    on(window, 'pointercancel', this.pointerUp);
    on(surface, 'contextmenu', (e) => e.preventDefault());
  }

  dispose(): void {
    for (const f of this.off) f();
  }

  /** Lets go of everything, for example when the window loses focus. */
  release = (): void => {
    this.held.clear();
    this.buttons = 0;
    this.touchId = null;
    this.buffer.dash = this.buffer.nova = this.buffer.overdrive = 0;
    this.chosen();
  };

  /** Used by the buttons on touch screens. */
  press(special: Special): void {
    this.buffer[special] = BUFFER[special];
  }

  /** Takes the power of one of the three gates, 1 to 3. */
  choose(gate: PlayerInput['pick']): void {
    this.state.pick = gate;
    this.pickT = PICK_BUFFER;
  }

  /** There is nothing to choose, or the choice has been made. */
  chosen(): void {
    this.state.pick = 0;
  }

  private use(next: Device): void {
    if (device.get().current !== next) device.set({ current: next });
  }

  private actionOf(code: string): Action | null {
    const { keys } = settings.get();
    for (const id in keys) {
      const pair = keys[id as Action];
      if (pair[0] === code || pair[1] === code) return id as Action;
    }
    return null;
  }

  private isHeld(action: Action): boolean {
    const [a, b] = settings.get().keys[action];
    return this.held.has(a) || (b !== '' && this.held.has(b));
  }

  private readonly keyDown = (e: KeyboardEvent): void => {
    if (!this.flying || e.ctrlKey || e.metaKey || e.altKey) return;
    const gate = gateOfKey(settings.get().keys, e.code);
    if (gate > 0) this.choose(gate);
    const action = this.actionOf(e.code);
    if (!action) return;
    // Stops the page from scrolling and buttons from being clicked with the space bar.
    e.preventDefault();
    if (e.repeat) return;
    this.held.add(e.code);
    if (action === 'dash' || action === 'nova' || action === 'overdrive') this.press(action);
    else if (action === 'camera' || action === 'pause') this.onAction(action);
    else if (action !== 'fire') this.use('keys');
  };

  private readonly pointerDown = (e: PointerEvent): void => {
    if (!this.flying) return;
    if (e.pointerType === 'touch') {
      this.use('touch');
      if (this.touchId !== null) return;
      this.touchId = e.pointerId;
      this.touchFrom.set(e.clientX, e.clientY);
      this.touchMove.set(0, 0);
      this.shipFrom.set(Number.NaN, 0);
      return;
    }
    this.buttons = e.buttons;
    if (e.button === 2) this.press('dash');
    if (e.button === 1) {
      e.preventDefault();
      this.press('nova');
    }
    this.movePointer(e);
  };

  private movePointer(e: PointerEvent): void {
    this.pointer.set((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2);
    this.pointerIn = true;
  }

  private readonly pointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') {
      if (e.pointerId === this.touchId) this.touchMove.set(e.clientX - this.touchFrom.x, e.clientY - this.touchFrom.y);
      return;
    }
    // A mouse that is only touched by accident should not take over from the keyboard.
    if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2 && settings.get().mouse) this.use('mouse');
    this.movePointer(e);
    this.buttons = e.buttons;
  };

  private readonly pointerUp = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') {
      if (e.pointerId === this.touchId) this.touchId = null;
      return;
    }
    this.buttons = e.buttons;
  };

  /** Reads all devices. Call once per frame, before the simulation steps. */
  poll(camera: PerspectiveCamera, shipX: number, shipZ: number, dt: number): PlayerInput {
    const s = this.state;
    const options = settings.get();
    s.moveX = Number(this.isHeld('right')) - Number(this.isHeld('left'));
    s.moveZ = Number(this.isHeld('down')) - Number(this.isHeld('up'));
    s.fire = this.isHeld('fire') || (this.buttons & 1) === 1;
    s.target = null;
    this.readPad(s, dt);

    const { current } = device.get();
    if (current === 'mouse' && options.mouse && this.pointerIn) s.target = this.pointOnPlane(camera);
    if (current === 'touch') {
      s.fire = true;
      s.target = this.dragTarget(camera, shipX, shipZ);
    }
    if (options.autoFire) s.fire = true;
    for (const id of ['dash', 'nova', 'overdrive'] as const) {
      s[id] = this.buffer[id] > 0;
      this.buffer[id] = Math.max(0, this.buffer[id] - dt);
    }
    this.pickT -= dt;
    if (this.pickT <= 0) this.chosen();
    return s;
  }

  /** Reads the gamepad while no ship is flown. */
  pollMenu(dt: number): void {
    this.readPad(this.state, dt);
  }

  /** The simulation has used the press, so it must not count twice. */
  used(special: Special): void {
    this.buffer[special] = 0;
    this.state[special] = false;
  }

  private pointOnPlane(camera: PerspectiveCamera): { x: number; z: number } {
    ray.setFromCamera(this.pointer, camera);
    const found = ray.ray.intersectPlane(fightPlane, hit);
    if (!found) return { x: clamp(this.pointer.x * ARENA.halfW * 1.4, -ARENA.halfW, ARENA.halfW), z: ARENA.minZ };
    return { x: clamp(hit.x, -ARENA.halfW, ARENA.halfW), z: clamp(hit.z, ARENA.minZ, ARENA.maxZ) };
  }

  /** On touch screens the ship moves like the finger, wherever the finger is. */
  private dragTarget(camera: PerspectiveCamera, shipX: number, shipZ: number): { x: number; z: number } | null {
    if (this.touchId === null) return null;
    if (Number.isNaN(this.shipFrom.x)) this.shipFrom.set(shipX, shipZ);
    const depth = camera.position.distanceTo(hit.set(shipX, 0, shipZ));
    const perPixel = ((2 * Math.tan((camera.fov * Math.PI) / 360) * depth) / window.innerHeight) * 1.35;
    return {
      x: clamp(this.shipFrom.x + this.touchMove.x * perPixel, -ARENA.halfW, ARENA.halfW),
      z: clamp(this.shipFrom.y + this.touchMove.y * perPixel * 1.5, ARENA.minZ, ARENA.maxZ),
    };
  }

  private readPad(s: PlayerInput, dt: number): void {
    const pad = gamepad();
    if (!pad) return;
    const down = pad.buttons.map((b) => b.pressed);
    const pressed = (i: number): boolean => down[i] === true && this.padBefore[i] !== true;
    let x = pad.axes[0] ?? 0;
    let y = pad.axes[1] ?? 0;
    const len = Math.hypot(x, y);
    if (len < DEAD_ZONE) x = y = 0;
    else {
      const k = Math.min(1, (len - DEAD_ZONE) / (1 - DEAD_ZONE)) / len;
      x *= k;
      y *= k;
    }
    if (down[PAD.left]) x = -1;
    if (down[PAD.right]) x = 1;
    if (down[PAD.up]) y = -1;
    if (down[PAD.down]) y = 1;
    if (x !== 0 || y !== 0 || down.some(Boolean)) this.use('pad');

    if (this.menu && !this.flying) {
      this.padRepeat -= dt;
      const strong = Math.max(Math.abs(x), Math.abs(y)) > 0.55;
      if (!strong) {
        this.padRepeat = 0;
        this.padHeld = false;
      } else if (this.padRepeat <= 0) {
        this.padRepeat = this.padHeld ? REPEAT.next : REPEAT.first;
        this.padHeld = true;
        if (Math.abs(x) > Math.abs(y)) this.menu.move(Math.sign(x), 0);
        else this.menu.move(0, Math.sign(y));
      }
      if (pressed(PAD.a)) this.menu.accept();
      if (pressed(PAD.b)) this.menu.back();
    } else {
      if (x !== 0 || y !== 0) {
        s.moveX = x;
        s.moveZ = y;
      }
      if (down[PAD.rt] || down[PAD.rb]) s.fire = true;
      if (pressed(PAD.a) || pressed(PAD.lb)) this.press('dash');
      if (pressed(PAD.x)) this.press('nova');
      if (pressed(PAD.y)) this.press('overdrive');
      if (pressed(PAD.view)) this.onAction('camera');
    }
    if (pressed(PAD.menu)) this.onAction('pause');
    this.padBefore = down;
  }

  rumble(strong: number, weak: number, ms: number): void {
    if (!settings.get().rumble || device.get().current !== 'pad') return;
    void gamepad()
      ?.vibrationActuator?.playEffect('dual-rumble', {
        startDelay: 0,
        duration: ms,
        strongMagnitude: clamp(strong, 0, 1),
        weakMagnitude: clamp(weak, 0, 1),
      })
      .catch(() => undefined);
  }
}
