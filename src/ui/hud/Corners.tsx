import { useRef } from 'react';
import { readWeapon, sunSign } from '@/content/powers';
import { MAX_LEVEL } from '@/content/weapons';
import { app } from '@/game/app';
import { hud, live } from '@/game/hud';
import { device } from '@/game/input';
import { settings } from '@/game/settings';
import { useStore } from '@/game/store';
import { Key } from '../common/controls';
import { thousands } from '../common/format';
import { Icon } from '../common/Icon';
import { useKeyNames } from '../common/keys';
import { useFrame } from '../common/useFrame';
import s from './Corners.module.css';
import { Dial, type Arc, type Blend } from './Dial';
import { useStepBack } from './useStepBack';

/** The corner drawings use a square of 280 units. One unit is a twentieth of the text size. */
const SIZE = 280;
/** All arcs run around a corner of the square. The style sheet turns it to the right corner. */
const Corner = ({ arcs }: { arcs: readonly Arc[] }) => <Dial arcs={arcs} width={SIZE} height={SIZE} x={0} y={SIZE} />;
/** A fine scale, like on an old telescope. */
const SCALE: Arc = { r: 270, from: 87, to: 3, width: 5, dash: [1.2, 10.6], paint: 'rgb(242 230 206 / 0.5)' };
const SUNRISE: Blend = {
  line: [SIZE, SIZE, 0, 0],
  stops: [
    [0.1, '#f2542d'],
    [0.5, '#ff9a3d'],
    [0.85, '#ffd98a'],
  ],
};

/** A number that changes without React. */
const Live = ({ read, format = String }: { read: () => number; format?: (n: number) => string }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(Number.NaN);
  useFrame(() => {
    const n = Math.ceil(read());
    if (n === shown.current || !ref.current) return;
    shown.current = n;
    ref.current.textContent = format(n);
  });
  return <span ref={ref} />;
};

const Fps = () => {
  const ref = useRef<HTMLDivElement>(null);
  const sum = useRef({ frames: 0, time: 0 });
  useFrame((dt) => {
    const t = sum.current;
    t.frames++;
    t.time += dt;
    if (t.time < 0.5) return;
    if (ref.current) ref.current.textContent = `${Math.round(t.frames / t.time)} fps`;
    t.frames = t.time = 0;
  });
  return <div ref={ref} className={s.fps} />;
};

const shieldNow = (): number => live.shield * (app.session?.world.player.stats.shield ?? 0);
const hullNow = (): number => live.hull * (app.session?.world.player.stats.hull ?? 0);

/** Bottom left: shield, hull and spare ships. */
export const Vitals = () => {
  const lives = useStore(hud, (h) => h.lives);
  const low = useStore(hud, (h) => h.hullLow);
  const down = useStore(hud, (h) => h.shieldDown);
  const box = useStepBack<HTMLElement>({ circle: [0, 1, 1] });
  return (
    <section ref={box} className={`${s.corner} ${s.vitals}`} data-keep="">
      <Corner
        arcs={[
          SCALE,
          { r: 251, from: 87, to: 3, width: 14, track: true, paint: '--mint', read: () => live.shield },
          // What was just lost stays red for a moment.
          { r: 232, from: 87, to: 3, width: 10, track: true, paint: '--red', alpha: 0.75, read: () => live.hullTrail },
          { r: 232, from: 87, to: 3, width: 10, paint: low ? '--red' : '--bone', read: () => live.hull },
        ]}
      />
      <dl className={s.numbers}>
        <div className={s.shield} data-alarm={down ? '' : undefined}>
          <Icon id="shield" />
          <Live read={shieldNow} />
        </div>
        <div className={s.hull} data-alarm={low ? '' : undefined}>
          <Icon id="repair" />
          <Live read={hullNow} />
        </div>
      </dl>
      <div className={s.lives} aria-label={`${lives} ships left`}>
        {/* More than four do not fit inside the arc. */}
        {Array.from({ length: lives > 4 ? 1 : lives }, (_, i) => (
          <Icon key={i} id="life" size="1.5em" />
        ))}
        {lives > 4 && lives}
      </div>
    </section>
  );
};

/** What the player can set off, and with which key. Touch screens have buttons for that. */
const Ready = () => {
  const nova = useStore(hud, (h) => h.nova > 0);
  const sun = sunSign(useStore(hud, (h) => h.sun));
  const overdrive = useStore(hud, (h) => h.overdriveReady);
  // A hint says the same, and in a small window it needs the room.
  const teaching = useStore(hud, (h) => h.lesson !== null);
  const choosing = useStore(hud, (h) => h.offer !== null);
  const hinted = teaching || choosing;
  const [novaKey] = useKeyNames(['nova']);
  const [overdriveKey] = useKeyNames(['overdrive']);
  const box = useStepBack<HTMLDivElement>();
  return (
    <div ref={box} className={s.ready}>
      <div className={s.now} data-on={overdrive && !hinted ? '' : undefined}>
        <span>Overdrive</span>
        <Icon id="overdrive" size="1.6em" />
        <Key>{overdriveKey}</Key>
      </div>
      <div className={s.now} data-on={hinted ? undefined : ''} data-empty={nova ? undefined : ''}>
        <span>{sun.name}</span>
        <Icon id={sun.icon} size="1.6em" />
        <Key>{novaKey}</Key>
      </div>
    </div>
  );
};

/** Bottom right: Overdrive and dash around everything the ship carries. */
export const Weapons = () => {
  const weapon = useStore(hud, (h) => h.weapon);
  const fused = useStore(hud, (h) => h.fused);
  const golden = useStore(hud, (h) => h.golden);
  const level = useStore(hud, (h) => h.level);
  const sun = sunSign(useStore(hud, (h) => h.sun));
  const missiles = useStore(hud, (h) => h.missiles);
  const drones = useStore(hud, (h) => h.drones);
  const nova = useStore(hud, (h) => h.nova);
  const novaMax = useStore(hud, (h) => h.novaMax);
  const ready = useStore(hud, (h) => h.overdriveReady);
  const on = useStore(hud, (h) => h.overdriveOn);
  const fps = useStore(settings, (x) => x.showFps);
  const touch = useStore(device, (d) => d.current === 'touch');
  // The words about the gates need the room.
  const choosing = useStore(hud, (h) => h.offer !== null);
  const box = useStepBack<HTMLElement>({ circle: [1, 1, 1] });
  return (
    <section ref={box} className={`${s.corner} ${s.weapons}`} data-keep="">
      <Corner
        arcs={[
          SCALE,
          {
            r: 251,
            from: 3,
            to: 87,
            width: 14,
            track: true,
            paint: SUNRISE,
            glow: on || ready,
            read: () => live.overdrive,
          },
          { r: 234, from: 3, to: 87, width: 6, track: true, paint: '--ice', read: () => live.dash },
        ]}
      />
      <div className={s.gear}>
        <div className={s.weapon} key={`${weapon} ${golden}`} data-golden={golden ? '' : undefined}>
          {readWeapon(weapon, golden).name}
          {/* The golden names are long, and the row has to end before the gauge. */}
          {!golden && <Icon id={weapon} size="1.7em" />}
        </div>
        <div className={s.level} aria-label={`Weapon level ${level} of ${MAX_LEVEL}`}>
          {Array.from({ length: MAX_LEVEL }, (_, i) => (
            <i key={i} data-on={i < level ? '' : undefined} />
          ))}
          {fused && <i className={s.sun} data-on={level > MAX_LEVEL ? '' : undefined} />}
        </div>
        <div className={s.extra}>
          {missiles > 0 && (
            <span>
              <Icon id="missile" size="1.35em" />
              {missiles}
            </span>
          )}
          {drones > 0 && (
            <span>
              <Icon id="drone" size="1.35em" />
              {drones}
            </span>
          )}
        </div>
        <div className={s.nova}>
          {Array.from({ length: novaMax }, (_, i) => (
            <span key={i} data-on={i < nova ? '' : undefined}>
              <Icon id={sun.icon} />
            </span>
          ))}
        </div>
      </div>
      {!touch && <Ready />}
      {touch && fps && !choosing && <Fps />}
    </section>
  );
};

const CHAIN: readonly Arc[] = [
  { r: 142, from: 87, to: 3, width: 9, track: true, paint: '--sun-1', read: () => live.chain },
];

/** Top left: points and the chain that multiplies them. */
export const Score = () => {
  const multiplier = useStore(hud, (h) => h.multiplier);
  return (
    <section className={`${s.corner} ${s.score}`}>
      <Corner arcs={CHAIN} />
      <div className={s.multiplier} data-on={multiplier > 1 ? '' : undefined} key={multiplier}>
        x{multiplier}
      </div>
      <div className={s.points}>
        <Live read={() => live.score} format={thousands} />
      </div>
    </section>
  );
};

/** Top right: what the flight has earned so far. */
export const Earned = () => {
  const salvage = useStore(hud, (h) => h.salvage);
  const fps = useStore(settings, (x) => x.showFps);
  const touch = useStore(device, (d) => d.current === 'touch');
  const choosing = useStore(hud, (h) => h.offer !== null);
  return (
    <section className={`${s.corner} ${s.earned}`}>
      <div className={s.salvage}>
        <span>
          <Icon id="salvage" />
          {thousands(salvage)}
        </span>
        {touch && (
          <button
            type="button"
            className={s.pause}
            aria-label="Pause"
            onPointerDown={(e) => e.pointerType === 'touch' && app.pause()}
            onClick={() => app.pause()}
          >
            <Icon id="pause" size="1.5em" />
          </button>
        )}
      </div>
      {fps && !touch && !choosing && <Fps />}
    </section>
  );
};
