# Sunward: testing

How I tested the game, what came out, and how every requirement from
[01-requirements.md](01-requirements.md) was checked.

## Results

I ran everything for version 3 on 29 December 2026.

| | Result |
|---|---|
| Unit tests and autopilot | 2,093 of 2,093 passed |
| Browser tests | 82 of 82 passed |
| Types and lint | No mistakes |

![Report of the browser tests](images/tests.webp)

A test that only fails now and then is easy to miss. For version 1 I ran every browser test three times in a row, and
that paid off. One of them looked at the flight display a moment too early and failed in two of its three runs.

GitHub runs tests as well, after every change: the unit tests and the five browser tests that matter most. The new
version only goes online if all of them pass, and [everybody can see the results](https://github.com/Ahsan-muhd-444/sunward/actions).
Those computers are smaller than my laptop and have no graphics card, so the processor has to draw everything. That is
why each of the five browser tests gets its own computer there, and the unit tests are split between three.

When a new version is online, I let a script open it at its real address: as a computer, as a phone, and as somebody
who comes back with an old save. It flies for a few seconds each time and looks for errors and missing files.

## Run the tests yourself

| Command | What it does | Time |
|---|---|---|
| `npm test` | Rules, content, saves, sound and an autopilot that plays the whole campaign | about 1.5 minutes |
| `npm run test:e2e` | Builds the game, opens it in a browser and plays it with keyboard, mouse, gamepad and touch | about 8 minutes |
| `npm run typecheck` | Looks for type mistakes | a few seconds |
| `npm run lint` | Looks for risky code | a few seconds |

The browser tests need a browser of their own, which you load once:

```
npx playwright install chromium-headless-shell
```

It is a small Chrome without a window. All tests share one of them, and each gets a new empty page in it. My
first version started the installed Chrome again and again, every time with a new profile. Windows counts each of
those starts as a failed sign-in, and ten of them within ten minutes lock the account. Now `tools/browser.ts` is
the only file that may start a browser, and a unit test makes sure that it stays like that.

## What the tests do

### The rules, without a screen

The rules do not need a browser, so a test can put one ship and one shot into an empty world and look at
what happens. A Dart, for example, has to lock its course before it rushes, or stepping aside would not
help. A new ship has to be safe for a moment. The shield comes back after a while and the hull does not.

### An autopilot that plays everything

It flies all ten sectors in all three modes, from the first wave to the boss. Ten times per second of
flight the test looks for things that must never happen: broken numbers, a ship outside the arena, an enemy
without health that is still there. It also plays Endless for a quarter of an hour. Another test presses
random keys, like a cat on the keyboard.

### Is it fair, and is it hard enough?

Version 1 was too easy, version 2 was unfair, and no test told me either time. Now there are five pilots. The beginner sees
everything late and never uses the dash, a Nova or the Overdrive. The average one sees things 0.3 seconds late, and its
hands are not exact. The good one and the expert are quicker, and only the last one is perfect.

The tests let the average pilot fly every sector six times on Medium and count the ships it loses. In the first sector it
may lose one at most, and it goes up from sector to sector until it is between 3.2 and 7 in the last one. So a change
that makes a sector easier or harder by accident gets noticed. The expert must get through with only a few lost ships.
On Easy the beginner has to win every sector, every time.

To see how unfair version 2 was, I sent the beginner through its first level. It lost all 16 flights. With 15% of all
hits, there had been less than 0.6 seconds between the warning and the hit, and that is too short for a person. In version 3 it
wins 11 of 12 flights there, and on Easy I counted one such hit out of 50.

Other tests look at single rules: how many enemies may attack at once, how long a shot has to be in the air, and that the slowest
ship always finds a way out of the beams of every boss, without using the dash. No single hit may destroy a ship that
still has its full shield.

### Can you see what is dangerous?

A tool freezes a flight and puts all enemies and all rocks into the picture. Then it compares each of them with what is
right behind it. Everything has to be at least three times as bright as its background, and more than half of its shape has to stand out.
The browser tests do this in all ten sectors, once on a computer and once on a phone.

### A real browser

Playwright opens the finished game and uses it like a player: loading screen, every menu, a flight, the
result, the ending. It checks that settings and salvage are still there after a restart, that a damaged save
does not stop the game, that the buttons on a phone are large enough for a thumb, and that the single file
works from the disk without internet. One test even takes the graphics card away in the middle of a flight. If
anything appears in the error console, the test fails.

Another part goes through every screen in 15 different windows, from a quarter of a laptop screen to a very wide
monitor, and on seven phones and tablets. In each of them it reads all texts and buttons and looks for anything
that is cut off, covered or on top of something else. A button that has no name for a screen reader counts as a
mistake too. So does a word that stands on the ship, in the hangar and in flight, unless it has turned
see-through. If a list goes on below the edge, an arrow has to say so.

For the flight the test first fills the display as far as it goes: every weapon part, five Novas, a score with
seven digits, keys with long names, and a message in every place where one can appear. If the variable `SHOTS`
holds the name of a folder, the tests also save a picture of every screen in every window.

### Measuring

Some things are not a question of yes or no, so there are tools that measure them. `visits.ts` needs `npm run build` and
then `npm run preview`, the other ones with `node` need `npm run dev` in another window.

| Tool | What it measures |
|---|---|
| `node tools/flight.ts corona 60` | Pictures per second and every slow picture during a flight |
| `node tools/perf.ts high 1920 1080` | Work of the graphics card in the busiest moments |
| `node tools/shaders.ts` | Whether a shader is still built after the loading screen, in all ten sectors |
| `node tools/sight.ts` | How well every enemy and every rock stands out |
| `node tools/visits.ts` | Every moment in which the picture stops when somebody opens the game for the first time |
| `npx vitest run -c tools/balance.config.ts tools/ladder.ts` | How many ships each pilot loses in each sector, and in which wave |
| `npx vitest run -c tools/balance.config.ts tools/tries.ts` | How many tries a pilot needs for each sector, with checkpoints |
| `npx vitest run -c tools/balance.config.ts tools/fair.ts` | How much time there was between a warning and a hit |
| `npx vitest run -c tools/balance.config.ts tools/bosses.ts` | Which attack of a boss does the damage |
| `npx vitest run -c tools/balance.config.ts tools/endless.ts` | How far one gets in Endless |
| `npx vitest run -c tools/listen.config.ts` | Loudness of every song and sound |

## How smooth it is

The small browser shows 60 pictures per second, so there are 17 milliseconds for each of them. If one comes late,
you already see a small stutter. An average would hide that. So I wrote down how long every single picture
stayed on the screen.

![How long every picture stayed on the screen during 39 seconds in the last sector](images/smooth.svg)

This is the last wave of the last sector and the arrival of its boss, flown by the autopilot at 1920 × 1080. I did the
same in all ten sectors with the RTX 2050, and in six of them with the graphics chip that is built into the processor.
Together that makes 32,635 pictures, and none of them was late. These numbers are from version 2. The new hulls cost a bit
more to draw, so I flew the last wave and the boss of level 3 and the first level again with the built-in chip. Both ran at 60
pictures per second, and the longest gap was one missed picture in level 3.

| | Built-in graphics | RTX 2050 |
|---|---|---|
| Quality the game chose by itself | Medium | High |
| Work of the graphics chip for one picture | 6.2 to 8.9 ms | 5.3 to 5.8 ms |
| Work of the script for one picture | 1.3 to 1.8 ms | 1.2 to 1.6 ms |
| First visit, until the game is ready | 10 seconds | 8 to 9 seconds |
| Later visits | 6 seconds | 4 seconds |

The loading screen takes about a second longer than in version 1, because there is twice as much to prepare.
Version 3 adds less than a second to that. I opened both versions by turns on the same computer: 5.7 seconds on average
against 4.9 for version 2, after the first visit.

My own screen shows 144 pictures per second, which leaves only 7 milliseconds for each. The RTX 2050 still fits into
that, but the built-in chip does not at full size. On such a screen the game first makes the 3D picture a bit smaller,
while text and menus stay sharp. If that is not enough, it shows every picture twice, which gives an even 72 per second.
Version 1 ran at 143 to 144 on both chips. I have not measured version 2 in the installed Chrome yet.

## Mistakes the tests found

I would not have noticed most of these by playing a few rounds.

These came up while I worked on version 3:

- After a loss, a flight that went on from a checkpoint showed "Wave 0" for a moment.
- The card of a new achievement could cover the three gates, so you had to choose without seeing the choice. Now it
  waits.
- If you were still holding the fire key when you lost, it pressed "Try again" before you could read anything.
- With the medals and the letters, the star chart did not fit into small windows any more. Half of the chart was covered on a
  phone. It took four rounds with the layout test until all 15 windows and seven phones were fine.
- The name card of a new enemy could land on your own ship. The layout test only saw it in one run out of three, because it
  depends on where the ship is. Now the card looks for a place that covers neither the enemy nor the ship, the radio, the gauges or the touch buttons.
- The third level had become too easy for the average pilot. It got four more groups of enemies.

These are from version 2:

- The Mirror and the Second heart remove all shots around the ship. They did it while the game was still going through the
  list of these shots, so the list changed in the middle of the work. Now both wait until the game is done with it.
- The rank counted every lost ship the same. In the last sectors even an expert loses two or three, so a great flight ended
  with a bad rank. Now later sectors forgive more.
- Red shots disappeared behind the dark plates of the radio messages. No test had looked for that, I saw it in a picture of
  a boss fight. Now the plate goes away when something dangerous is behind it. The layout tests did not
  know that and complained 19 times, so they had to learn the difference between "makes room for a shot" and "lies on
  the ship".
- The beams of Anvil, the third boss, turned in a random direction. If the ship was near the edge of the stage, they could
  push it into the corner, and there was no way out. Now they turn towards the side with more room, and the test with the
  slowest ship checks the beams of every boss.
- In the hangar the moons of the plane flew past behind its name, and for a second you could not read it. I only saw this
  when I took the pictures for the README. The pale moon was almost as bright as the letters. Now the corner behind the
  words is dark, the moons are smaller there, and the camera steps back when the plane gets longer parts. The hint at the
  gates had the same problem and got a dark plate. A new browser test lets a moon fly past behind the words and measures
  the contrast.

And these are from version 1:

- The second boss, Leviathan, could swim in circles. With one unlucky seed it never reached the next point of
  its path, kept turning and stopped shooting. Now it gives up on a point after a while.
- A press on the gamepad could get lost on the loading screen, because the game looked for it only every 60
  milliseconds. Now it looks once per picture.
- If you held the stick in a menu for more than 0.2 seconds, it jumped two entries. The first step now waits
  longer, like on a console.
- A game that was started with a gamepad stayed silent. For Chrome a gamepad button is not a click, and
  sound is only allowed after a click or a key. Now the sound starts with the first real key.
- The echo did not work on some sound cards. It needs the sample rate of the card and got a fixed one.
- Every menu stopped the picture for up to 0.17 seconds when it was opened for the first time. My first
  measurement missed that, because it only looked at one part of the browser. Now all screens are shown once,
  hidden behind the loading screen.
- Inside a frame of another page the browser can forbid gamepads, and then the game stopped at the first
  picture. Now it goes on without one.
- When the graphics card was reset, the picture stayed black for good. Now the flight waits for a moment and
  goes on with every shot in its old place.
- On a tablet the workshop covered the button for the third ship, and in a small window the names on the star
  chart ran into each other. Until then I had only looked at a wide screen and at a phone.
- On a phone the first tap on an upgrade bought it before you could read what it does. Now the first tap shows it
  and the second one buys it.
- On my iPhone the bars of Safari covered a quarter of the game. The simulated phones have no bars, so no test could
  see it. Now there are five tests for it, two for Android and three for an iPhone.
- On an upright tablet the ship in the hangar stood on its own name. This one the tests missed, because they
  counted on more free space than there was. I saw it when I looked through the pictures of all windows. Now they
  use the space that is really free.
- The same pictures showed a radio message lying on the wing of the ship. I let the autopilot fly a campaign and
  counted. In a small upright window with large text, the ship was at that spot for 72 % of the time. Now the
  message ends before the usual place of the ship, and if you fly behind it, or behind a gauge, that part turns
  see-through. The test I wrote for this found the same mistake once more, with the four keys of the first lesson.
- For a long time the tests looked at the flight display with a fresh ship, so half of it was empty. Late in a
  flight five Novas stood on the line of the gauge, and on a phone the card for a new achievement lay on two of the
  thumb buttons. Now the display is full before the test looks. To be sure, I let the new test check the old
  version as well, and it complained 208 times.
- Some text on phones was only 7 or 8 pixels high. Nothing was covered, so no test said a word. I noticed it in the
  pictures, measured every text on every screen and made the small ones bigger.

## Every requirement, one by one

| # | Requirement | How it was checked |
|---|---|---|
| B1 | Title screen | Browser test "any key opens the title, and music starts" |
| B2 | Camera flies in before the start | Unit test "the ship flies in on its own and cannot shoot yet", screenshots |
| B3 | Free movement, dash | Unit tests "steering" and "dash" |
| B4 | Rocks in four sizes | Unit tests "bigger rocks hurt more" and "breaks into smaller ones" |
| B5 | Score, chain, ranks, top ten | Unit tests "kill chain", "rank" and "the list of scores is sorted, limited" |
| B6 | Shield and hull | Unit tests "shield and hull" |
| B7 | Lives, extra lives | Unit tests "losing a ship" and "give an extra ship at fixed scores, once each" |
| B8, B9, G8 | Pickups, powers | Unit tests "collecting", "weapon crates" and "drops", and one for each of the 21 powers |
| B10, V1 to V4 | 3D models, explosions, sky, light, three cameras | Screenshots of every sector, enemy and boss. The browser test "the picture is really drawn" reads pixels from the screen |
| B11, G2, G11 | Three modes, Endless | Autopilot in all modes, unit tests "goes up with every level" and "endless mode" |
| B12, G1 | Ten sectors | The autopilot plays each of them from the first wave to the boss |
| U3 | Smooth | Measured, see above |
| U4, V5 | Music and sound | Every song and sound is calculated in a test and checked for silence, clicks and too much volume. Unit test "gets fuller when the fight gets wilder" |
| U6, E1 | Organised folder, rules without graphics | `src/sim` runs in Node, where there is no screen at all |
| U8 | A full game | Browser tests "the boss at the sun opens the film, and after the film the way goes on" and "the last boss of all brings the stars back" |
| U9 | Runs from a link | The game is online at [ahsan-muhd-444.github.io/sunward](https://ahsan-muhd-444.github.io/sunward/). GitHub puts every new version there once its tests have passed |
| G3 | 14 enemies that behave differently | One unit test for what makes each of them special |
| G4, N4 | Ten bosses with phases and an entrance | Unit tests for every boss: entrance, attacks, phases, end, and how many ships it costs |
| G5, G6 | Weapons, missiles, drones | Unit tests "main weapons", "Lance", "missiles" and "wing drones" |
| G7 | Dash, Nova, Overdrive | Unit tests with the same names |
| G9 | Chain, close calls, rank | Unit tests "a near miss counts once" and "rank" |
| G10 | Three ships, upgrades | Unit tests "each one is best at something" and "every upgrade changes the ship at every level" |
| X1 | Keyboard, mouse, gamepad, touch | One browser test for each |
| X2 | Settings | Browser test "settings work at once and are remembered" |
| X3 | Saves | Browser test "find it all again after a restart", unit test "survives a damaged save" |
| X4 | Pause | Browser test "the game waits when the window is no longer in front" |
| X5, N9 | One file, works with a double click | Browser test "the single file works with a double click, with music from the audio thread" |
| E2 | Same seed, same flight | Unit test "is identical down to the last digit with the same seed" |
| E3 | Nothing downloaded | The only pictures in the code folder are photos of the game's own models, made by `tools/portraits.ts` |
| N1 | Two films | The same browser tests as U8, unit test "starts the ending softly and gets louder with the light" |
| N2, R3 | The first level teaches | Browser test "the first flight teaches", unit tests in `tests/sim/teach.test.ts` |
| N3 | Walls, mines on a string, barrages | Unit tests "walls of rock", "mines on a string" and "barrages" |
| N5 | Awards, photo mode | Unit tests "achievements", browser test "photo mode freezes the scene and saves a picture" |
| N6 | A lost flight shows how far you got | Browser test "a lost flight says what it was, and the next try is one key away" |
| N7 | The picture size adapts | Unit tests "FramePacer" |
| N8 | Nothing stutters the first time | Browser test "no shader is built after the loading screen", measured with `tools/visits.ts` |
| N10 | Old browsers | Browser test "an old browser without extra threads still has all sounds and music" |
| N11 | Inside another website | Browser test "it runs inside a frame of another page that forbids almost everything" |
| N12 | Graphics card is reset | Browser tests "the flight waits when the graphics card is reset" and "if the picture stays away". I also killed the graphics process of Chrome in three boss fights and at 51 different moments of the loading screen. The game came back every time |
| N13 | Fits into every window | Browser tests "nothing is cut off, covered or on top of something else", for the menus, the flight and the films, "a gauge turns see-through while the ship is behind it" and "the hangar on a phone" |
| N14 | The whole screen on a phone | Browser tests in `e2e/bars.spec.ts`, unit tests "full screen" and "the bars of Safari on an iPhone" |
| P1, P2 | Everything dangerous is easy to see | Browser test "everything that hurts jumps out" in all ten sectors, "a message turns see-through while something dangerous is behind it", pictures of the old and the new version side by side |
| P3 | Hard, and harder with every sector | Unit tests "costs an average player", "what a boss costs an average player" and "how much a ship forgives" |
| P4 | Boss attacks | Unit tests for the attacks of every boss, "there is always a way out" |
| P5 | Five new sectors | The same tests as for the old ones, and one for the special rule of each |
| P6 | Powers and gates | Unit tests "powers", "gates" and "the power road", browser test "swap a power" in the hangar |

| R1 | Fair attacks | Unit tests in `tests/sim/fair.test.ts` |
| R2 | Three modes | Autopilot in each of them, beginner on Easy |
| R4 | Dash, Nova and Overdrive are useful | Unit tests in `tests/sim/useful.test.ts` |
| R5 | Checkpoints, reason of a loss | Unit tests in `tests/sim/checkpoint.test.ts`, browser test "who loses behind a checkpoint" |
| R6 | Story, medals, flight of the day | Unit tests "letters", "medals" and "daily", browser tests for both endings and the flight of the day |
| R7 | More real ships | Pictures of every ship before and after, and the speed measured again |

## What was not tested

- I only had one laptop (Ryzen 5 7535HS with its built-in graphics chip and an RTX 2050).
- Versions 2 and 3 only ran in the small browser. It has the same engine as Chrome and Edge, but in those two I tested an
  earlier version. The game should also run in Firefox, but nobody has tried it yet.
- I opened the game on one real phone, an iPhone. All other phones were only simulated, and a real one may be slower.
  The swipe that hides the bars of Safari was also only tested on a simulated iPhone.
- The autopilot is not a person. It can count how many ships a sector costs, but it cannot say whether that is fun.
  Nobody has played version 3 yet, so the next round of feedback will show if I got the difficulty right.
- The ten new songs were measured like all the others, but I have not listened to all of them yet.
