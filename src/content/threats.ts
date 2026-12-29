import type { ThreatId } from '@/sim/types';

export interface Threat {
  name: string;
  /** What to do about it, in eight words at most. */
  answer: string;
}

/** Everything that can hit the ship. The name card, the results and the page "How to fly" all read this. */
export const THREATS: Record<ThreatId, Threat> = {
  // ships
  mite: { name: 'Mite', answer: 'Weak, but never alone. Keep firing.' },
  dart: { name: 'Dart', answer: 'It aims, then rushes. Step to the side.' },
  hornet: { name: 'Hornet', answer: 'It aims where you fly. Turn around often.' },
  weaver: { name: 'Weaver', answer: 'It fires in fans. Fly through the gaps.' },
  sower: { name: 'Sower', answer: 'It drops mines. Get it early.' },
  mine: { name: 'Mine', answer: 'It drifts towards you. Shoot it from afar.' },
  needle: { name: 'Needle', answer: 'First a red line, then the beam.' },
  bulwark: { name: 'Bulwark', answer: 'Missiles or a Nova crack its shield.' },
  brood: { name: 'Brood', answer: 'Full of Mites. Shoot it first.' },
  hound: { name: 'Hound', answer: 'Its shots follow you. Dash through them.' },
  lash: { name: 'Lash', answer: 'Two ships, one beam. Shoot either one.' },
  prism: { name: 'Prism', answer: 'Three beams that turn. Fly ahead of them.' },
  hydra: { name: 'Hydra', answer: 'Break it and three Darts come out.' },
  pod: { name: 'Pod', answer: 'Shoot it before it opens.' },
  elite: { name: 'Burning ships', answer: 'Orange means twice as tough, and faster.' },
  // the place itself
  rock: { name: 'Rock', answer: 'Shoot it, or fly around it.' },
  comet: { name: 'Comet', answer: 'A red line shows its way. Leave it.' },
  wall: { name: 'Rock wall', answer: 'Every wall has one gap.' },
  veil: { name: 'Veil', answer: 'No gap in this one. Dash through.' },
  fuse: { name: 'Mine string', answer: 'Hit one mine and the fire runs on.' },
  barrage: { name: 'Far guns', answer: 'The red lines burn next. Stand between them.' },
  traffic: { name: 'Crossing rocks', answer: 'They come from both sides.' },
  bolt: { name: 'Lightning', answer: 'It strikes where you are. Keep moving.' },
  press: { name: 'Press', answer: 'Two beams close in. Stay in the lane.' },
  sweep: { name: 'Searchlight', answer: 'It turns across everything. Dash through it.' },
  thread: { name: 'Threads', answer: 'They sway. Sway with them.' },
  beat: { name: 'Pulse', answer: 'The next rays show early. Step between.' },
  mirror: { name: 'Glass walls', answer: 'Every shot comes back once.' },
  stream: { name: 'Current', answer: 'It carries the ship. Steer against it.' },
  faller: { name: 'Rising rocks', answer: 'They come from behind. Watch the lines.' },
  // bosses
  harrow: { name: 'Harrow', answer: 'Shoot both pods. Then the core opens.' },
  leviathan: { name: 'Leviathan', answer: 'Shoot the body. The head comes last.' },
  anvil: { name: 'Anvil', answer: 'Four emitters guard the core. Break them.' },
  twins: { name: 'Ash and Ember', answer: 'When one falls, the other gets angry.' },
  eclipse: { name: 'Eclipse', answer: 'Every shutter you break is one gun less.' },
  loom: { name: 'Loom', answer: 'Break a spindle and the gap gets wider.' },
  pharos: { name: 'Pharos', answer: 'Break the lenses. Then the lamp is open.' },
  matriarch: { name: 'Matriarch', answer: 'Break the sacs, or more Mites hatch.' },
  echo: { name: 'Echo', answer: 'It flies like you. Do something new.' },
  nyx: { name: 'Nyx', answer: 'Five phases. You know all of its tricks.' },
};

export const THREAT_ORDER = Object.keys(THREATS) as ThreatId[];
