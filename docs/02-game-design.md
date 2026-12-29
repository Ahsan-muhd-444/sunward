# Sunward: game design

A fleet of machines is closing a black shell around the sun. You are the last pilot at the cold
edge of the solar system, and you have to fly inward and break it open. When that is done, you find
out where the pieces of the shell are going, and the second half of the game begins.

The first half is a trip from cold to hot. You start in blue-green ice with the sun as a small star,
and with every sector it gets bigger until it fills the screen. The second half goes the other way,
into the dark: past a dead star and a frozen sea to a black hole. Colours, light and music follow along.

## The story

Nine days ago the sun went dim, because machines started to build a black shell around it. You fly alone. Three
people talk to you. Wren is the voice in your cockpit. Halden sits in an observatory and tries to understand the machines.
Lucy is your little sister. She draws the sun before she forgets how big it is, and sends you the pictures.

After every level you find something that the boss left behind, and there is a letter from Lucy. The things do not fit
to an enemy. The first boss carried a lamp, still lit and packed in wool. Why would a machine that steals light do that? Each
letter ends with a question like this, and the next level knows a bit more. What is behind it all, I do not want to give
away here.

The letters also show what the flight costs you. The first one took four hours to arrive. Close to the black hole time
runs differently, and one from there took nine months.

Three letters ask for a decision, and the game remembers it:

- What happens to the two pilots you have beaten? Helping them costs you a spare ship in the next level.
- What do you do with a nest that is asleep? One answer pays 400 salvage. The other one pays nothing, at least not now.
- The last one decides which of two endings you see.

On the star chart you can read every letter again. The title screen shows how much of the shell is gone, and there is a
short film after the fifth boss and after the tenth one. The cuts land on the beat of the music.

## What players told me

Version 1 was too easy, some rocks in the background looked like the dangerous ones, and the powers did not change much.
Version 2 fixed that and made everything a lot harder. Then I played level 1 myself, and it was not hard, it was unfair.
I got hit by things that I could not avoid, and nobody had told me what the keys do.

So before version 3 I read about how the best shooters do it, and compared them with mine. What I took from them:

- Very hard games can still feel fair. Players accept a loss if they saw the danger, had time to move and do not lose
  much. In Super Meat Boy you are back right away.
- *World 1-1* in Super Mario Bros. and the training level of Star Fox 64 teach by letting you do things instead of reading about them.
- In Halo the enemies act differently in each mode. Hades has a mode that helps you a little more after every loss.
- A button that is only useful sometimes gets forgotten. The dash and the Nova need a reason in every fight.

Some things were already good in Sunward and stayed: you can see what is dangerous, there is a lot in it, and it is free.

## What you see

One rule decides about every picture: during a fight, everything solid on the screen is dangerous.

There are no rocks, ships or wrecks in the background any more. When a flight begins, the sky gets darker
and loses most of its contrast. You get it back in full when the boss is gone, and in photo mode. Enemies
and dangerous rocks are bright and have a red edge around them. The gaps between the plates of an enemy
are almost black, so its shape is clear even when it is small. Strong enemies are orange instead of red.

| Use | Colour |
|---|---|
| Background ink | `#040D10` to `#1D4B56` |
| Text, player ship | bone `#F2E6CE` |
| Accent, things to collect | solar gradient `#FFD98A` to `#FF9A3D` to `#F2542D` |
| Your own shots and your shield | mint `#6FF0D6` |
| Danger | crimson `#FF2446` with a white core, so shots stand out in every sector |

A test measures this. In all ten sectors, on a computer and on a phone, every kind of enemy and rock has
to be at least three times as bright as what is behind it. Messages on the screen follow the same rule: if
a shot flies behind the text of a radio message, the dark plate behind the words disappears.

The menus look like a star chart, with thin lines, orbits and tick marks. Text and numbers use B612,
a typeface that Airbus had made for cockpit screens, so it is easy to read during a fight.

## Sectors

| # | Name | Place | What is special there | Boss |
|---|---|---|---|---|
| 1 | Rime Belt | Ice ring of a pale giant | Walls of ice with one gap, comets | Harrow, a gunship with two turret pods |
| 2 | Tempest | Above the storm bands of a gas giant | Lightning that follows you, mines on a string | Leviathan, a long machine made of segments that swims through the sky |
| 3 | Foundry | Scrap ring full of broken stations | A press: two beams that close in and move | Anvil, a rotating fortress. Four emitters protect its core |
| 4 | Cinder | Low over a burning planet | Burning rock from below, fast walls | Ash and Ember, two pilots who cover each other |
| 5 | Corona | Edge of the sun, right in front of the shell | Big guns on the shell. Red lines show where they hit | Eclipse, the machine that holds the shell closed |
| 6 | The Wake | Behind the sun | Threads of light that sway. Pick a lane and go where it goes | Loom, which weaves a new night |
| 7 | Beacon | A star that was put out | A pulsar that flashes on the beat of the music | Pharos, a lighthouse that burns what it finds |
| 8 | The Nest | A green cloud that is alive | Pods that hatch if you do not shoot them in time | Matriarch, the mother of all Mites |
| 9 | Glass Sea | A world whose sun went out in one night | Glass on both sides. Every shot comes back once, yours too | Echo, a copy of your own ship |
| 10 | Event Horizon | A black hole | It pulls, first to one side and then to the other | Nyx, the Shroud itself |

Each sector has ten waves and then the boss. A flight takes four to seven minutes.

## How hard it is

There are three modes, and you can change them on the star chart before every flight. Nothing gets lost when you do.

| | Easy | Medium | Hard |
|---|---|---|---|
| Enemies that may attack at the same time in level 1 | 2 | 3 | 6 |
| Time of a warning | 40% longer | normal | 20% shorter |
| Seconds a shot is in the air at least | 1.3 | 1 | 0.7 |
| Seconds you are safe after a hit | 2.2 | 1.6 | 1 |
| Checkpoints | after every gate and before the boss | after the second gate and before the boss | before the boss |
| A Nova on board saves your ship | always | once per flight | no |
| Extra ship for every lost try | yes, up to 3 | yes, up to 3 | no |

Every level is a step up from the one before. Level 1 is friendly in all modes. The last levels on Medium and Hard are made
so that you lose a few times first. But you lose to something that you have seen, and next time you know it.

These rules hold in every mode:

- Before every beam there is a thin red line. Tests prove that even the slowest ship can still get out of the way
  without its dash. There is one exception, a light that sweeps over the whole stage. That one is what the dash is for.
- Nobody shoots from close range.
- No single hit can take a ship that still has its full shield.
- After a loss the game says what hit you most and what helps against it. After two losses in a row it offers an easier mode.
  It never changes the mode by itself.

I set the numbers with autopilots that react like people. They see everything a little late and their hands are
not exact. This is how many of five flights they won at the first try, without a checkpoint:

| Level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Beginner on Easy | 5 | 5 | 5 | 5 | 5 | 5 | 5 | 5 | 5 | 5 |
| Beginner on Medium | 5 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Normal player on Medium | 5 | 5 | 5 | 5 | 5 | 5 | 3 | 5 | 4 | 2 |
| Good player on Hard | 5 | 5 | 5 | 5 | 5 | 5 | 2 | 4 | 0 | 0 |

A real player learns the waves and gets better, which the autopilot does not. So the table shows a first try, not
the end of the road. With the checkpoints and the extra ships, the beginner on Medium also gets further than this.

## The first level

It is a normal level, but it teaches the game on the way: flying, shooting, collecting, dashing, the shield, the Nova, the
Overdrive and the gates. One thing at a time. The fight stands still, a ring shows where to look, and it goes on when you
have done it. If you know all this, you can skip it in the pause menu, and you can fly it again from the star chart.

Later there is something new in every level. When you meet a new enemy or a new danger for the first time, the game
stops for a moment and puts its name next to it, with one line about how to beat it.

## Enemies

| Name | What it does | How to beat it |
|---|---|---|
| Mite | Flies curved paths in groups | Break the group early |
| Dart | Stops, glows, then rushes at you | Step aside when it glows |
| Hornet | Holds position and fires aimed bursts | Keep moving |
| Weaver | Swings side to side and fires fans | Stand between the shots |
| Sower | Crosses the screen and drops mines | Shoot the mines from far away |
| Needle | Draws a thin line, then fires a beam along it | Leave the line |
| Bulwark | Has a shield and fires heavy shots | Missiles or a Nova crack the shield |
| Brood | Carrier that launches Mites | Shoot it first |
| Hound | Fires shots that follow you | Turn hard, then they lose you |
| Lash | Two ships with a beam between them | One of the two is enough to cut it |
| Prism | Turns three beams at once | Fly ahead of the beams |
| Hydra | Breaks into three Darts | Be somewhere else when it does |
| Pod | Hatches four Mites | Shoot it before it opens |
| Mine | Goes off when you come close | Keep away, or shoot it when others are near it |

Rocks come in four sizes, and some of them carry gold.

## Powers

Before I built this part again, I looked at how other games do it. Gradius lets you save up for the power you want.
In R-Type a second machine docks onto your ship, so everybody can see how strong you are. Vampire Survivors and Hades
let you choose between a few things, and some of them melt together into something new. In many old shooters
you lose everything with your ship, and then the rest of the level is almost impossible.

So this is how it works in Sunward. Three times in every sector the fight stops for a moment and three gates open in
front of you. You fly through one of them, and its power is yours. If you win the sector, it stays on your ship for
all sectors after it. In the hangar you can see the whole road and swap every choice.

There are 21 powers with three ranks each. A ship has room for ten, and you can see each of them on the ship.

| Family | Powers |
|---|---|
| Guns | Wing guns, Rapid fire, Heavy shots, Ricochet, Fire shots, Focus, Splinters |
| Friends | Wingmen, Moons, Rockets, Storm coil |
| Guard | Big shield, Repair bots, Mirror, Fire dash, Second heart, Reflex |
| Sun | Black hole, Sunray and Time stop replace the Nova. Overcharge makes Overdrive stronger |

Nine of them are there from the start. You get the other twelve by winning sectors.

| Weapon | Feel | Melts with | Golden form |
|---|---|---|---|
| Pulse | Straight and reliable | Rockets | Sunstorm, seven streams with rockets in between |
| Scatter | Wide fan, best up close | Fire shots | Dragonfire, a fan of flames |
| Lance | Steady beam that goes through targets | Focus | Daybreak, a beam as wide as the ship |
| Arc | Lightning that finds its own targets | Storm coil | Thunderhead, reaches everybody on the screen |
| Disc | Blades that fly out and come back | Moons | Saturn, seven big blades |
| Swarm | Bursts of tiny missiles | Splinters | Locusts, every missile breaks into three |
| Rail | One heavy shot through everything | Heavy shots | Comet, its whole path burns |

You start with the first three weapons and find the other four on the way. Each has five levels. At level five a
weapon can melt together with the right power, and then a gate offers you its golden form.

## The player

| | |
|---|---|
| Shield | Takes damage first and recharges after a few seconds without a hit |
| Hull | Only comes back through repair pickups. No hull means one life lost |
| Dash | A quick roll. Shots pass through you while it lasts, break, and fill the Overdrive |
| Nova | Clears all enemy shots and damages everything on the screen. On Easy and Medium it can also save a ship that would be lost |
| Overdrive | Fills when you destroy things and when shots nearly hit you. While it runs, the enemy is slow and you fire 75% faster |
| Sunheart | A rare pickup. For seven seconds you are made of gold and can ram everything |

| Ship | Feel |
|---|---|
| Kestrel | Balanced |
| Mistral | Fast, small target, light hull |
| Bastion | Slow, heavy shield, hits hard |

## Score

Kills in a row raise the multiplier up to ×8. It drops when you wait too long or when your hull gets
hit. At the end of a sector you get a rank from S to D. It counts how many enemies you destroyed, the
damage you took, your best chain, your accuracy and the near misses. Later sectors forgive a bit more damage. If you
lose a ship you cannot get an S.

## One more flight

Every level has three medals in each mode: one for the win, one for losing no ship, and one for a goal of its own, like
beating Anvil in less than 75 seconds. They open nothing, so nobody has to collect them. The title screen always shows the
next small goal, for example "Harrow had 40% left".

The flight of the day is the same for everybody. It takes you to a level that you have already won, with one rule that is
different: bigger groups, twice as many rocks, or slow shots and more of them. If you miss a day, nothing happens. I left
out everything that would punish you for not playing.

## After a flight

Salvage pays for new ships and eleven upgrades, and you keep it even if you lose. You can sell all
upgrades again for the full price, so it is fine to try things out. There are also 36 awards, a top ten
and an endless mode, which opens after the first sector.

## Controls

| Action | Keyboard and mouse | Gamepad | Touch |
|---|---|---|---|
| Move | WASD, arrows or mouse | Left stick | Drag |
| Fire | Space or left click (or automatic, in the settings) | RT or RB | Automatic |
| Dash | Shift or right click | A or LB | Button |
| Nova | E or wheel button | X | Button |
| Overdrive | Q | Y | Button |
| Pick a gate | Fly through it, or 1, 2, 3 | Fly through it | Fly through it, or tap its card |
| Camera | C | View | In the settings |
| Pause | Esc or P | Menu | Button |
