# Sunward

[![Tests](https://github.com/Ahsan-muhd-444/sunward/actions/workflows/check.yml/badge.svg)](https://github.com/Ahsan-muhd-444/sunward/actions/workflows/check.yml)

**[Play it in your browser](https://ahsan-muhd-444.github.io/sunward/)**

![Three moments from the game](docs/images/flight.webp)

Sunward is a 3D space shooter that runs in the browser. Machines are building a black shell around
the sun. You start at the frozen edge of the solar system, fly inward and break the shell open.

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
| Pause | Esc | | Menu | Button |

All keys can be changed in the settings.

## What is in it

- Five sectors from ice to fire. Each has its own planet, light, music and boss, and the last one leads to an ending.
- An endless mode with a new boss every five waves.
- Eight kinds of enemies. Each one needs a different answer.
- Three ships, three weapons with five levels each, missiles, wing drones and an upgrade tree.
- 14 songs that get fuller when the fight gets wilder, and more than 50 sounds.
- 25 awards, ranks from S to D, a top ten and a photo mode.
- Four difficulty levels.

## Pictures

| | |
|---|---|
| ![Title screen](docs/images/title.webp) | ![Star chart](docs/images/chart.webp) |
| ![Leviathan, the boss of the second sector](docs/images/leviathan.webp) | ![Anvil, the boss of the third sector](docs/images/anvil.webp) |
| ![Ash and Ember, the bosses of the fourth sector](docs/images/twins.webp) | ![Eclipse, the last boss](docs/images/eclipse.webp) |
| ![Hangar](docs/images/hangar.webp) | ![Camera behind the ship](docs/images/chase.webp) |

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

Every push to `main` starts a run on GitHub. It checks the code, runs the unit tests and the five most important
browser tests, and then puts the new version online. If something fails, the old version stays. The steps are in
[check.yml](.github/workflows/check.yml).

If you open the link on a phone and add it to the home screen, it starts like an app. And when you send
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
