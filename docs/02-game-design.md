# Sunward: game design

A fleet of machines is closing a black shell around the sun. You are the last pilot at the cold
edge of the solar system, and you have to fly inward and break it open.

The idea behind everything is a trip from cold to hot. You start in blue-green ice with the sun as a
small star, and with every sector it gets bigger until it fills the screen. Colours, light and music
follow along.

## The story

Nine days ago the sun went dim, because the Shroud started to build its shell. Your own fleet is gone.
You are only alive because your engine was broken that day and you had to stay in the hangar. Halden,
who is alone in an observatory, talks to you over the radio.

You can see your progress on the title screen: with every sector you win, more light gets through the
shell. After the last boss there is a short film, and its cuts land on the beat of its own song.

## The look

| Use | Colour |
|---|---|
| Background ink | `#040D10` to `#1D4B56` |
| Text, player ship | bone `#F2E6CE` |
| Accent | solar gradient `#FFD98A` to `#FF9A3D` to `#F2542D` |
| Player energy, shield | mint `#6FF0D6` |
| Danger, enemy shots | crimson `#FF2446` with a white core, so shots stand out in every sector |

The menus look like a star chart, with thin lines, orbits and tick marks. Text and numbers use B612,
a typeface that Airbus had made for cockpit screens, so it is easy to read during a fight.

## Sectors

| # | Name | Place | Boss |
|---|---|---|---|
| 1 | Rime Belt | Ice ring of a pale giant. The sun is a distant star | Harrow, a gunship with two turret pods |
| 2 | Tempest | Above the storm bands of a gas giant | Leviathan, a long machine made of segments that swims through the sky |
| 3 | Foundry | Scrap ring full of broken stations | Anvil, a rotating fortress. Four emitters protect its core |
| 4 | Cinder | Low over a burning planet | Ash and Ember, two pilots who cover each other |
| 5 | Corona | Edge of the sun, right in front of the shell | Eclipse, the machine that holds the shell closed |

Each sector has ten waves and then the boss. A flight takes three to five minutes.

Ten normal waves in a row would get boring, so there are three other things in between:

- Walls: a row of rocks from one side to the other with one gap. You can also shoot your way through.
- Mines on a string: hit one end and the whole string burns down like a fuse, with everything near it.
- Barrages: red lines show where the big guns will hit. You have to stay between them.

## Enemies

| Name | What it does | How to beat it |
|---|---|---|
| Mite | Flies curved paths in groups | Break the group early |
| Dart | Stops, glows, then rushes at you | Dash sideways when it glows |
| Hornet | Holds position and fires aimed bursts | Keep moving |
| Weaver | Swings side to side and fires fans | Stand between the shots |
| Sower | Crosses the screen dropping mines | Shoot the mines from far away |
| Needle | Draws a thin line, then fires a beam along it | Leave the line |
| Bulwark | Has a shield and fires heavy shots | Missiles or a Nova crack the shield. Keep firing, or it comes back |
| Brood | Carrier that launches Mites | Shoot it first |

## The player

| | |
|---|---|
| Shield | Takes damage first and recharges after a few seconds without a hit |
| Hull | Only comes back through repair pickups. No hull means one life lost |
| Dash | A quick roll. Shots pass through you while it lasts |
| Nova | Clears all enemy shots and damages everything on the screen |
| Overdrive | Fills when you destroy things and when shots nearly hit you. While it runs, the enemy is slow and you fire 75% faster |

| Weapon | Feel |
|---|---|
| Pulse | Straight, strong, reliable. Level 3 adds a rocket, like the original game |
| Scatter | Wide fan, best up close |
| Lance | Constant beam that goes through several targets |

| Ship | Feel |
|---|---|
| Kestrel | Balanced |
| Mistral | Fast, small target, light hull |
| Bastion | Slow, heavy shield, hits hard |

## Score

Kills in a row raise the multiplier up to ×8. It drops when you wait too long or when your hull gets
hit. At the end of a sector you get a rank from S to D. It counts how many enemies you destroyed, the
damage you took, your best chain, your accuracy and the near misses. If you lose a ship you cannot get an S.

## After a flight

Salvage pays for new ships and eleven upgrades, and you keep it even if you lose. You can sell all
upgrades again for the full price, so it is fine to try things out. There are also 25 awards, a top ten
and an endless mode, which opens after the first sector.

## Controls

| Action | Keyboard and mouse | Gamepad | Touch |
|---|---|---|---|
| Move | WASD, arrows or mouse | Left stick | Drag |
| Fire | Space or left click (or automatic, in the settings) | RT or RB | Automatic |
| Dash | Shift or right click | A or LB | Button |
| Nova | E or wheel button | X | Button |
| Overdrive | Q | Y | Button |
| Camera | C | View | In the settings |
| Pause | Esc or P | Menu | Button |
