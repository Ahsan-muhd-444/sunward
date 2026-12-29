import type { ReactNode } from 'react';
import type { SectorId } from '@/sim/types';
import s from './Letter.module.css';

const YELLOW = '#e9a219';
const ORANGE = '#d9601a';
const BLUE = '#2f6f9f';
const GREEN = '#4b8a3f';
const RED = '#c2362f';
const GREY = '#59646b';

/** A sun the way a twelve-year-old draws it: a spiral, and rays that do not all have the same length. */
const Sun = ({
  x,
  y,
  r,
  rays = 11,
  color = YELLOW,
}: {
  x: number;
  y: number;
  r: number;
  rays?: number;
  color?: string;
}) => {
  let d = `M${x} ${y}`;
  const turns = 5;
  for (let i = 1; i <= turns * 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const q = (r * i) / (turns * 14);
    d += `L${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q * 0.95).toFixed(1)}`;
  }
  return (
    <g stroke={color}>
      <path d={d} />
      {Array.from({ length: rays }, (_, i) => {
        const a = (i / rays) * Math.PI * 2 + 0.2;
        const from = r * 1.25;
        const to = r * (1.6 + ((i * 7) % 5) * 0.09);
        const at = (q: number): string => `${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`;
        return <path key={i} d={`M${at(from)}L${at(to)}`} />;
      })}
    </g>
  );
};

const Ship = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`} stroke={ORANGE}>
    <path d="M0 -26L-7 6L-28 18L-6 16L0 24L6 16L28 18L7 6Z" />
    <path d="M-3 -4L3 -4M-4 4L4 4" stroke={BLUE} />
    <path d="M-3 28L-5 40M3 28L5 38M0 28L0 44" stroke={YELLOW} />
  </g>
);

const Person = ({ x, y, k = 1, color = BLUE }: { x: number; y: number; k?: number; color?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`} stroke={color}>
    <circle cx="0" cy="-34" r="10" />
    <path d="M0 -24L0 4M0 -16L-15 -4M0 -16L15 -6M0 4L-10 24M0 4L10 24" />
    <path d="M-4 -36L-3 -35M4 -36L5 -35M-4 -30Q0 -26 5 -30" stroke={GREY} />
  </g>
);

const House = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`} stroke={RED}>
    <path d="M-34 0L-34 -38L34 -38L34 0ZM-42 -36L0 -68L42 -36" />
    <path d="M-20 -26L-6 -26L-6 -12L-20 -12ZM-13 -26L-13 -12" stroke={YELLOW} />
    <path d="M10 0L10 -24L24 -24L24 0" stroke={BLUE} />
  </g>
);

const Mite = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`} stroke={RED}>
    <path d="M-12 0Q0 -16 12 0Q0 12 -12 0M-12 -2L-22 -12M12 -2L22 -12M-10 6L-18 14M10 6L18 14" />
    <path d="M-4 -2L-3 -1M4 -2L5 -1" stroke={GREY} />
  </g>
);

const GROUND = <path d="M14 214Q90 204 160 212T306 208" stroke={GREEN} />;

/** The sun gets smaller, comes back, and gets smaller again. */
const PICTURES: Record<SectorId, ReactNode> = {
  rime: (
    <>
      <Sun x={214} y={78} r={42} rays={14} />
      <Person x={70} y={186} />
      <path d="M86 168L160 112" stroke={GREY} strokeDasharray="4 9" />
      {GROUND}
    </>
  ),
  tempest: (
    <>
      <Sun x={250} y={58} r={26} />
      <Ship x={150} y={84} k={0.8} />
      <path d="M150 126L96 176" stroke={GREY} strokeDasharray="4 9" />
      <Person x={60} y={186} />
      <Person x={104} y={190} k={0.8} color={GREEN} />
      <Person x={138} y={190} k={0.8} color={RED} />
      {GROUND}
    </>
  ),
  foundry: (
    <>
      <Sun x={262} y={48} r={17} />
      <path d="M70 212L70 96Q70 70 96 74L108 78M96 80L108 78L112 88" stroke={GREY} />
      <path d="M104 92L84 124M112 94L112 128M118 90L140 118" stroke={YELLOW} />
      <path d="M196 212Q190 170 200 132M197 180L176 166M196 170L216 158" stroke={GREEN} />
      <Sun x={201} y={112} r={13} rays={13} color={ORANGE} />
      {GROUND}
    </>
  ),
  cinder: (
    <>
      <Sun x={262} y={46} r={11} rays={8} />
      <House x={92} y={206} />
      <g stroke={BLUE}>
        <circle cx="206" cy="188" r="20" />
        <circle cx="206" cy="154" r="14" />
        <path d="M201 151L202 152M211 151L212 152M206 156L218 159M188 178L172 164M224 178L240 166" />
        {[30, 70, 128, 160, 236, 286].map((x, i) => (
          <path key={x} d={`M${x} ${40 + ((i * 37) % 70)}l6 6m0 -6l-6 6`} />
        ))}
      </g>
      {GROUND}
    </>
  ),
  corona: (
    <>
      <Sun x={160} y={86} r={62} rays={18} />
      <Person x={48} y={188} />
      <Person x={96} y={192} k={0.9} color={GREEN} />
      <Person x={232} y={192} k={0.9} color={RED} />
      <Person x={276} y={188} color={GREY} />
      {GROUND}
    </>
  ),
  wake: (
    <>
      <Sun x={96} y={80} r={40} rays={13} />
      <path d="M140 66Q200 40 304 70M140 84Q210 90 304 88M136 102Q200 134 304 110" stroke={YELLOW} />
      <path d="M190 48l12 8l-10 8zM236 82l12 6l-10 9zM206 118l13 2l-6 11z" stroke={GREY} />
      <Person x={60} y={190} />
      {GROUND}
    </>
  ),
  beacon: (
    <>
      <Sun x={262} y={52} r={24} />
      <path d="M96 212L106 96L134 96L144 212M104 122L136 122M101 154L139 154M99 184L141 184" stroke={RED} />
      <path d="M106 94L106 76L134 76L134 94M102 76L120 60L138 76" stroke={GREY} />
      <path d="M142 82L206 70M142 88L210 96M98 82L30 66M98 88L26 98" stroke={YELLOW} />
      <path
        d="M214 210L214 186L236 186L236 210M214 186L214 166M250 210L250 186L272 186L272 210M272 186L272 166"
        stroke={BLUE}
      />
      {GROUND}
    </>
  ),
  nest: (
    <>
      <Sun x={264} y={48} r={18} />
      <Mite x={150} y={104} k={2} />
      <Mite x={70} y={170} />
      <Mite x={122} y={182} k={0.8} />
      <Mite x={178} y={180} k={0.9} />
      <Mite x={236} y={168} />
      <path d="M150 60L140 48M150 60L160 46M150 60L150 44" stroke={YELLOW} />
      {GROUND}
    </>
  ),
  glass: (
    <>
      <Sun x={60} y={44} r={12} rays={9} />
      <Ship x={208} y={92} k={1} />
      <path d="M20 146Q90 138 160 146T304 144" stroke={BLUE} />
      <g transform="translate(0 292) scale(1 -1)" opacity="0.55">
        <Ship x={208} y={92} k={1} />
      </g>
      <g stroke={GREEN}>
        <path d="M84 120Q96 98 118 108L134 104L122 116Q112 132 90 126ZM98 124L96 138M106 124L107 138" />
        <path d="M118 108L119 109" stroke={GREY} />
      </g>
    </>
  ),
  horizon: (
    <>
      <circle cx="186" cy="92" r="46" stroke={GREY} />
      <path d="M112 104Q180 142 262 78Q248 48 210 40M112 104Q104 84 134 66" stroke={ORANGE} />
      <House x={66} y={206} />
      <path d="M54 186L176 96" stroke={YELLOW} strokeDasharray="4 9" />
      <Person x={136} y={190} k={1.1} />
      <path
        d="M232 210L232 186L254 186L254 210M232 186L232 166M270 210L270 192L286 192L286 210M286 192L286 176"
        stroke={BLUE}
      />
      {GROUND}
    </>
  ),
};

/** A picture from home. The filter makes every line a bit uneven, like wax on rough paper. */
export const Drawing = ({ of }: { of: SectorId }) => (
  <svg className={s.drawing} viewBox="0 0 320 230" role="img" aria-label="A crayon drawing by Lucy">
    <filter id="crayon" x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="4" result="wobble" />
      <feDisplacementMap in="SourceGraphic" in2="wobble" scale="5" result="line" />
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="9" />
      <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -5 3.4" result="grain" />
      <feComposite in="line" in2="grain" operator="in" />
    </filter>
    <g filter="url(#crayon)" fill="none" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round">
      {PICTURES[of]}
    </g>
  </svg>
);
