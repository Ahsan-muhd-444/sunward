# Sunward: game design

A fleet of machines is closing a black shell around the sun. You are the last pilot at the cold
edge of the solar system, and you have to fly inward and break it open. When that is done, you find
out where the pieces of the shell are going, and the second half of the game begins.

The first half is a trip from cold to hot. You start in blue-green ice with the sun as a small star,
and with every sector it gets bigger until it fills the screen. The second half goes the other way,
into the dark: past a dead star and a frozen sea to a black hole. Colours, light and music follow along.

## The story

Nine days ago the sun went dim, because the Shroud started to build its shell. Your own fleet is gone.
You are only alive because your engine was broken that day and you had to stay in the hangar. Halden,
who is alone in an observatory, talks to you over the radio.

You can see your progress on the title screen: with every sector you win, more light gets through the
shell. There is a short film after the fifth boss and another one after the tenth. The cuts land on
the beat of the music.

## What players told me about the first version

I put version 1 online and let people play it. They liked how it looks and how smooth it is. But three
things came back again and again, and version 2 is built around them.

1. *It is too easy.* They were right. An autopilot that reacts as slowly as a normal player never lost
   a ship in the old version, not in any sector.
2. *I cannot tell which rocks can hit me.* There were rocks in the background as decoration, and they
   looked like the dangerous ones.
3. *There are not enough powers, and the ones there are do not change much.*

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

Every sector is a clear step up from the one before. Enemies get tougher, shots hit harder and fly
faster, and more things happen at the same time. Two things have a limit, though: the speed of shots and
the time of a warning. Something that you cannot see coming is not hard, only unfair.

A few rules keep it fair:

- A new ship is lost after four normal shots. But no single hit can take a ship that still has its full shield.
- Before every beam there is a thin red line. Tests prove that even the slowest ship can still get out of the way
  without its dash. There is one exception, a light that sweeps over the whole stage. That one is what the dash is for.
- Every third rock in a storm comes straight at you, so waiting in a corner does not work.
- There is no long break in a boss fight, and whoever does not move loses.

I set the numbers with autopilots that react like people. They see everything a little late and their hands are
not exact. These are the flights they won out of 12, on the normal difficulty and with the three lives
that every player has:

| Sector | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Normal player | 10 | 7 | 1 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| Good player | 12 | 12 | 12 | 12 | 11 | 9 | 5 | 5 | 1 | 0 |
| Expert | 12 | 12 | 12 | 12 | 12 | 12 | 12 | 12 | 9 | 4 |

A real player learns the waves and gets better, which the autopilot does not. So the table shows a first try, not
the end of the road. If a sector is too much, there is a softer difficulty called Cadet, and for people who want
more there are Ace and Eclipse.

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
| Dash | A quick roll. Shots pass through you while it lasts |
| Nova | Clears all enemy shots and damages everything on the screen |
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
