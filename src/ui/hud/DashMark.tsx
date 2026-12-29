import { useRef } from 'react';
import { app } from '@/game/app';
import { live } from '@/game/hud';
import { findShip, type Box } from '@/game/spot';
import { useFrame } from '../common/useFrame';
import s from './DashMark.module.css';

/** A short line under the ship while the dash recharges. When it is full it lights up and goes away. */
export const DashMark = () => {
  const mark = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLElement>(null);
  const ship = useRef<Box>({ left: 0, top: 0, right: 0, bottom: 0 });
  useFrame(() => {
    const world = app.session?.world;
    if (!world || !app.engine || !mark.current || !bar.current) return;
    const { player: p, phase } = world;
    const { camera, width, height } = app.engine.stage;
    const wait = live.dash < 1 && p.alive && phase === 'fight';
    mark.current.toggleAttribute('data-on', wait);
    findShip(ship.current, camera, p.x, p.z, width, height);
    const { left, right, bottom } = ship.current;
    if (!Number.isFinite(left)) return;
    mark.current.style.transform = `translate3d(${((left + right) / 2).toFixed(1)}px, ${bottom.toFixed(1)}px, 0)`;
    bar.current.style.transform = `scaleX(${live.dash.toFixed(3)})`;
  });
  return (
    <div ref={mark} className={s.mark} aria-hidden="true">
      <i ref={bar} />
    </div>
  );
};
