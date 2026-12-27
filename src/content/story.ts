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
  'rime.hornets': { who: 'halden', text: 'Hornets hold their distance and aim. Do not sit still.' },

  'tempest.start': { who: 'halden', text: 'Beautiful, is it not? Do not look for too long.' },
  'tempest.weavers': { who: 'halden', text: 'Weavers fire in fans. The gaps are wider than they look.' },
  'tempest.sowers': { who: 'halden', text: 'That one drops mines. Shoot them early and from far away.' },
  'tempest.fuse': { who: 'halden', text: 'Mines on a string. Hit one and watch.' },
  'tempest.guns': { who: 'halden', text: 'Something up there is aiming at you. Stay between the red lines.' },
  'tempest.darts': { who: 'halden', text: 'More Darts, and they brought friends.' },
  'tempest.needles': { who: 'halden', text: 'Thin red line means move. The beam follows a second later.' },

  'foundry.start': { who: 'halden', text: 'I lived on one of these stations. They melted it down for the shell.' },
  'foundry.bulwark': { who: 'halden', text: 'Shielded gunship. Missiles or a Nova will crack it.' },
  'foundry.cutters': { who: 'halden', text: 'Cutting beams. Nobody told them that the stations are gone.' },
  'foundry.walls': { who: 'halden', text: 'Scrap, coming down in sheets. Slip through.' },
  'foundry.brood': { who: 'halden', text: 'A carrier. Take it down first or you will be fighting Mites all day.' },

  'cinder.start': { who: 'halden', text: 'You can feel the heat from here, can you not? Almost there.' },
  'cinder.storm': { who: 'halden', text: 'Burning rock from the surface. Keep your shield up.' },
  'cinder.walls': { who: 'halden', text: 'The ground is coming up to meet you. Find the gaps, and be quick.' },
  'cinder.elites': { who: 'halden', text: 'Red plating. Those are the good ones. The good bad ones.' },

  'corona.start': { who: 'halden', text: 'That is the shell. Behind it is every morning we ever had.' },
  'corona.guns': {
    who: 'halden',
    text: 'Those lights on the shell are guns. Between the lines, always between the lines.',
  },
  'corona.last': { who: 'halden', text: 'One more push. I can see the gap in the shell from here.' },
  'corona.broods': { who: 'halden', text: 'They are sending everything. Good. It means they are afraid.' },
  'corona.silence': { who: 'shroud', text: 'YOU ARE SMALL AND WARM. BOTH CAN BE FIXED.' },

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
};

/** The last film, picture by picture. The length is in bars of the music, so every cut is on the beat. */
export interface EndingPart {
  id: 'shell' | 'ice' | 'storm' | 'station' | 'observatory' | 'home';
  text: string;
  bars: number;
}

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
