# Sunward: how it is built

How the code is organised, and why. It is worth reading before you change something.

## The main idea

The rules of the game do not know that there is a screen. They run on their own, 120 times per
second, and write down what happened: this ship was hit, that rock broke. Everything you see and hear
listens to that list.

```mermaid
flowchart LR
  input[Keyboard, mouse, gamepad, touch] --> sim
  sim["src/sim<br/>rules of the game"] -- "list of events<br/>(kill, hit, dash, ...)" --> render["src/render<br/>3D picture"]
  sim --> audio["src/audio<br/>music and sounds"]
  sim --> hud["src/game + src/ui<br/>display, records, awards"]
  content["src/content<br/>ships, enemies, sectors, texts"] --> sim
```

This has two advantages. The rules can be tested without a browser, and then a flight that lasts four to six
minutes is over in one or two seconds. And every flight can be repeated, because all random numbers come from one
seed. The same seed with the same keys always gives the same flight, so when a test finds a bug I can look at it
again.

## Folders

| Folder | What is inside |
|---|---|
| `src/core` | Small helpers: maths, random numbers, object pools, scripts that can wait |
| `src/content` | Data: ships, weapons, powers, enemies, modes, flight paths, sectors, lessons, story texts, icons |
| `src/sim` | The rules: player, powers, enemies, shots, collisions, bosses, score. No graphics, no DOM |
| `src/game` | Glue: the main loop, input, saves, settings, records, awards, the two films |
| `src/render` | The 3D picture: models, skies, effects, camera, picture size control |
| `src/audio` | The synthesizer, the 24 songs and the recipes for the 71 sounds |
| `src/ui` | Menus and flight display in React |
| `src/lab` | A page for looking at one model or effect alone (`lab.html`) |
| `tests`, `e2e` | Unit tests and browser tests |
| `tools` | Scripts that measure speed, balance and loudness, and take pictures |

## What happens in one picture

1. `game/engine.ts` gets called by the browser and reads the input.
2. `game/clock.ts` works out how many steps of 1/120 second have passed and runs `sim/world.ts`
   that many times. In slow motion it runs fewer.
3. The events of these steps go to the picture, the sound and the display.
4. `render/gameView.ts` moves all models. It draws them *between* the last two steps, so the
   movement is even on a 60 Hz screen and on a 144 Hz screen.
5. `render/stage.ts` draws the sky, then the scene, then glow, light shafts, bent space and colours.

## How sectors and bosses are written

A sector is a script that can wait. It reads almost like a list:

```ts
yield* d.squad('mite', 'swoop', 6);
yield d.cleared(8);
yield* d.boss('harrow');
```

`yield` means "go on when this is done". The bosses in `src/sim/bosses` work the same way, so even an
attack that takes ten seconds is only a few lines that you read from top to bottom.

The script only says what comes. How much it hurts depends on the "heat", a small table in `src/sim/heat.ts`. The first
sector has heat 1, the last one heat 10, and in Endless it climbs a little with every wave. Health, damage, speed and
fire rate of everything hostile come from there. So when I want the whole game to be harder, I change a few numbers in one
file and not ten scripts.

The three modes are one more table, `DIFFICULTIES` in `src/content/enemies.ts`. It says how many enemies may attack at the
same time, how long a warning stays, how long a shot has to be in the air at least, and where the checkpoints are. No level
asks which mode it is in.

## Lessons, name cards and checkpoints

Level 1 is a script like all the others. `d.teach('dash')` stops the enemies, shows the key and goes on when the player has
done it. When a kind of enemy appears for the first time, `World.meet` stops the fight and the display puts a card next to
it. What somebody has already learned is in the save, so nobody has to read the same thing twice.

At a checkpoint the rules put everything that matters into one small object: the wave, the plane, the score and the shots
fired. A lost flight starts again from that object. It is saved as well, so you can close the browser and go on
tomorrow.

The save is a piece of text in the browser of the player. With version 3 everybody starts at level 1 again, because the
levels and the story are new. For that the save got a new name (`SAVE` in `src/game/profile.ts`). The old one stays where it is,
and the game does not read it any more. Settings have their own save, so nobody has to set the keys or the sound again.

## The flight of the day

There is no server. The date is the seed, so everybody gets the same level and the same rocks on the same day.
`src/game/daily.ts` picks a level that the player has already won and one of five rules from `src/content/twists.ts`.

## How the powers work

`src/content/powers.ts` has the names and texts of the 21 powers, and `src/sim/powers.ts` says what they do. When a wave is
over and it is time for the gates, `src/sim/cards.ts` deals three cards that fit the plane. There is always something to
attack with and something to survive with. Powers you already have come up more often, because otherwise you could
never finish a plan.

A save does not keep the plane. It keeps the list of cards you took in each sector, and `src/game/road.ts` builds the
plane out of that list again. That is why you can swap a single choice in the hangar later, or fly a sector
a second time, without anything getting mixed up.

## Where the graphics come from

The models are put together in code from cross-sections and simple shapes (`render/models`).
`render/kit.ts` merges a whole ship into one mesh, and `render/materials/hull.ts` paints panel lines and
dirt on it, rivets along the edges and small chips where the paint has come off. When a ship gets hit, the same material shows soot and glowing cracks.

Skies and planets are noise, which means random numbers that are smoothed until they look like clouds or
rock. The game paints them once into a texture while it loads, so even a very detailed sky costs almost
nothing during the flight. Explosions are different: they are small clouds of fire that the graphics card
calculates for every pixel, every time.

The ships in the menus are photos of the real models. To take them again, run `npm run dev` and then
`node tools/portraits.ts`.

## How you can tell what is dangerous

In the first version there were rocks in the background, and players could not tell them from the real ones. Now three
things work together:

- Nothing solid is in the background any more. While you fight, all skies, planets and clouds go through one small function
  in `render/calm.ts`. It takes away light and colour, and bright places lose the most.
- Everything that can hurt you is drawn twice (`render/gl/edge.ts`). The second copy is a bit thicker, red, and turned
  inside out, so only a thin line of it looks out around the model. The line has the same width near and far.
- Things that come from far away are drawn a little larger there than they are. By the time they can hit you they have
  their real size.

`node tools/sight.ts` puts every enemy and every rock into the picture of every sector and compares each one with what is
behind it. The browser tests use the same code.

## How it stays smooth

This was the hardest part. Everything in this table fixed something I could measure:

| Problem | What helped |
|---|---|
| Creating and deleting thousands of shots makes the browser clean up in the middle of a fight | All shots, enemies and sparks come from pools that are filled at the start |
| Hundreds of ships and rocks mean hundreds of draw calls | One call per kind (instancing) |
| Weaker graphics chips cannot draw every pixel of a full screen | `render/adaptive.ts` changes the size of the 3D picture a little, many times per minute. Text and menus stay sharp |
| The first explosion stuttered because its shader was built at that moment | `render/warmUp.ts` draws one of everything behind the loading screen |
| Building these shaders one after the other made the loading screen slow | `render/gl/ahead.ts` first asks the browser for all of them together. It builds them side by side on all cores, and the first visit became more than two seconds shorter |
| Menus stopped for up to 0.17 seconds when they opened for the first time | Chrome builds small programs of its own for every new kind of button, blur or moving text. `ui/hud/Rehearsal.tsx` shows all screens once, hidden behind the loading screen |
| Animated widths, shadows and filters make the browser paint again and again | Everything in the display moves with `transform` and `opacity` only |
| React is too slow for 144 updates per second | Bars and numbers read the mutable `live` object once per picture. React only hears about slow changes like a new weapon |

The numbers are in [04-testing.md](04-testing.md).

## Windows of every shape

Everything in the menus is measured in text sizes (`rem`). A column is 30 of them wide, a gap is 2. The text
grows and shrinks with the window, so a small laptop and a big monitor show the same page.

Then I opened the game in half of my screen. Text must stay readable, so at some point it stops shrinking, and
from there on things ran into each other. My first rules asked for the shape of the window. That did not help,
because a small window and a tablet can have the same shape. Now every rule asks how many text sizes fit:

```css
@container (width <= 90rem) {
  /* two columns instead of three */
}
```

The hangar works in a similar way. The style sheet says which part of the window is free, and `HangarScene.fit`
in `src/game/menuScenes.ts` moves the camera until the whole ship is in it, from whatever side you look. On phones
the menus also stay away from the round corners and from the hole for the front camera.

![The hangar on an upright tablet, on the same tablet turned to its side, and on a phone](images/windows.webp)

The bar of the browser takes up to a quarter of a phone that lies on its side. On Android the first tap switches to
full screen, and most phones then turn the picture by themselves (`src/game/fullScreen.ts`). Whoever leaves it with the
button is not asked again. Safari on an iPhone only allows full screen for videos. Its bars go away when a page is
scrolled, so `src/game/bars.ts` makes the page taller than the screen, asks for one swipe and then holds the page where
it is. If the bars are still there after the swipe, the game explains how to start it from the home screen, where there
is no bar.

Some pages are longer than a phone is high. `ui/common/useMore.ts` finds that out, and an arrow at the lower edge
shows that the page goes on. You can move it with a finger, the wheel, the arrow keys or the gamepad.

The display in flight has a text size of its own, `--em` in `ui/styles/base.css`. It follows the setting "Size of the
display". On phones the setting changes less, because the text there is already close to the smallest size one can
read.

During a flight there are two things the display must never hide: the ship, and whatever is about to hit it.
`ui/hud/useStepBack.ts` calculates in every picture where the ship is in the window. If a gauge, a button, a message or the
card of a new achievement is in front of it, that part turns see-through until the ship is gone. Messages have a dark
plate behind their words, and that plate also disappears when a shot, a beam, a rock or an enemy flies behind it.

## When the graphics card is reset

A driver update can take the graphics card away from the browser for a moment. So can a laptop that wakes up,
or a phone that needs the memory for another app. Everything the game had put on the card is gone then: the
shaders, the models and the painted skies.

`game/engine.ts` notices it and stops drawing. The flight pauses, a short note explains what happened, and the
game prepares everything again in the same way as on the loading screen. Since the rules never needed the
card, the fight goes on exactly where it stopped. It takes about two seconds on my laptop. If the browser does
not give the card back at all, the note offers to load the page again.

## Sound

`src/audio/synth` is a small synthesizer. It runs on the audio thread of the browser, so the music
keeps playing even if the picture has to wait. A song is a list of sections with chords, a bass line and a
melody. Each instrument has a "heat" at which it joins in: when the fight gets wild, drums and
lead come in, and when it calms down they leave again.

The sounds are calculated once while loading, in a worker. Shots and explosions get a slightly
different pitch each time, and you hear them from the side where they happen. If a browser has no audio
thread or no workers, the same code runs on the main thread.

## Saves

Progress, settings and records are kept in the `localStorage` of the browser, under names that begin
with `sunward:`. The game checks everything it reads. If a save is damaged, it repairs what it can and
goes on.

## Where to change things

| I want to ... | Go to |
|---|---|
| put my name on the title screen and in the credits | `src/content/credits.ts` |
| change how strong a ship, weapon or enemy is | `ships.ts`, `weapons.ts` and `enemies.ts` in `src/content` |
| write a new wave or a sector | `src/content/sectors/` |
| add an enemy | `src/sim/types.ts` (its name), `src/content/enemies.ts` (its values), `src/sim/enemies.ts` (what it does), `src/render/models/enemyShips.ts` (how it looks) |
| change the story or a letter | `src/content/story.ts` |
| make a mode easier or harder | `DIFFICULTIES` in `src/content/enemies.ts` |
| change what level 1 teaches | `src/content/lessons.ts` and `src/content/sectors/school.ts` |
| write a song | `src/audio/songs` |
