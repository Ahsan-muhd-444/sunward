# Sunward: requirements

The starting point was a video, [Python Space Fighting Game Using Pygame](https://youtu.be/dPxrdyKtG40)
by Nevon Projects. I went through all of it and wrote down everything that game does. That list is the
minimum. The rest of this page is what comes on top.

## 1. What the game in the video does

| # | Feature in the video | What Sunward does instead |
|---|---|---|
| B1 | Title screen, "Press ENTER to begin" | Live 3D title screen, full menu, keyboard, mouse, gamepad and touch |
| B2 | Black "GET READY!" screen | Camera flies in behind the ship while the name of the sector shows |
| B3 | Ship moves left and right and shoots up | Free movement, banking, dash roll with a moment of safety |
| B4 | Meteors in different sizes, big ones hurt more | 3D rocks in four sizes, damage grows with size, big ones break apart |
| B5 | Score at the top | Score with a multiplier chain, ranks and a top ten |
| B6 | Green health bar | Shield that recharges, plus hull |
| B7 | Three lives, then game over | Same, plus extra lives for a high score |
| B8 | Shield power-up | Shield and repair pickups |
| B9 | Bolt power-up: double shot, then triple with a rocket | Seven weapons with five levels each, homing missiles, wing drones, 21 powers |
| B10 | Sprite explosions | Ray-marched fireballs, sparks, debris, shockwaves that bend the picture |
| B11 | Gets harder as the score goes up | Three modes, ten sectors that get harder, an endless mode that never stops getting harder |
| B12 | One background picture | Ten different places, each with its own sky, light and music |

## 2. What I wanted

| # | Goal | How I know it is done |
|---|---|---|
| U1 | Much more than the game in the video | Every row in the table above is covered. Enemies, bosses, story and upgrades come on top, the video has none of them |
| U2 | Very good graphics, real 3D | Lit 3D models, planets, nebulae, HDR bloom, shadows. Checked by looking at screenshots of every sector |
| U3 | Very smooth | As many pictures per second as the screen of my laptop can show. On weaker computers the quality adapts by itself |
| U4 | Music and sound | Original soundtrack for every sector and boss, and a sound for every action |
| U5 | Careful with each detail | Every requirement is checked, one by one, in [04-testing.md](04-testing.md) |
| U6 | Well organised folder | Game rules, graphics, sound and menus live in separate folders |
| U7 | Tested | Unit tests, an autopilot that plays the full campaign, and browser tests |
| U8 | A full game | Campaign with an ending, endless mode, hangar, settings, records, saves |
| U9 | Easy to show | Runs from a link, clear README, clean code |

## 3. Full feature list

### Playing

- G1. Ten sectors, each with its own waves and a boss. The fifth and the tenth end a part of the story.
- G2. Endless mode that gets harder until you lose.
- G3. At least eight enemy types that behave differently from each other. Now there are 14.
- G4. Ten bosses with several phases.
- G5. Seven weapons, five levels each.
- G6. Homing missiles and wing drones.
- G7. Dash, Nova bomb and Overdrive (slows the enemy down).
- G8. Pickups: power, weapon, shield, repair, missile, drone, nova, salvage. Extra ship and Sunheart are rare.
- G9. Score chain, graze bonus, sector rank from S to D.
- G10. Three ships that feel different, and an upgrade tree paid for with salvage.
- G11. Three modes: Easy, Medium and Hard.

### Looking and sounding good

- V1. 3D models for all ships, enemies and bosses.
- V2. Three camera views: Cinematic (tilted), Arcade (from above) and Chase (behind the ship).
- V3. Different sky, planet, light and rocks in each sector.
- V4. Bloom, distortion, light shafts, colour grading, screen shake.
- V5. Music that reacts to how busy the fight is.

### Using it

- X1. Keyboard, mouse, gamepad and touch.
- X2. Settings for graphics, sound, shake, flashes and high-contrast bullets.
- X3. Progress is saved in the browser.
- X4. Pause at any time. The game pauses itself when the tab loses focus.
- X5. Opens with a double click, no install and no internet needed.

### Built properly

- E1. Game rules do not depend on the graphics, so they can be tested alone.
- E2. Same seed and same input always give the same result.
- E3. No downloaded art or music. Every model, texture, sound and song is made by code, so there are no licence problems.

## 4. Added along the way

I had not planned these. They came up while building, when a part of the game felt empty or something
bothered me.

- N1. An ending: a short film with credits after the last boss.
- N2. A first level that explains one thing at a time and waits until you have done it.
- N3. Set pieces between the waves: rock walls with one gap, mines on a string that burn like a fuse,
  and guns that fire between red lines.
- N4. Every boss gets an entrance and shows its name.
- N5. 36 awards and a photo mode.
- N6. A lost flight shows how far you got, so the next try has a goal.
- N7. The size of the 3D picture changes by itself, so the game stays smooth on weaker laptops.
- N8. Everything is drawn once behind the loading screen, so nothing stutters the first time you see it.
- N9. The whole game also comes as one file that opens with a double click. The website version can be put on
  the home screen of a phone like an app.
- N10. It still has music and sound in old browsers without extra threads.
- N11. It also runs inside a frame on another website, for example a portfolio.
- N12. A driver update or a laptop that wakes up can reset the graphics card in the middle of a flight. The
  flight then waits, and the picture comes back by itself.
- N13. It fits into every window: a phone with a camera in its screen, an upright tablet, half of a laptop
  screen or a very wide monitor.
- N14. On a phone the game gets the whole screen, without the bar of the browser.

## 5. Version 2: what the first players said

The first players tried version 1. They liked the graphics and that it runs so smoothly, so both had to stay. This is
the list I made from everything else, in my own words.

| # | What bothered them | What I changed |
|---|---|---|
| P1 | Some rocks hit you and others do not, and you cannot see which | No rocks, ships or wrecks in the background any more. If it is solid, it is dangerous |
| P2 | The enemies are hard to see | New colours for every enemy, a red edge around everything dangerous, and the sky steps back during a fight |
| P3 | It is too easy. You can fly into rocks again and again before you lose a ship | Every sector is harder, the first one too. A new ship is lost after four normal shots, before it was eleven |
| P4 | The boss attacks are weak | All bosses attack without long breaks, and each of them has attacks that only it can do |
| P5 | There should be more sectors, and each one much harder than the last | Five new sectors, each with a rule of its own, a boss, music and a part of the story |
| P6 | There are not enough powers, and they change too little | Three gates in every sector with a choice of three powers, 21 powers that you can see on the ship, and seven golden weapons |

## 6. Version 3: what the players said next

Version 2 was much harder, and that was the wrong answer. I played level 1 myself and got hit without a chance to do
anything about it. So this list is about being fair.

| # | What was wrong | What I changed |
|---|---|---|
| R1 | Level 1 is unfair. You cannot protect yourself | Every attack has a warning and a way out. Enemies wait for their turn, and nobody shoots from close range |
| R2 | How hard a game should be depends on who plays it | Three modes: Easy, Medium, Hard. You can change the mode at any time and lose nothing |
| R3 | Nobody explains the keys or the enemies | Level 1 teaches eight things. The game waits until you have done each of them. Every new enemy stops the fight for a moment and shows its name and how to beat it |
| R4 | Some parts are useless, like the dash | The dash gives you energy when shots pass through you. On Easy and Medium, a Nova on board can save your ship |
| R5 | After a loss everything is gone | Checkpoints after the gates and before the boss, and the game says what hit you and what helps |
| R6 | There is no reason to reach the end | A real story with letters, three decisions and two different endings, three medals in every level, a flight of the day |
| R7 | The ships look like toys | Rivets, dirt and worn paint on every hull, and a short stop of time when something big breaks |

## 7. Not included

Online multiplayer, accounts, online leaderboards and in-app purchases. All of them need a server, and
they would not make the game more fun for somebody who only has five minutes.
