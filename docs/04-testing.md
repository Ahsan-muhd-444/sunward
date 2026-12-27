# Sunward: testing

How I tested the game, what came out, and how every requirement from
[01-requirements.md](01-requirements.md) was checked.

## Results

I ran everything on 27 December 2026.

| | Result |
|---|---|
| Unit tests and autopilot | 739 of 739 passed |
| Browser tests | 39 of 39 passed |
| Types and lint | No mistakes |

![Report of the browser tests](images/tests.webp)

A test that only fails now and then is easy to miss, so I ran every browser test three times in a row. That paid
off. One of them looked at the flight display a moment too early and failed in two of its three runs. Since I
fixed it, it has passed nine times in a row.

GitHub runs tests as well, after every change: the unit tests and the five browser tests that matter most. The new
version only goes online if all of them pass, and [everybody can see the results](https://github.com/Ahsan-muhd-444/sunward/actions).
Those computers have no graphics card, so the processor has to draw everything. I tried that on my laptop first. All
eight tests of the finished game passed, but most of them needed a minute or more. That is why each of the five gets
its own computer there. The first run passed and took two minutes.

When the game was online, I let a script open it at its real address, once as a computer and once as a phone. It flew
for ten seconds in both. Steering, shots and music worked, without an error or a missing file.

In the morning I also ran the browser tests in the normal Chrome 159 and in Edge 159. There were 29 of them at
that time, and all passed in both.

## Run the tests yourself

| Command | What it does | Time |
|---|---|---|
| `npm test` | Rules, content, saves, sound and an autopilot that plays the whole campaign | about 15 seconds |
| `npm run test:e2e` | Builds the game, opens it in a browser and plays it with keyboard, mouse, gamepad and touch | about 4 minutes |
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

It flies all five sectors on three difficulties, from the first wave to the boss. Ten times per second of
flight the test looks for things that must never happen: broken numbers, a ship outside the arena, an enemy
without health that is still there. It also plays Endless for a quarter of an hour. Another test presses
random keys, like a cat on the keyboard.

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

Smoothness is not a question of yes or no, so there are tools that measure it. The first one needs
`npm run dev` in another window, the second one `npm run build` and then `npm run preview`.

| Tool | What it measures |
|---|---|
| `node tools/flight.ts corona 60` | Pictures per second and every slow picture during a flight |
| `node tools/visits.ts` | Every moment in which the picture stops when somebody opens the game for the first time |
| `npx vitest run -c tools/listen.config.ts` | Loudness of every song and sound |
| `npx vitest run -c tools/balance.config.ts` | How often the autopilot loses a ship in each sector |

I took the numbers in the next part with the installed Chrome 159, a few hours before the last changes to the
menus and the flight display. The first two tools use the small browser now. It has no window and puts the finished
picture together in another way, so its numbers cannot be compared with these.

## How smooth it is

My screen shows 144 pictures per second, so there are 7 milliseconds for each of them. If one comes late,
you already see a small stutter. An average would hide that. So I wrote down how long every single picture
stayed on the screen.

![How long every picture stayed on the screen during 44 seconds in Corona](images/smooth.svg)

This is the heaviest part of the game, the last wave of Corona and the arrival of its boss, flown by the
autopilot at 1920 × 1080. None of these 11 493 pictures was late.

I did the same flight in the other four sectors, and there 3 of 46 038 pictures were late. Two of them missed
one refresh. The third one, in the first sector, came 55 milliseconds late, so I flew that sector six more
times to find out why. The picture only stopped once more, and that was the very second in which Windows
restarted one of its own services. I think it was the computer and not the game.

| | Built-in graphics | RTX 2050 |
|---|---|---|
| Quality the game chose by itself | Medium | High |
| Work of the graphics chip for one picture | 5.1 to 5.8 ms | 2.9 to 3.4 ms |
| Work of the script for one picture | 1.0 to 1.3 ms | 1.1 to 1.2 ms |
| First visit, until the game is ready | 5.5 seconds | 7 seconds |
| Later visits | 3 seconds | 3 to 4 seconds |

The browser was closed before each of these visits. If it is already open, the game is ready about one second
earlier.

The built-in chip has little room left. When it gets tight, the game makes the 3D picture a bit smaller for
a moment (86 % was the smallest in these flights), and text and menus stay sharp.

The graph shows 130 pictures per second and not 144, because the laptop was locked with its screen off while I
measured. Chrome uses its own clock then, and an empty page gets 130 too. With the screen on it was 143 to 144
on both chips.

After the last changes I let the small browser fly through the end of Corona again, once with each chip. It shows 60
pictures per second, and all 5280 of them came in time.

## Mistakes the tests found

I would not have noticed most of these by playing a few rounds.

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
| B8, B9, G8 | Pickups | Unit tests "collecting", "weapon crates" and "drops" |
| B10, V1 to V4 | 3D models, explosions, sky, light, three cameras | Screenshots of every sector, enemy and boss. The browser test "the picture is really drawn" reads pixels from the screen |
| B11, G2, G11 | Four difficulties, Endless | Autopilot on three difficulties, unit tests "get harder one by one" and "endless mode" |
| B12, G1 | Five sectors | The autopilot plays each of them from the first wave to the boss |
| U3 | Smooth | Measured, see above |
| U4, V5 | Music and sound | Every song and sound is calculated in a test and checked for silence, clicks and too much volume. Unit test "gets fuller when the fight gets wilder" |
| U6, E1 | Organised folder, rules without graphics | `src/sim` runs in Node, where there is no screen at all |
| U8 | A full game | Browser test "the last boss opens the film, and the film ends on the result" |
| U9 | Runs from a link | The game is online at [ahsan-muhd-444.github.io/sunward](https://ahsan-muhd-444.github.io/sunward/). GitHub puts every new version there once its tests have passed |
| G3 | Eight enemies that behave differently | One unit test for what makes each of them special |
| G4, N4 | Five bosses with phases and an entrance | Unit tests for every boss: entrance, attacks, phases, end |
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
| N1 | Ending | The same browser test as U8, unit test "starts the ending softly and gets louder with the light" |
| N2 | First flight lesson | Unit test "explains one thing at a time and waits until it is done" |
| N3 | Walls, mines on a string, barrages | Unit tests "walls of rock", "mines on a string" and "barrages" |
| N5 | Awards, photo mode | Unit tests "achievements", browser test "photo mode freezes the scene and saves a picture" |
| N6 | A lost flight shows how far you got | Browser test "a lost flight shows how far it went, and the next try is one key away" |
| N7 | The picture size adapts | Unit tests "FramePacer" |
| N8 | Nothing stutters the first time | Browser test "no shader is built after the loading screen", measured with `tools/visits.ts` |
| N10 | Old browsers | Browser test "an old browser without extra threads still has all sounds and music" |
| N11 | Inside another website | Browser test "it runs inside a frame of another page that forbids almost everything" |
| N12 | Graphics card is reset | Browser tests "the flight waits when the graphics card is reset" and "if the picture stays away". I also killed the graphics process of Chrome in three boss fights and at 51 different moments of the loading screen. The game came back every time |
| N13 | Fits into every window | Browser tests "nothing is cut off, covered or on top of something else", once for the menus, once for the flight and once for the film at the end, "a gauge turns see-through while the ship is behind it" and "the hangar on a phone" |

## What was not tested

- I only had one laptop (Ryzen 5 7535HS with its built-in graphics chip and an RTX 2050).
- Since I added the layout for phones and small windows, the game only ran in the small browser. It has the same
  engine as Chrome and Edge, but in those two I tested an earlier version. The game should also run in Firefox
  and Safari, but nobody has tried it yet.
- The phones were only simulated. A real phone may be slower.
- The autopilot is not a person. It can say that a sector can be won, but not whether it is fun.
