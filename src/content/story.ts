import type { SectorId } from '@/sim/types';

export type Speaker = 'halden' | 'shroud';

export interface SpeakerDef {
  name: string;
  role: string;
}

export const SPEAKERS: Record<Speaker, SpeakerDef> = {
  halden: { name: 'Halden', role: 'Observatory' },
  shroud: { name: 'Unknown signal', role: 'No source' },
};

export interface RadioText {
  who: Speaker;
  text: string;
}

/** Everything said over the radio during a flight. The keys are used by the sector scripts. */
export const RADIO: Record<string, RadioText> = {
  'rime.start': {
    who: 'halden',
    text: 'Sunward, this is Halden. You are the only light I can see out there. Head for the sun.',
  },
  'rime.mites': { who: 'halden', text: 'Small ones, coming in groups. Break the group before it gets close.' },
  'rime.darts': { who: 'halden', text: 'When a Dart glows, it is about to rush you. Step aside.' },
  'rime.walls': {
    who: 'halden',
    text: 'A wall of ice, from one side to the other. There is always a gap. Or make one.',
  },
  'rime.flock': { who: 'halden', text: 'That is a lot of Mites. Keep firing and keep the chain going.' },
  'rime.storm': { who: 'halden', text: 'Heavy ice ahead. The gold veins carry salvage.' },
  'rime.comets': { who: 'halden', text: 'Comets. A thin red line shows where the next one comes through.' },
  'rime.hornets': { who: 'halden', text: 'Hornets hold their distance and aim. Do not sit still.' },

  'tempest.start': { who: 'halden', text: 'Beautiful, is it not? Do not look for too long.' },
  'tempest.weavers': { who: 'halden', text: 'Weavers fire in fans. The gaps are wider than they look.' },
  'tempest.sowers': { who: 'halden', text: 'That one drops mines. Shoot them early and from far away.' },
  'tempest.fuse': { who: 'halden', text: 'Mines on a string. Hit one and watch.' },
  'tempest.bolts': { who: 'halden', text: 'The lightning follows you. Keep moving and it will miss.' },
  'tempest.guns': { who: 'halden', text: 'Something up there is aiming at you. Stay between the red lines.' },
  'tempest.darts': { who: 'halden', text: 'More Darts, and they brought friends.' },
  'tempest.needles': { who: 'halden', text: 'Thin red line means move. The beam follows a second later.' },

  'foundry.start': { who: 'halden', text: 'I lived on one of these stations. They melted it down for the shell.' },
  'foundry.bulwark': { who: 'halden', text: 'Shielded gunship. Missiles or a Nova will crack it.' },
  'foundry.cutters': { who: 'halden', text: 'Cutting beams. Nobody told them that the stations are gone.' },
  'foundry.press': { who: 'halden', text: 'A press. Stay between the two beams and go where they go.' },
  'foundry.walls': { who: 'halden', text: 'Scrap, coming down in sheets. Slip through.' },
  'foundry.brood': { who: 'halden', text: 'A carrier. Take it down first or you will be fighting Mites all day.' },

  'cinder.start': { who: 'halden', text: 'You can feel the heat from here, can you not? Almost there.' },
  'cinder.storm': { who: 'halden', text: 'Burning rock from the surface. Keep your shield up.' },
  'cinder.walls': { who: 'halden', text: 'The ground is coming up to meet you. Find the gaps, and be quick.' },
  'cinder.elites': { who: 'halden', text: 'Orange plating. Those are the good ones. The good bad ones.' },

  'corona.start': { who: 'halden', text: 'That is the shell. Behind it is every morning we ever had.' },
  'corona.guns': {
    who: 'halden',
    text: 'Those lights on the shell are guns. Between the lines, always between the lines.',
  },
  'corona.last': { who: 'halden', text: 'One more push. I can see the gap in the shell from here.' },
  'corona.broods': { who: 'halden', text: 'They are sending everything. Good. It means they are afraid.' },
  'corona.silence': { who: 'shroud', text: 'YOU ARE SMALL AND WARM. BOTH CAN BE FIXED.' },

  'wake.start': { who: 'halden', text: 'There they go. Every piece of the shell, on the same road. Follow it.' },
  'wake.threads': { who: 'halden', text: 'Threads of light, and they sway. Pick a lane and go where it goes.' },
  'wake.hounds': { who: 'halden', text: 'Hounds. What they fire comes after you. Turn hard and lose it.' },
  'wake.lashes': { who: 'halden', text: 'Two ships with a beam between them. One of them is enough to cut it.' },
  'wake.voice': { who: 'shroud', text: 'YOU TORE ONE NIGHT OPEN. WE HAVE THREAD.' },

  'beacon.start': { who: 'halden', text: 'That was a sun once. Listen. It still ticks.' },
  'beacon.beat': { who: 'halden', text: 'It flashes on the tick. Move between two ticks, not on one.' },
  'beacon.prisms': { who: 'halden', text: 'A Prism turns three beams at once. Fly ahead of them.' },
  'beacon.fast': { who: 'halden', text: 'It ticks faster. I have watched it for years and it never did that.' },
  'beacon.voice': { who: 'shroud', text: 'THIS ONE BURNED FOR A LONG TIME. WE CAN WAIT.' },

  'nest.start': { who: 'halden', text: 'It is warm in there. I do not like that it is warm.' },
  'nest.pods': { who: 'halden', text: 'Those are full. Shoot them before they open.' },
  'nest.hydra': { who: 'halden', text: 'A Hydra comes apart into three Darts. Be somewhere else when it does.' },
  'nest.deep': { who: 'halden', text: 'All of them came from here. Every one, since the first night.' },
  'nest.voice': { who: 'shroud', text: 'SHE HAS COUNTED THEM. SHE KNOWS HOW MANY YOU OWE HER.' },

  'glass.start': { who: 'halden', text: 'So quiet. Do not trust anything that looks back at you.' },
  'glass.mirrors': { who: 'halden', text: 'Glass on both sides. Every shot comes back once. Yours do it too.' },
  'glass.elites': { who: 'halden', text: 'Only the orange ones. It has picked them for you.' },
  'glass.echo': { who: 'shroud', text: 'SO QUIET. DO NOT TRUST ANYTHING THAT LOOKS BACK AT YOU.' },

  'horizon.start': { who: 'halden', text: 'That is it. That is where all of it went.' },

  'horizon.tide': { who: 'halden', text: 'It pulls. First to one side, then to the other. Fly against it.' },
  'horizon.last': { who: 'halden', text: 'If you lose my voice in there, keep going. I will not stop talking.' },
  'horizon.voice': { who: 'shroud', text: 'EVERY LIGHT COMES TO US. YOU HAVE ONLY SAVED US THE WAY.' },

  'endless.start': { who: 'halden', text: 'No plan this time. Just stay in the light as long as you can.' },
};

export interface Briefing {
  /** Two or three short lines, read before the flight. */
  lines: string[];
  /** Said by Halden when the sector is clear. */
  after: string;
}

export const BRIEFINGS: Record<SectorId, Briefing> = {
  rime: {
    lines: [
      'Nine days ago the sun went dim. The Shroud is building a shell around it, plate by plate.',
      'The fleet is gone. You were in the hangar with a broken engine. That is why you are still here.',
      'Fly inward. Start with the ice ring.',
    ],
    after: 'You are through. I can see your engine from the observatory. It is the brightest thing in the sky.',
  },
  tempest: {
    lines: [
      'The storm down there is older than we are, and something has learned to swim in it.',
      'Stay above the clouds. Watch for mines and for thin red lines.',
    ],
    after: 'I have watched that storm for thirty years. I never thought I would see somebody win against it.',
  },
  foundry: {
    lines: [
      'This is where they melt our stations into plates. The furnaces have not stopped since day one.',
      'Four emitters keep the big one alive. Take them out and the core opens.',
    ],
    after: 'No new plates since you left. The furnaces are cold. Thank you for that.',
  },
  cinder: {
    lines: [
      'One planet left before the sun, and it is on fire.',
      'Two pilots guard this road. They were ours once. Do not listen if they call you.',
    ],
    after: 'Ash and Ember were my students. You did right by them.',
  },
  corona: {
    lines: [
      'One gap is left in the shell and you are heading for it.',
      'The machine in front of it is called Eclipse. Break it, and the whole thing comes apart.',
      'Whatever happens, I will keep the window open.',
    ],
    after: 'Look behind you. Look at the ice, the storm, the stations. It is morning everywhere.',
  },
  wake: {
    lines: [
      'I have counted the pieces of the shell. They all left on the same road. Broken things do not do that.',
      'Something pulls them along on threads of light. Follow the threads, but do not touch them.',
    ],
    after: 'The threads are cut. The pieces still know the way, and now so do we.',
  },
  beacon: {
    lines: [
      'This was a sun once, and somebody lived in its light. What is left of it turns, and ticks, and burns.',
      'It flashes on the beat, like a lighthouse. Count with it, and fly between two flashes.',
    ],
    after: 'That lamp burned for nobody, for longer than there have been people. I will leave mine on tonight.',
  },
  nest: {
    lines: [
      'So this is where they come from. The whole cloud is alive, and it is hungry.',
      'Break the pods before they open. An open one is four Mites and a bad mood.',
    ],
    after: 'No new ones will come out of there. I looked twice. I did not want to look a third time.',
  },
  glass: {
    lines: [
      'The sea down there froze in one night, waves and all. Every light that falls on it comes back.',
      'So does every shot, theirs and yours. And if you hear me say something twice, the second time is not me.',
    ],
    after: 'So that is what they think you are. They got the wings right and nothing else.',
  },
  horizon: {
    lines: [
      'A black hole, and around it burns everything that they ever swallowed. This is where the Shroud lives.',
      'It pulls. Never let it choose your way.',
      'The window is still open. Come home when you are done.',
    ],
    after: 'I stopped counting at four hundred. Come home and see for yourself. There is a second chair.',
  },
};

/** A film, picture by picture. The length is in bars of the music, so every cut is on the beat. */
export interface EndingPart {
  id:
    | 'shell'
    | 'ice'
    | 'storm'
    | 'station'
    | 'observatory'
    | 'home'
    | 'fall'
    | 'light'
    | 'beacon'
    | 'glass'
    | 'nest'
    | 'night'
    | 'landing';
  text: string;
  bars: number;
}

/** After the shell around the sun is broken. */
export const ENDING: readonly EndingPart[] = [
  { id: 'shell', text: 'The shell broke along its seams. For an hour it rained black glass into the sun.', bars: 4 },
  { id: 'ice', text: 'The ice of Rime caught the light first.', bars: 2 },
  { id: 'storm', text: 'Then the storm.', bars: 1.5 },
  { id: 'station', text: 'Then, one by one, the windows of the stations.', bars: 2 },
  {
    id: 'observatory',
    text: 'Halden left the observatory door open all day and forgot to write anything down.',
    bars: 2.5,
  },
  {
    id: 'home',
    text: 'Somewhere above it all, one small ship turned around and flew home with the sun behind it.',
    bars: 8,
  },
];

/** After the last level, when the light comes back that was swallowed for so long. */
export const SECOND_ENDING: readonly EndingPart[] = [
  { id: 'fall', text: 'Nyx fell into its own night. For a moment, yours was the only light there was.', bars: 2.5 },
  { id: 'light', text: 'Then the hole gave everything back.', bars: 1.5 },
  { id: 'beacon', text: 'The Beacon stopped ticking and began to shine.', bars: 2 },
  { id: 'glass', text: 'The Glass Sea caught the light and passed it on.', bars: 2 },
  { id: 'nest', text: 'The Nest was quiet, and it stayed quiet.', bars: 1.5 },
  {
    id: 'night',
    text: 'Halden carried a chair outside, counted to four hundred, and then just looked.',
    bars: 2.5,
  },
  { id: 'landing', text: 'One of the lights was moving. It was on its way home.', bars: 8 },
];

/** The last words under the name of the game. After the first film the journey goes on, so it says where. */
export const FAREWELL = {
  sun: {
    thanks: 'It is morning everywhere. Thank you for flying.',
    next: 'But most of the shell never fell into the sun. The pieces are leaving, and they all go the same way.',
  },
  stars: { thanks: 'It is night again, and nobody minds. Thank you for flying.', next: null },
} as const;
