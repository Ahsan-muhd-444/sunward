# Sunward

[![Tests](https://github.com/Ahsan-muhd-444/sunward/actions/workflows/check.yml/badge.svg)](https://github.com/Ahsan-muhd-444/sunward/actions/workflows/check.yml)

**[Play it in your browser](https://ahsan-muhd-444.github.io/sunward/)**

![Five moments from the game](docs/images/flight.webp)

Sunward is a 3D space shooter that runs in the browser. Machines are building a black shell around
the sun. You start at the frozen edge of the solar system, fly inward and break the shell open. After that
you follow its pieces into the dark, to find out who built it and what they wanted with all that light.

Every model, planet, sound and song is made by code. There is no downloaded art or music in it.

## Play

Open [ahsan-muhd-444.github.io/sunward](https://ahsan-muhd-444.github.io/sunward/) and press any key. There is
nothing to install. Chrome or Edge is best. The window can have any shape, half of the screen is fine too.

To play without internet, download [play/index.html](play/index.html) and open it with a double click. The
whole game is in this one file.

| | Keyboard | Mouse | Gamepad | Phone |
|---|---|---|---|---|
| Fly | W A S D or arrow keys | Move it | Left stick | Drag anywhere |
| Fire | Space | Left button | RT or RB | By itself |
| Dash, shots pass through you | Shift | Right button | A or LB | Button |
| Nova, clears the screen | E | Wheel button | X | Button |
| Overdrive, slows the enemy | Q | | Y | Button |
| Change the camera | C | | View | In the settings |
| Pick a power | 1, 2, 3 or fly through a gate | Fly through a gate | Fly through a gate | Tap a card or fly through a gate |
| Pause | Esc | | Menu | Button |

All keys can be changed in the settings.

## What is in it

- Ten sectors, first to the sun and then far behind it. Each has its own sky, music and boss, and something that you
  only find there: a storm that aims at you, a dead star that flashes on the beat, walls of glass that send every shot back.
- Three gates in every sector. Fly through one and you keep its power. There are 21 of them, and all of them can be seen
  on your ship.
- Seven weapons with five levels each. Next to the right power, a weapon melts into a golden form.
- 14 kinds of enemies. Each one needs a different answer.
- A story about a child who draws the sun before she forgets how big it is. After every level there is a letter from
  her, and three of them ask you to decide something.
- A flight of the day, with one rule that is different, and three medals in every level.
- An endless mode with a new boss every five waves.
- Three ships and eleven upgrades for them.
- 24 songs that get fuller when the fight gets wilder, and 71 sounds.
- 36 awards, ranks from S to D, a top ten and a photo mode.
- Easy, Medium and Hard. The first level teaches every key, one after the other, and waits until you have tried it.
- It is free. There are no ads and there is nothing to buy.

People played version 1 and said it was too easy. So I made version 2 a lot harder, and that was a mistake: in the first
level you got hit by things you could not avoid. Version 3 starts friendly, shows every danger before it hurts, and only gets
really hard towards the end. What I changed and why is in the [game design](docs/02-game-design.md).

## Pictures

| | |
|---|---|
| ![Title screen](docs/images/title.webp) | ![Star chart](docs/images/chart.webp) |
| ![The first level explains the dash](docs/images/lesson.webp) | ![A letter from Lucy, and a decision](docs/images/letter.webp) |
| ![A fight in the ice ring, the first sector](docs/images/ice.webp) | ![Three gates with a power each](docs/images/gates.webp) |
| ![Leviathan, the boss of the second sector](docs/images/leviathan.webp) | ![Anvil, the boss of the third sector](docs/images/anvil.webp) |
| ![Ash and Ember, the bosses of the fourth sector](docs/images/twins.webp) | ![Eclipse, the boss in front of the sun](docs/images/eclipse.webp) |
| ![Loom, the boss of the sixth sector](docs/images/loom.webp) | ![Pharos, the boss of the seventh sector](docs/images/pharos.webp) |
| ![Matriarch, the boss of the eighth sector](docs/images/matriarch.webp) | ![Echo, the boss of the ninth sector](docs/images/echo.webp) |
| ![Nyx, the last boss](docs/images/nyx.webp) | ![Hangar](docs/images/hangar.webp) |

## Work on the code

You need [Node.js](https://nodejs.org), version 22.12 or newer.

```
npm install
npm run dev
```

Then open http://localhost:5173.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the game and reloads it when a file changes |
| `npm test` | Runs the unit tests and the autopilot |
| `npm run test:e2e` | Plays the finished game in a real browser |
| `npm run build` | Makes the website version in `dist/` |
| `npm run build:single` | Makes the one-file version in `play/` |

The browser tests never touch your own Chrome or Edge. They use a small browser without a window, and you load
it once with `npx playwright install chromium-headless-shell`.

It is written in TypeScript. The picture is drawn with three.js, the menus with React, and Vite puts everything together.

- [What the game had to do](docs/01-requirements.md)
- [Game design](docs/02-game-design.md)
- [How the code is built](docs/03-architecture.md)
- [How it was tested, with all numbers](docs/04-testing.md)

## How it gets online

Every push to `main` starts a run on GitHub. It checks the code, runs all unit tests and the five most important
browser tests, and then puts the new version online. If something fails, the old version stays. The steps are in
[check.yml](.github/workflows/check.yml).

On an Android phone the first tap fills the whole screen. On an iPhone you swipe up once, and the bar of Safari goes
away. If you add the game to the home screen, it starts like an app and has no bar at all. And when you send
the link to somebody, most chats show a picture of the game with it.

The game also works inside another website, like a portfolio:

```html
<iframe
  src="https://ahsan-muhd-444.github.io/sunward/"
  allow="fullscreen; gamepad; autoplay"
  style="width: 100%; aspect-ratio: 16 / 9; border: 0"
></iframe>
```

## Thanks

The idea started with the [Pygame space fighter by Nevon Projects](https://youtu.be/dPxrdyKtG40).
Sunward uses [three.js](https://threejs.org) and [React](https://react.dev) (both MIT licence) and the
typefaces B612 and Big Shoulders (SIL Open Font License).
