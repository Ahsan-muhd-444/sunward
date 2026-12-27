import type { Song, SongId } from '../synth/song';
import { beacon, glass as glassSea, horizon, nest, wake } from './beyond';
import { echo, loom, matriarch, nyx, pharos } from './beyondBosses';
import { anvil, eclipse, harrow, leviathan, twins } from './bosses';
import { bass, bell, choir, glass, lead, pad } from './instruments';
import { cinder, corona, foundry, rime, tempest } from './sectors';

/** Title, star chart and hangar. The drums only join in once the player looks around. */
const menu: Song = {
  id: 'menu',
  bpm: 82,
  loop: true,
  patches: {
    pad: { ...pad, cutoff: 760, attack: 1.1, gain: 0.095 },
    bass: { ...bass, gain: 0.24, cutoff: 200, sweep: 1 },
    arp: { ...glass, gain: 0.085, delay: 0.5 },
    bell: { ...bell, gain: 0.17 },
  },
  low: { bass: 38, arp: 62, pad: 61 },
  faders: {
    bass: { from: 0, to: 0.1 },
    kick: { from: 0.4, to: 0.55 },
    rim: { from: 0.4, to: 0.55 },
    shaker: { from: 0.35, to: 0.5 },
  },
  order: [0, 1, 2, 1],
  sections: [
    {
      chords: 'Dm9 | Bbmaj7 | Fadd9 | C | Dm9 | Bbmaj7 | Gm9 | Am7',
      bass: ['r---------------'],
      arp: ['0---3---5---6---', '0---3---5---3---'],
      drums: { kick: ['x.........x.....'], shaker: ['oxoxoxoxoxoxoxox'], rim: ['....x.......x...'] },
    },
    {
      chords: 'Dm | Dm/F | Bb | C | Dm7 | F | Gm7 | Am7',
      bass: ['r-------------f-'],
      arp: ['0-3-4-3-6-3-4-3-'],
      bell: 'D5:6 A5:6 G5:4 | A5:12 -:4 | Bb5:6 A5:6 F5:4 | G5:12 -:4 | D5:6 A5:6 C6:4 | D6:10 C6:2 A5:4 | Bb5:6 A5:4 G5:6 | A5:14 -:2',
      drums: { kick: ['x.....x...x.....'], shaker: ['oxoxoxoxoxoxoxox'], rim: ['....x.......x..x'] },
    },
    {
      chords: 'Bbmaj7 | C | Am7 | Dm9 | Bbmaj7 | C | Dm9 | Dm9',
      bass: ['r-------r-------'],
      arp: ['0-3-5-6-8-6-5-3-'],
      bell: '-:8 F5:8 | E5:16 | -:8 G5:8 | F5:16 | -:8 A5:8 | G5:16 | -:16 | -:16',
      drums: { kick: ['x.........x.....'], shaker: ['oxoxoxoxoxoxoxox'], rim: ['....x.......x...'] },
    },
  ],
};

/** The melody in a major key, for the first time. */
const victory: Song = {
  id: 'victory',
  bpm: 104,
  loop: false,
  patches: { pad: { ...choir, gain: 0.13 }, bass, arp: { ...glass, gain: 0.1 }, lead: { ...lead, gain: 0.13 }, bell },
  low: { bass: 38, arp: 62, pad: 62 },
  sections: [
    {
      chords: 'D | G | A | Dadd9 | Dadd9',
      crash: true,
      lead: 'D5:3 A5:3 G5:2 A5:8 | B5:6 A5:6 F#5:4 | G5:4 A5:4 C#6:8 | D6:16 | -:16',
      bell: '-:16 | -:16 | -:16 | F#6:4 A6:4 D7:8 | -:16',
      bass: ['r.r.r.r.r.r.r.r.', 'r.r.r.r.r.r.r.r.', 'r.r.r.r.r.r.r.r.', 'r---------------', '................'],
      arp: ['0347347a347a7430', '0347347a347a7430', '0347347a347a7430', '0-3-4-7-8-7-4-3-', '0---------------'],
      drums: {
        kick: ['x.....x.x.....x.', 'x.....x.x.....x.', 'x.....x.x.x.x.x.', 'x...............', '................'],
        snare: ['....X.......X...', '....X.......X...', '....X.....x.XoXo', '................', '................'],
        hat: ['xoxoxoxoxoxoxoxo', 'xoxoxoxoxoxoxoxo', 'xoxoxoxoxoxoxoxo', '................', '................'],
        crash: ['................', '................', '................', 'X...............', '................'],
      },
    },
  ],
};

const defeat: Song = {
  id: 'defeat',
  bpm: 68,
  loop: false,
  patches: { pad: { ...pad, cutoff: 520, gain: 0.11 }, bass: { ...bass, gain: 0.22, cutoff: 170 }, bell },
  low: { bass: 38, pad: 58 },
  sections: [
    {
      chords: 'Dm9 | Bbmaj7 | Gm9 | Dm9 | Dm9',
      bass: ['r---------------'],
      bell: 'A5:8 F5:8 | D5:16 | Bb5:8 A5:8 | D5:16 | -:16',
      drums: {
        boom: ['x...............', '................', '................', '................', '................'],
      },
    },
  ],
};

/** The sun is back. */
const ending: Song = {
  id: 'ending',
  bpm: 88,
  loop: true,
  patches: {
    pad: { ...choir, gain: 0.12 },
    bass: { ...bass, gain: 0.26 },
    arp: { ...glass, gain: 0.095 },
    lead: { ...lead, gain: 0.105, attack: 0.05, cutoff: 1900 },
    bell,
  },
  low: { bass: 38, arp: 62, pad: 62 },
  // The film of the ending is cut to this: four quiet bars, eight for the light, then the ship.
  order: [0, 1, 2, 3, 2],
  sections: [
    {
      chords: 'Bm9 | Gmaj9 | Em9 | Asus4',
      force: 0.42,
      bass: ['r---------------'],
      bell: '-:12 F#5:4 | -:8 D6:8 | -:12 B5:4 | -:16',
      drums: { boom: ['x...............', '................', 'x...............', '................'] },
      rise: true,
    },
    {
      chords: 'Dadd9 | Gmaj7 | D/F# | A | Bm7 | Gmaj7 | D/F# | A',
      force: 0.68,
      bass: ['r---------------'],
      arp: ['0-3-4-3-6-3-4-3-'],
      bell: '-:8 F#5:8 | -:16 | -:8 A5:8 | -:16 | -:8 D6:8 | B5:16 | A5:16 | -:16',
      drums: { shaker: ['oxoxoxoxoxoxoxox'] },
      rise: true,
    },
    {
      chords: 'D | D/F# | Bm | G | D | F#m | G | A',
      crash: true,
      bass: ['r-----r---r-----', 'r-----r---r---f-'],
      arp: ['0343643403436434'],
      lead: 'D5:6 A5:6 G5:4 | A5:12 -:4 | B5:6 A5:6 F#5:4 | G5:12 -:4 | D5:6 A5:6 B5:4 | C#6:10 B5:2 A5:4 | B5:6 A5:4 G5:6 | A5:14 -:2',
      drums: {
        kick: ['x.....x...x.....'],
        snare: ['....x.......x...'],
        hat: ['xoxoxoxoxoxoxoxo'],
        shaker: ['oxoxoxoxoxoxoxox'],
      },
    },
    {
      chords: 'G | A | F#m | Bm | G | A | Dadd9 | Dadd9',
      force: 0.82,
      bass: ['r-------r-----f-'],
      arp: ['0-3-4-6-7-6-4-3-'],
      bell: 'B5:8 D6:8 | C#6:12 A5:4 | A5:8 C#6:8 | D6:16 | B5:8 D6:8 | E6:12 C#6:4 | D6:16 | -:16',
      drums: { kick: ['x.........x.....'], shaker: ['oxoxoxoxoxoxoxox'], rim: ['....x.......x...'] },
      rise: true,
    },
  ],
};

export const SONGS: Record<SongId, Song> = {
  menu,
  rime,
  tempest,
  foundry,
  cinder,
  corona,
  harrow,
  leviathan,
  anvil,
  twins,
  eclipse,
  wake,
  beacon,
  nest,
  glass: glassSea,
  horizon,
  loom,
  pharos,
  matriarch,
  echo,
  nyx,
  victory,
  defeat,
  ending,
};
