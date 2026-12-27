import { useEffect, useRef } from 'react';
import { useFrame } from '../common/useFrame';
import s from './Dial.module.css';

/** A gradient along a line, in the units of the dial. */
export interface Blend {
  line: readonly [x0: number, y0: number, x1: number, y1: number];
  stops: readonly (readonly [at: number, color: string])[];
}

/** One arc. 0 degrees points right, 90 points up. It fills from `from` towards `to`. */
export interface Arc {
  r: number;
  from: number;
  to: number;
  width: number;
  /** A color, a variable of the style sheet such as '--mint', or a gradient. */
  paint: string | Blend;
  /** Returns 0..1, called after every frame. Without it the arc is always full. */
  read?: () => number;
  /** Shows the empty part as well. */
  track?: boolean;
  alpha?: number;
  /** Lengths of the lines and the gaps between them. */
  dash?: readonly [number, number];
  glow?: boolean;
}

interface DialProps {
  arcs: readonly Arc[];
  /** Size of the drawing in its own units. */
  width: number;
  height: number;
  /** Centre of all arcs. */
  x: number;
  y: number;
}

/** Visible in front of a bright planet and in front of black space. */
const TRACK = 'rgb(52 78 83 / 0.62)';
const RAD = Math.PI / 180;

const colors = new Map<string, string>();
const color = (name: string): string => {
  if (!name.startsWith('--')) return name;
  let value = colors.get(name);
  if (!value) {
    value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    colors.set(name, value);
  }
  return value;
};

/**
 * Bars bent into arcs. They move in almost every frame, so they are painted on a small canvas of
 * their own. The browser would need much longer for the same picture made of SVG paths.
 */
export const Dial = ({ arcs, width, height, x, y }: DialProps) => {
  const ref = useRef<HTMLCanvasElement>(null);
  /** What is on the canvas right now. */
  const shown = useRef<{ arcs: readonly Arc[] | null; values: number[] }>({ arcs: null, values: [] });

  const paint = (): void => {
    const canvas = ref.current;
    const c = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !c) return;
    const k = canvas.width / width;
    c.setTransform(k, 0, 0, k, 0, 0);
    c.clearRect(0, 0, width, height);
    arcs.forEach((a, i) => {
      const turn = a.to > a.from;
      const line = (part: number): void => {
        c.beginPath();
        c.arc(x, y, a.r, -a.from * RAD, -(a.from + (a.to - a.from) * part) * RAD, turn);
        c.stroke();
      };
      c.lineWidth = a.width;
      c.setLineDash(a.dash ? [...a.dash] : []);
      if (a.track) {
        c.strokeStyle = TRACK;
        line(1);
      }
      const part = shown.current.values[i]!;
      if (part <= 0) return;
      if (typeof a.paint === 'string') c.strokeStyle = color(a.paint);
      else {
        const g = c.createLinearGradient(...a.paint.line);
        for (const [at, value] of a.paint.stops) g.addColorStop(at, color(value));
        c.strokeStyle = g;
      }
      if (a.glow) {
        // A few wide, faint lines look like a glow and cost much less than a blur.
        for (const [more, alpha] of [
          [16, 0.08],
          [10, 0.12],
          [5, 0.2],
        ] as const) {
          c.globalAlpha = alpha;
          c.lineWidth = a.width + more;
          line(part);
        }
        c.lineWidth = a.width;
      }
      c.globalAlpha = a.alpha ?? 1;
      line(part);
      c.globalAlpha = 1;
    });
  };

  useFrame(() => {
    const now = shown.current;
    let changed = now.arcs !== arcs;
    now.arcs = arcs;
    arcs.forEach((a, i) => {
      const value = a.read ? Math.max(0, Math.min(1, a.read())) : 1;
      // Less than this cannot be seen, except when the bar becomes empty or full.
      const old = now.values[i] ?? -1;
      if (Math.abs(value - old) < 0.0015 && !(value !== old && (value === 0 || value === 1))) return;
      now.values[i] = value;
      changed = true;
    });
    if (changed) paint();
  });

  useEffect(() => {
    const canvas = ref.current!;
    const fit = new ResizeObserver(() => {
      const w = Math.round(canvas.clientWidth * devicePixelRatio);
      if (w === 0 || w === canvas.width) return;
      canvas.width = w;
      canvas.height = Math.round((w * height) / width);
      shown.current.arcs = null;
    });
    fit.observe(canvas);
    return () => fit.disconnect();
  }, [width, height]);

  return (
    <canvas
      ref={ref}
      width={1}
      height={1}
      className={s.dial}
      style={{ aspectRatio: `${width} / ${height}` }}
      aria-hidden="true"
    />
  );
};
