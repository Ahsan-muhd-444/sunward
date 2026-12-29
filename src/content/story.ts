import type { SectorId } from '@/sim/types';

/**
 * The story in short. The sun goes dark, and somebody very polite is carrying its light away. The pilot is a cadet who
 * never finished flight school. Wren is the instructor program on board, Halden watches from an observatory with two
 * chairs, and Noor, twelve years old, is the pilot's sister at home. Every boss leaves something behind, and the ten
 * things together say what all of it was for.
 */
export type Speaker = 'wren' | 'halden' | 'noor' | 'ash' | 'shroud';

export interface SpeakerDef {
  name: string;
  role: string;
}

export const SPEAKERS: Record<Speaker, SpeakerDef> = {
  wren: { name: 'Wren', role: 'On board' },
  halden: { name: 'Halden', role: 'Observatory' },
  noor: { name: 'Noor', role: 'Home' },
  ash: { name: 'Ash', role: 'On your left wing' },
  shroud: { name: 'Unknown signal', role: 'No source' },
};

export interface RadioText {
  who: Speaker;
  text: string;
}

const wren = (text: string): RadioText => ({ who: 'wren', text });
const halden = (text: string): RadioText => ({ who: 'halden', text });
const noor = (text: string): RadioText => ({ who: 'noor', text });
const shroud = (text: string): RadioText => ({ who: 'shroud', text });

/** Everything said over the radio during a flight. The keys are used by the sector scripts. */
export const RADIO: Record<string, RadioText> = {
  'rime.start': halden('Sunward, this is Halden. Yours is the only engine I can see out there.'),
  'rime.mites': wren('Mites. They come in groups. Break the group first.'),
  'rime.darts': wren('A Dart glows before it rushes. Step aside then.'),
  'rime.flock': wren('Lots of Mites. Keep firing, keep the chain.'),
  'rime.storm': wren('Heavy ice. The gold veins carry salvage.'),
  'rime.comets': wren('Comets. The red line shows where they pass.'),
  'rime.hornets': wren('Hornets keep away and aim. Do not sit still.'),

  'tempest.start': halden('Thirty years I have watched that storm. You are the first one to go in.'),
  'tempest.weavers': wren('Weavers fire in fans. The gaps are wide.'),
  'tempest.sowers': wren('That one drops mines. Shoot them from far away.'),
  'tempest.fuse': wren('Mines on a string. Hit one and watch.'),
  'tempest.bolts': wren('The lightning aims at you. Keep moving.'),
  'tempest.guns': wren('Stay between the red lines.'),
  'tempest.darts': wren('More Darts, and they brought friends.'),

  'foundry.start': halden('I was born on one of these stations. Second deck, the window with the geranium.'),
  'foundry.bulwark': wren('A Bulwark. Missiles or a Nova crack the shield.'),
  'foundry.needles': wren('Needles. First a thin red line, then the beam.'),
  'foundry.cutters': wren('Cutting beams. Nobody told them to stop.'),
  'foundry.press': wren('A press. Stay between the beams and move along.'),

  'cinder.start': halden('Two of my students guard this road now. I taught them everything they know.'),
  'cinder.brood': wren('A Brood carries Mites. Shoot it down first.'),
  'cinder.storm': wren('Burning rock. Look after your shield.'),
  'cinder.walls': wren('Walls of slag. Every one of them has a gap.'),
  'cinder.elites': wren('Orange plating. Tougher, and worth more.'),

  'corona.start': noor('Can you see me waving? I know you cannot. I am waving anyway.'),
  'corona.light': wren('The light sweeps across. Hide behind a plate.'),
  'corona.guns': wren('The shell has guns. Stay between the lines.'),
  'corona.last': wren('One more push. I can see the gap.'),
  'corona.broods': wren('They are sending everything they have.'),
  'corona.silence': shroud('DO NOT BE AFRAID. IT DOES NOT HURT A STAR.'),

  'wake.start': halden('Every piece of the shell, on the same road. Broken things do not do that.'),
  'wake.threads': wren('Threads of light. Pick a lane and sway with it.'),
  'wake.hounds': wren('Hounds. Their shots follow you. Turn hard.'),
  'wake.lashes': wren('Two ships, one beam. Shoot one and it breaks.'),
  'wake.voice': shroud('PLEASE DO NOT CUT THE THREADS. SOMEBODY IS WAITING AT THE OTHER END.'),

  'beacon.start': halden('That was a sun once. Somebody left it on when they went away.'),
  'beacon.beat': wren('It flashes on the tick. Move between two ticks.'),
  'beacon.prisms': wren('A Prism turns three beams. Fly ahead of them.'),
  'beacon.fast': wren('It ticks faster. I think it has seen us.'),
  'beacon.voice': shroud('COME HOME. COME HOME. COME HOME. IT IS STILL CALLING. NOBODY IS LATE YET.'),

  'nest.start': halden('It is warm in there. I do not like that it is warm.'),
  'nest.pods': wren('Those are full. Shoot them before they open.'),
  'nest.hydra': wren('A Hydra breaks into three Darts. Keep away.'),
  'nest.deep': wren('It is not a hive. It has little beds.'),
  'nest.voice': shroud('PLEASE BE QUIET IN HERE. THEY WERE MADE TO KEEP HER COMPANY.'),

  'glass.start': noor('I turned thirteen. There was cake. I ate your piece, it was going bad.'),
  'glass.mirrors': wren('Glass on both sides. Every shot comes back once.'),
  'glass.elites': wren('Only orange ones. It has picked them for you.'),
  'glass.echo': shroud('THERE WAS CAKE. I ATE YOUR PIECE. IS THIS HOW YOU TALK TO SOMEBODY YOU MISS?'),

  'horizon.start': halden('Time runs slowly where you are going. Every minute for you is months for us.'),
  'horizon.friends': { who: 'ash', text: 'Ash and Ember, on your wings. You came back for us once.' },
  'horizon.truce': halden('The small ones are not shooting. They know who left their beds alone.'),
  'horizon.tide': noor('I am fourteen. Halden lets me clean the big lens.'),
  'horizon.noor2': noor('Seventeen now. I found our house from orbit. The light is on.'),
  'horizon.last': noor('I am twenty. I still draw the sun. I am better at it now.'),
  'horizon.voice': shroud('SHE ONLY SAID: LEAVE THE LIGHT ON. SO WE DID.'),

  'endless.start': wren('No plan this time. Stay in the light as long as you can.'),

  // The first words of a new try, while the ship is on its way.
  'again.one': wren('Again. I saved what we learned. You bring the hands.'),
  'again.two': wren('My last cadet needed nine tries for this one. I never told them.'),
  'again.three': wren('Halden is pretending not to watch. The kettle has been on for an hour.'),
  'again.four': wren('Noor asked how it is going. I said: closer.'),
};

export interface Briefing {
  /** Two or three short lines, read before the flight. */
  lines: string[];
  /** Said by Halden when the sector is clear. */
  after: string;
  /** How much of the sunlight still arrives at home, in percent. */
  light: number;
  /** How long a message takes from here to home. */
  delay: string;
}

export const BRIEFINGS: Record<SectorId, Briefing> = {
  rime: {
    lines: [
      'Nine days ago the sun went dim. Something is building a shell around it, plate by plate.',
      'The fleet flew out and did not come back. You were still in flight school, one exam short.',
      'This is the exam. Wren is on board, and she knows every button.',
    ],
    after: 'You are through. From here your engine is the brightest thing in the sky.',
    light: 91,
    delay: '4 h 10 min',
  },
  tempest: {
    lines: [
      'Whatever takes the light rests in this storm, and something big has learned to swim in it.',
      'Stay above the clouds. Watch for mines and for thin red lines.',
    ],
    after: 'I have watched that storm for thirty years, and today I saw somebody win against it.',
    light: 84,
    delay: '2 h 40 min',
  },
  foundry: {
    lines: [
      'They melt our stations into plates here. Everybody was carried out first, and set down gently. Why?',
      'Four emitters keep the big one alive. Take them out and the core opens.',
    ],
    after: 'No new plates since you left. The furnaces are cold.',
    light: 76,
    delay: '43 min',
  },
  cinder: {
    lines: [
      'One planet left before the sun, and it is on fire.',
      'Ash and Ember guard this road. They were my best students. Now they do not answer me.',
    ],
    after: 'Their engines are off. Their voices are their own again.',
    light: 67,
    delay: '12 min',
  },
  corona: {
    lines: [
      'One gap is left in the shell and you are heading for it.',
      'The machine in front of it is called Eclipse. Break it, and the whole thing comes apart.',
      'Your sister is up here with me. She has brought her crayons and she is not leaving.',
    ],
    after: 'Look behind you. The ice, the storm, the stations. It is morning everywhere.',
    light: 58,
    delay: '8 min',
  },
  wake: {
    lines: [
      'It was morning for one day. Then the pieces of the shell flew off, and they took light with them.',
      'Something pulls them along on threads. Follow the threads, but do not touch them.',
    ],
    after: 'The threads are cut. The pieces still know the way, and now so do we.',
    light: 97,
    delay: '3 days',
  },
  beacon: {
    lines: [
      'This was a sun once. What is left of it turns, and ticks, and burns.',
      'It flashes on the beat, like a lighthouse. Count with it, and fly between two flashes.',
    ],
    after: 'It called for longer than there have been people. I will leave my own lamp on tonight.',
    light: 92,
    delay: '5 weeks',
  },
  nest: {
    lines: [
      'So this is where the small ones come from. The whole cloud is warm.',
      'Break the pods before they open. An open one is four Mites and a bad mood.',
    ],
    after: 'It is quiet in there now. I looked twice. I did not want to look a third time.',
    light: 86,
    delay: '4 months',
  },
  glass: {
    lines: [
      'The sea down there froze in one night, waves and all. Every light that falls on it comes back.',
      'So does every shot, theirs and yours. If you hear one of us say something twice, the second is not us.',
    ],
    after: 'So that is what they think you are. They got the wings right and nothing else.',
    light: 79,
    delay: '9 months',
  },
  horizon: {
    lines: [
      'A black hole. All the light they ever took goes in there, to one single place.',
      'It pulls, and it slows down time. Wren stays at the edge with her lamp on, so that you find the way out.',
      'From here on you fly alone. You have passed the exam a while ago.',
    ],
    after: 'I stopped counting the days. Come home and see for yourself.',
    light: 71,
    delay: 'Nobody knows',
  },
};

/** Things that only the pilot can decide. Each of them changes a flight that comes later. */
export type ChoiceId = 'twins' | 'nest' | 'lamp';

export interface ChoiceDef {
  question: string;
  options: readonly [ChoiceOption, ChoiceOption];
}

export interface ChoiceOption {
  id: string;
  label: string;
  text: string;
}

export const CHOICES: Record<ChoiceId, ChoiceDef> = {
  twins: {
    question: 'Ash and Ember are drifting, with no engines and air for an hour. What now?',
    options: [
      { id: 'home', label: 'Bring them home', text: 'It takes one of your spare ships in the next level.' },
      { id: 'on', label: 'Fly on', text: 'Somebody else may find them. You keep all your ships.' },
    ],
  },
  nest: {
    question: 'The rest of the nest is asleep. What do you do with it?',
    options: [
      { id: 'spare', label: 'Let it sleep', text: 'You get nothing for it. They may remember you.' },
      { id: 'burn', label: 'Burn it down', text: 'The hull plates alone are worth 400 salvage.' },
    ],
  },
  lamp: {
    question: 'All the light there is burns in one small lamp next to her bed. What do you do?',
    options: [
      {
        id: 'stars',
        label: 'Open the lamp',
        text: 'Every star gets its light back at once. She wakes up in the dark.',
      },
      { id: 'carry', label: 'Carry her out', text: 'Slowly, with the lamp. It costs you years at home.' },
    ],
  },
};

/** What a boss leaves behind, and what arrives from home. It comes once, after the first win. */
export interface Letter {
  found: { name: string; text: string };
  noor: string;
  /** Halden wonders about something. The next level knows more. */
  hook: string;
  choice?: ChoiceId;
}

export const LETTERS: Record<SectorId, Letter> = {
  rime: {
    found: { name: 'A lamp in wool', text: 'It was inside Harrow, still lit, and packed so that it would not break.' },
    noor: 'I drew the sun today before I forget how big it is. Halden says that is a good reason. Is it bigger than this?',
    hook: 'A machine that attacks us, and it packs a lamp in wool. Who does that?',
  },
  tempest: {
    found: {
      name: 'A jar of daylight',
      text: 'Leviathan did not eat it. It carried it in its mouth, like a cat carries a kitten.',
    },
    noor: 'We wear coats in school now. I told everybody that the bright dot is you. Nobody believed me until it moved.',
    hook: 'So they do not burn our light. They collect it. For whom?',
  },
  foundry: {
    found: {
      name: 'A blueprint',
      text: 'The plates are not armour. The whole shell is one lantern, and the drawing has a handle.',
    },
    noor: 'The street lights are on all day. Mum says goodnight at lunch. I am keeping one sunflower alive with a torch.',
    hook: 'A handle, Sunward. How big is the hand?',
  },
  cinder: {
    found: { name: 'Two logbooks', text: 'The last page is the same in both: it asked us so politely.' },
    noor: 'It snowed today, and it is August. I put one snowball in the freezer for you. Then I noticed that I could have left it outside.',
    hook: 'They asked my students, and my students said yes. What did they tell them?',
    choice: 'twins',
  },
  corona: {
    found: {
      name: 'A label',
      text: 'It was on the inside of the shell, where nobody could read it: HANDLE WITH CARE.',
    },
    noor: 'IT IS MORNING! Everybody ran out in pyjamas, even Halden. I made you a medal. It is made of a jam lid.',
    hook: 'Enjoy the morning. And then look at the pieces of the shell. Why are they all flying the same way?',
  },
  wake: {
    found: {
      name: 'A spool of light',
      text: 'There is a length on it, in a very old script. It reaches past every star we know.',
    },
    noor: 'It got a bit darker again. Only a bit. I noticed first, because I draw it every day.',
    hook: 'Somebody measured that thread to reach one place exactly. What is at the end?',
  },
  beacon: {
    found: {
      name: 'A recording',
      text: 'Two words, every four seconds, for longer than there have been people: COME HOME.',
    },
    noor: 'Your letters take so long that I answer the old ones twice. Halden got a second chair. He says it is for nobody.',
    hook: 'A lighthouse is for somebody who is out late. Who never came home?',
  },
  nest: {
    found: {
      name: 'A mobile',
      text: 'Tiny Mites on strings, turning over a bed. The bed is empty, and it is the size of yours.',
    },
    noor: 'Do the small ones have a mother? I asked Halden. He went quiet and made tea, and then he forgot to drink it.',
    hook: 'This was never a hive. It is a nursery. Where is the child?',
    choice: 'nest',
  },
  glass: {
    found: {
      name: 'A mask',
      text: 'It has your face. Something was practising how to look like somebody who comes back.',
    },
    noor: 'Wren wrote to me. She stays behind at the edge so that you can find the way out. I told her she has to come too.',
    hook: 'One place left. If all that light is a night lamp, somebody in there is afraid of the dark.',
  },
  horizon: {
    found: {
      name: 'A room',
      text: 'A bed, a shelf, a lamp with all the light there ever was, and a child, asleep. Her people are gone since before our sun. For her it has been twenty minutes. Nobody told the machines to stop.',
    },
    noor: 'I do not know how old I am when you read this. The window is open. I mean it. It is freezing in here.',
    hook: 'They kept a promise for too long. Now somebody has to end it kindly.',
    choice: 'lamp',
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
  { id: 'station', text: 'Then the windows of the stations, one by one.', bars: 2 },
  {
    id: 'observatory',
    text: 'Halden left the observatory door open all day. Noor drew on the good paper.',
    bars: 2.5,
  },
  {
    id: 'home',
    text: 'Somewhere above it all, one small ship turned around and flew home with the sun behind it.',
    bars: 8,
  },
];

/** After the last level, when the lamp was opened and every star got its light back at once. */
export const SECOND_ENDING: readonly EndingPart[] = [
  { id: 'fall', text: 'You opened the lamp. For a moment, yours was the only light there was.', bars: 2.5 },
  { id: 'light', text: 'Then the hole gave everything back.', bars: 1.5 },
  { id: 'beacon', text: 'The Beacon stopped calling and began to shine.', bars: 2 },
  { id: 'glass', text: 'The Glass Sea caught the light and passed it on.', bars: 2 },
  { id: 'nest', text: 'In the Nest, the small ones went to sleep.', bars: 1.5 },
  { id: 'night', text: 'Noor was twenty-four. She sat in the second chair and counted stars out loud.', bars: 2.5 },
  { id: 'landing', text: 'One of them was moving. She stopped counting.', bars: 8 },
];

/** The same pictures, but the child came along, and the way out took years. */
export const LAMP_ENDING: readonly EndingPart[] = [
  { id: 'fall', text: 'You carried her out, lamp and all, one slow step after the other.', bars: 2.5 },
  { id: 'light', text: 'At the edge she opened it herself.', bars: 1.5 },
  { id: 'beacon', text: 'The Beacon had called for her all that time. She waved back.', bars: 2 },
  { id: 'glass', text: 'The Glass Sea showed two faces in one window.', bars: 2 },
  { id: 'nest', text: 'In the Nest, the small ones knew her at once.', bars: 1.5 },
  { id: 'night', text: 'Noor was forty-one. There were three chairs now, and one of them was very small.', bars: 2.5 },
  { id: 'landing', text: '"You are late," she said, and kept the window open.', bars: 8 },
];

/** The last words under the name of the game. After the first film the journey goes on, so it says where. */
export const FAREWELL = {
  sun: {
    thanks: 'It is morning everywhere. Thank you for flying.',
    next: 'But most of the shell never fell into the sun. The pieces are leaving, and they all go the same way.',
  },
  stars: { thanks: 'It is night again, and nobody minds. Thank you for flying.', next: null },
  lamp: { thanks: 'It is late, and everybody is home. Thank you for flying.', next: null },
} as const;
