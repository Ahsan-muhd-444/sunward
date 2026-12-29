import { useEffect, useRef, useState, type ReactNode } from 'react';
import { OPENS } from '@/content/powers';
import { app } from '@/game/app';
import { BOSS_CARDS, hud, live, NOTHING, type HudState } from '@/game/hud';
import { newProfile, type Profile } from '@/game/profile';
import type { RunResult } from '@/game/results';
import { Button } from '../common/Button';
import { Icon } from '../common/Icon';
import { Portrait } from '../common/Portrait';
import { Help } from '../overlays/Help';
import { Loadout } from '../overlays/Loadout';
import { Settings } from '../overlays/Settings';
import { AwardCard } from '../screens/Awards';
import { ChartSky } from '../screens/ChartSky';
import { Credits } from '../screens/Ending';
import { Hangar } from '../screens/Hangar';
import { RoadPage } from '../screens/PowerRoad';
import { Records } from '../screens/Records';
import { LetterPage } from '../screens/Letter';
import { ResultPage } from '../screens/Results';
import { StarChart } from '../screens/StarChart';
import { Title } from '../screens/Title';
import { Hud } from './Hud';
import s from './Rehearsal.module.css';

const GATE = { name: 'Test', text: 'Test.', icon: 'wings', had: 1, rank: 2 } as const;

const ON: Partial<HudState> = {
  shown: true,
  level: 3,
  powers: [
    { id: 'wings', rank: 2 },
    { id: 'moons', rank: 1 },
  ],
  missiles: 2,
  drones: 1,
  nova: 1,
  lives: 3,
  multiplier: 4,
  wave: 2,
  waves: 7,
  salvage: 125,
  hullLow: true,
  overdriveReady: true,
  warning: true,
  // So short that the call also ends.
  radio: { key: -1, who: 'halden', text: 'Hi.' },
  banner: { key: -1, title: 'Sunward', text: 'Test' },
  lesson: { id: 'dash', still: true, done: false, late: false },
  notes: [
    { key: -1, icon: 'power', title: 'Power', text: 'Level 3', tone: 'gold' },
    { key: -2, icon: 'shield', title: 'Shield', text: '', tone: 'mint' },
    { key: -3, icon: 'life', title: 'Ship lost', text: '2 left', tone: 'red' },
  ],
};
const OFF = { ...ON, shown: false };
/** The first minute of the first flight, and somebody who comes for the first time. */
const FIRST_LESSON: Partial<HudState> = {
  ...ON,
  warning: false,
  lesson: { id: 'move', still: true, done: false, late: false },
};
const LATE_LESSON: Partial<HudState> = { ...FIRST_LESSON, lesson: { id: 'move', still: true, done: true, late: true } };
const SMALL_LESSON: Partial<HudState> = { ...ON, lesson: { id: 'shield', still: false, done: false, late: false } };
const MEETING: Partial<HudState> = { ...ON, lesson: null, meeting: { id: 'hornet', who: 0 } };

const LOST: RunResult = {
  mode: 'sector',
  sector: 'rime',
  difficulty: 'medium',
  ship: 'kestrel',
  weapon: 'pulse',
  cleared: false,
  score: 1234,
  wave: 4,
  time: 90,
  kills: 50,
  accuracy: 0.5,
  chain: 3,
  grazes: 9,
  bossLeft: 0.4,
  bestWave: 8,
  bestLeft: 0.6,
  killer: 'rock',
  hits: [
    ['rock', 1],
    ['mite', 2],
    ['harrow', 3],
  ],
  checkpoint: 4,
  ships: 4,
  reserve: 1,
  easier: 'easy',
  rank: null,
  salvage: 20,
  bonus: 0,
  first: 0,
  best: true,
  place: 0,
  unlocked: [],
  opened: null,
  finale: false,
  daily: false,
  medals: 3,
};
const LINES = ['kills', 'hull', 'aim', 'chain', 'lives'].map((id) => ({
  id,
  name: id,
  value: '1',
  part: 0.6,
  max: 20,
}));
const WON = {
  ...LOST,
  cleared: true,
  bossLeft: null,
  rank: { rank: 'S', points: 95, lines: LINES },
  first: 150,
  unlocked: ['tempest', 'endless'],
  opened: OPENS.rime,
} as RunResult;

const ECLIPSE: Partial<HudState> = {
  ...ON,
  film: true,
  bossEntrance: true,
  boss: { id: 'eclipse', ...BOSS_CARDS.eclipse, answer: 'Test.', phase: 1, phases: 4 },
};
/** The gates: first all three, then one of them is taken. */
const GATES: Partial<HudState> = {
  ...ON,
  warning: false,
  lesson: { id: 'gates', still: true, done: false, late: false },
  offer: {
    key: -1,
    cards: [
      { ...GATE, look: 'guns' },
      { ...GATE, look: 'fusion' },
      { ...GATE, look: 'guard' },
    ],
    taken: null,
  },
};
const TAKEN: Partial<HudState> = {
  ...GATES,
  fused: true,
  golden: true,
  level: 6,
  offer: { ...GATES.offer!, taken: 1 },
};
const HARROW: Partial<HudState> = {
  ...ON,
  boss: { id: 'harrow', ...BOSS_CARDS.harrow, answer: '', phase: 1, phases: 3 },
};

/** Several screens on top of each other. They all let some light through, so the browser has to draw every one. */
const FIRST = (
  <>
    <Records />
    <Settings />
    <ResultPage r={LOST} />
  </>
);
const SECOND = (
  <>
    <ResultPage r={WON} />
    <Help />
    {/* The way beyond the sun. The real chart comes after it, because the sky remembers what was shown last. */}
    <ChartSky p={newProfile()} sector="nest" endless={false} onLaunch={() => {}} />
    <StarChart />
    <Title />
  </>
);
/** Somebody who has cleared the first level. */
const ON_THE_WAY: Profile = {
  ...newProfile(),
  sectors: { rime: { cleared: true, rank: 'A', score: 1, time: 1, difficulty: 'medium' } },
};
const THIRD = (
  <>
    <Hangar />
    <ResultPage r={{ ...LOST, wave: 4, bossLeft: null, checkpoint: 2, easier: null, reserve: 0 }} />
    <Credits />
    <LetterPage sector="cinder" />
  </>
);
const FOURTH = (
  <>
    <div className={s.road}>
      <RoadPage p={ON_THE_WAY} ship="kestrel" at={null} />
    </div>
    <div className={s.road} data-second="">
      <RoadPage p={ON_THE_WAY} ship="kestrel" at={{ sector: 'rime', index: 0 }} />
    </div>
    <Loadout p={{ weapon: 'pulse', level: 6, fused: 'pulse', powers: { wings: 2, moons: 1 } }} />
  </>
);

interface Scene {
  hud: Partial<HudState>;
  screens?: ReactNode;
  /** Nothing moves. The browser then paints many layers as one. */
  still?: boolean;
  /** Light on all buttons, as if the mouse was on every one of them. */
  lit?: boolean;
}

/** Together they show everything the game can show. Most of it once while it moves and once while it stands still. */
const SCENES: readonly Scene[] = [
  { hud: ECLIPSE },
  { hud: ECLIPSE, still: true },
  { hud: OFF },
  { hud: HARROW },
  { hud: OFF },
  { hud: ON },
  { hud: ON, still: true },
  { hud: FIRST_LESSON },
  { hud: LATE_LESSON, still: true },
  { hud: SMALL_LESSON },
  { hud: MEETING },
  { hud: MEETING, still: true },
  { hud: GATES },
  { hud: GATES, still: true },
  { hud: TAKEN },
  { hud: OFF, screens: FIRST },
  { hud: OFF, screens: FIRST, still: true, lit: true },
  { hud: OFF, screens: SECOND, lit: true },
  { hud: OFF, screens: SECOND, still: true },
  { hud: OFF, screens: THIRD },
  { hud: OFF, screens: THIRD, still: true, lit: true },
  { hud: OFF, screens: FOURTH },
  { hud: OFF, screens: FOURTH, still: true, lit: true },
];
/**
 * One of everything a tile can hold: a colour blend, a picture with a filter, a plain picture and a surface.
 * What comes after a filter is painted in a way of its own. So is a tile with round corners or with a drawn
 * shape in it. The number changes, so the browser also paints only a part of the tile again.
 */
const Stamp = ({ round, shape }: { round?: boolean; shape?: boolean }) => (
  <figure className={s.stamp} data-round={round ? '' : undefined}>
    <Portrait name="ships/kestrel" className={s.dark} />
    <Portrait name="ships/kestrel" />
    <Portrait name="ships/kestrel" className={s.dark} />
    {shape && <Icon id="nova" />}
    <b data-count="" />
  </figure>
);

/** Milliseconds between two movements, and how many of them every scene gets. */
const FRAME = 25;
const MOVES = 2;
/** The browser must also have drawn this many pictures. It stops asking for new ones while it prepares something. */
const PICTURES = 6;

/**
 * Shows every screen and every part of the flight display while the game is loading, behind the cover.
 * A browser prepares its drawing code when a kind of text or movement appears for the first time,
 * and that takes up to half a second. It must not happen in front of the player.
 */
export const Rehearsal = () => {
  const [at, setAt] = useState(0);
  /** Sizes in real pixels, also when the page is zoomed. */
  const px = (n: number): number => n / devicePixelRatio;
  const stage = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLCanvasElement>(null);
  const scene = SCENES[at]!;
  useEffect(() => hud.set({ ...NOTHING, ...scene.hud }), [scene.hud]);

  useEffect(() => {
    let n = 0;
    let next = 0;
    let moves = 0;
    let pictures = 0;
    let raf = 0;
    const drawn = (): void => {
      pictures++;
      raf = requestAnimationFrame(drawn);
    };
    drawn();
    const step = (): void => {
      // The gauges and numbers have to move as well. The game itself does not draw pictures yet.
      const time = ++n * FRAME;
      const part = (time / 1000) % 1;
      live.shield = live.hull = live.overdrive = live.dash = live.chain = live.bossHp = part;
      live.hullTrail = live.bossTrail = Math.min(1, part + 0.2);
      live.score = time * 271;
      for (const el of stage.current?.querySelectorAll('[data-count]') ?? []) el.textContent = String(n);
      // The film copies the 3D picture when it fades from one place to the next.
      if (app.engine && ghost.current)
        ghost.current.getContext('2d')?.drawImage(app.engine.canvas, 0, 0, ghost.current.width, ghost.current.height);
      for (const draw of app.engine?.afterFrame ?? []) draw(FRAME / 1000);
      if (++moves <= MOVES || pictures <= PICTURES) return;
      moves = pictures = 0;
      if (++next < SCENES.length) setAt(next);
      app.rehearsed(Math.min(1, next / SCENES.length));
    };
    step();
    const id = setInterval(step, FRAME);
    return () => {
      clearInterval(id);
      cancelAnimationFrame(raf);
      hud.set(NOTHING);
    };
  }, []);
  return (
    <div
      ref={stage}
      className={s.stage}
      data-still={scene.still ? '' : undefined}
      data-lit={scene.lit ? '' : undefined}
      aria-hidden="true"
      inert
    >
      <Hud hidden={false} />
      <AwardCard id="rime" />
      <AwardCard id="rime" place="touch" />
      {/* Side by side, because the browser leaves out what is covered. */}
      <div className={s.samples} style={{ top: px(120), left: px(480) }}>
        {/* Chrome has drawing code of its own for layers that fill a whole tile of 256 pixels, */}
        <i className={s.tile} style={{ width: px(256), height: px(256) }} />
        {/* for layers that slide past a round window, */}
        <div className={s.window}>
          <i />
        </div>
        {/* for layers that fill such a window while it moves, like the disc on an award, */}
        <div className={s.disc}>
          <i />
        </div>
        {/* and for much more. */}
        <Stamp />
        <Stamp shape />
        <Stamp round />
        <Stamp round shape />
        <canvas ref={ghost} width={640} height={360} />
        <Button tone="go" icon="camera" onPick={() => {}}>
          Go
        </Button>
      </div>
      {scene.screens}
    </div>
  );
};
