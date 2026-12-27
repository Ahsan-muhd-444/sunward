import { useEffect, useRef, useState } from 'react';
import { app } from '@/game/app';
import { gamepad } from '@/game/gamepad';
import { device } from '@/game/input';
import { useStore } from '@/game/store';
import { Button } from '../common/Button';
import { Slider } from '../common/controls';
import { sfx } from '../common/sfx';
import { useFrame } from '../common/useFrame';
import s from './Photo.module.css';

/** A page that shows the game in a frame can block downloads, and nobody is told. Then the picture itself is the way out. */
const framed = window.self !== window.top;

const save = (file: Blob): string => {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = `sunward-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
  link.click();
  return url;
};

const MOVES: Record<string, [number, number, number]> = {
  KeyW: [0, 1, 0],
  KeyS: [0, -1, 0],
  KeyA: [1, 0, 0],
  KeyD: [-1, 0, 0],
  KeyQ: [0, 0, 1],
  KeyE: [0, 0, -1],
};

/** The fight is frozen and the player moves the camera through it. */
export const Photo = () => {
  const photo = app.photo;
  const [fov, setFov] = useState(photo?.fov ?? 45);
  const [roll, setRoll] = useState(0);
  const [taken, setTaken] = useState<{ key: number; url: string } | null>(null);
  const busy = useRef(false);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const held = useRef(new Set<string>());
  const touch = useStore(device, (d) => d.current === 'touch');

  useEffect(() => {
    const down = (e: KeyboardEvent): void => {
      if (MOVES[e.code]) held.current.add(e.code);
    };
    const up = (e: KeyboardEvent): void => {
      held.current.delete(e.code);
    };
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    return () => {
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
    };
  }, []);

  useEffect(() => () => void (taken && URL.revokeObjectURL(taken.url)), [taken]);

  useFrame((dt) => {
    if (!photo) return;
    for (const code of held.current) {
      const [x, y, zoom] = MOVES[code]!;
      if (x || y) photo.pan(x * dt * 620, y * dt * 620);
      if (zoom) photo.zoom(zoom * dt * 9);
    }
    const pad = gamepad();
    if (!pad) return;
    const [, , x = 0, y = 0] = pad.axes;
    if (Math.hypot(x, y) > 0.2) photo.turn(x * dt * 460, y * dt * 460);
    const zoom = (pad.buttons[6]?.value ?? 0) - (pad.buttons[7]?.value ?? 0);
    if (Math.abs(zoom) > 0.1) photo.zoom(zoom * dt * 9);
  });

  if (!photo) return null;

  const shoot = async (): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    sfx('shutter');
    const file = await app.takePhoto();
    if (file) setTaken({ key: Date.now(), url: save(file) });
    busy.current = false;
  };

  const move = (e: React.PointerEvent): void => {
    const before = fingers.current.get(e.pointerId);
    if (!before) return;
    const dx = e.clientX - before.x;
    const dy = e.clientY - before.y;
    const others = [...fingers.current].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    const other = others[0];
    if (other) {
      // Two fingers: closer or further apart is zoom, together is moving.
      const was = Math.hypot(before.x - other.x, before.y - other.y);
      const is = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      photo.zoom((was - is) * 0.03);
      photo.pan(dx / 2, dy / 2);
    } else if ((e.buttons & 6) !== 0 || e.shiftKey) photo.pan(dx, dy);
    else photo.turn(dx, dy);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };

  return (
    <main className={s.screen} data-layer="">
      <div
        className={s.stage}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={move}
        onPointerUp={(e) => fingers.current.delete(e.pointerId)}
        onPointerCancel={(e) => fingers.current.delete(e.pointerId)}
        onContextMenu={(e) => e.preventDefault()}
        onWheel={(e) => photo.zoom(Math.sign(e.deltaY) * 0.9)}
      />
      {taken && <div key={taken.key} className={s.flash} />}
      {taken && (
        <figure key={`p${taken.key}`} className={s.print} data-stays={framed ? '' : undefined}>
          <img src={taken.url} alt="The picture you just took" />
          <figcaption>
            {framed ? `${touch ? 'Hold' : 'Right-click'} the picture to save it` : 'Saved to your downloads'}
          </figcaption>
        </figure>
      )}
      <div className={s.bar}>
        <Button tone="back" icon="back" onPick={() => app.back()}>
          Back
        </Button>
        <p>
          {touch
            ? 'Drag to turn. Use two fingers to move and zoom.'
            : 'Drag to turn, drag with the right button to move, scroll to zoom.'}
        </p>
        <div className={s.sliders}>
          <Slider
            name="Lens"
            min={12}
            max={90}
            step={1}
            jump={4}
            value={fov}
            show={(v) => `${Math.round(v)}°`}
            onChange={(v) => {
              photo.fov = v;
              setFov(v);
            }}
          />
          <Slider
            name="Tilt"
            min={-45}
            max={45}
            step={1}
            jump={3}
            value={roll}
            show={(v) => `${Math.round(v)}°`}
            onChange={(v) => {
              photo.roll = (v * Math.PI) / 180;
              setRoll(v);
            }}
          />
        </div>
        <Button tone="go" icon="camera" first sound={null} onPick={() => void shoot()}>
          Take picture
        </Button>
      </div>
    </main>
  );
};
