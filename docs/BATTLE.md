# Clan battles: the Waking

An original free-for-all autobattler. Several clans meet in one small valley around a sleeping dragon.
You choose the team, the places and the orders. The dragons fight on their own, and the land does the rest.
Names, player count and numbers are working choices, not yet confirmed by elijah.

## A match

- Six clans (practice also offers four and eight). One place each around the valley. Each clan brings a deck of
  8 dragons and 4 valley cards. Other clans are computer-made for now and the game says so.
- Six rounds, then a final between the two warmest fires. About 8.5 minutes.
- A round: play a card, place 2, 3 or 4 dragons by your camp in 25 seconds and give each an order, then watch up
  to 45 seconds of fighting. Once in a fight you can blow the horn to rally your team at one spot.
- A camp fire starts at 100. The cold takes more every round and so does each of your dragons that yields. Beating
  dragons and holding the Sleeper's ground warm it. The frost closes in from the valley's edge.
- The Sleeper is never attacked. It breathes for whoever holds its ground: it heals them, pushes the others away,
  thaws the spring and turns the wind.

## The land

Fire needs dry wheat and runs with the wind. It keeps the cold off, lifts flyers and never burns ice. Frost makes roads of
water, and fire melts them again. Lightning jumps between soaked dragons, friend or foe. Furrows stop fire, lead water and
give cover. Every lasting change remembers who made it, so the game can say afterwards what caused what.

## Orders

- **Guard**: Takes the Sleeper’s ground and holds it.
- **Hunt**: Goes straight for the nearest enemy.
- **Flank**: Circles round and ambushes the softest enemy. Takes 8% more damage.
- **Watch**: Stays with the team. Flyers circle, walkers take high ground.

## Types and team bonuses

| type | two dragons | four dragons |
|---|---|---|
| Ember | Your fires burn 80% hotter. | Your dragons also heal in or above fire. |
| Frost | Your chills last a third longer. | Chilled enemies also take 6% more damage. |
| Storm | Your lightning jumps once more. | It also jumps, weaker, between dry dragons. |
| Stone | Your dragons start with an 8% shield. | The shield is 20% and your furrows stay open. |
| Tide | Your dragons heal in water. | Soaked enemies also hit 12% softer. |
| Meadow | Your dragons heal in tall wheat. | They also take 25% less damage there. |

A team with a guard, a striker and a caller has 6% more health and damage.

## Dragons

| type | dragon | role | power |
|---|---|---|---|
| Ember | Kilnhide | guard | Open the Kiln: Vents fire around itself. |
| Ember | Slagtail | striker | Spark Run: Dashes at its target and leaves a line of fire. |
| Ember | Charrow (flies) | striker | Falling Cinders: Drops burning cinders on its target. |
| Ember | Bellowmaw | caller | Great Breath: Blows fire forward and makes nearby fires leap ahead. |
| Frost | Rimeback | guard | Bring the Frost: Freezes the ground around it and chills enemies. |
| Frost | Hoarfang | striker | Cold Pounce: Leaps at its target. Chilled targets take double. |
| Frost | Shardwing (flies) | striker | Icefall: Throws a fan of ice that chills everyone it hits. |
| Frost | Palejaw (flies) | caller | Winter Road: Freezes a road toward the fight. Allies on ice are faster. |
| Storm | Thrumback | guard | Struck Drum: Lets out the force of the blows it took as lightning. |
| Storm | Coppervane | striker | Forked Bolt: Lightning that jumps between soaked dragons. |
| Storm | Forkwing (flies) | striker | Thunder Dive: Dives onto its target and stuns it. |
| Storm | Galecrest (flies) | caller | Hard Gust: Throws enemies back, drives fire on and bends the wind. |
| Stone | Cairnback | guard | Break Ground: Ploughs a furrow. Its bank stops fire and gives cover from shots. |
| Stone | Quernjaw | guard | Grindstone: Makes nearby enemies attack it and shields itself. |
| Stone | Screehorn | striker | Rockslide: Charges through. Breaks ice and knocks enemies aside. |
| Stone | Lodeward | caller | Plate the Wing: Gives nearby allies a stone shield. |
| Tide | Fenwallow | guard | Meltwater: Spills meltwater that runs along furrows and soaks everyone near. |
| Tide | Millrace | striker | Head of Water: Rides a wave at its target and leaves water behind. |
| Tide | Reedlance | striker | Long Jet: A jet of water that soaks and pushes its target. |
| Tide | Mistmere (flies) | caller | Soft Rain: Rain that heals allies, soaks the ground and puts out fire. |
| Meadow | Sheafback | guard | Deep Roots: Grows tall wheat around itself and heals. |
| Meadow | First Dragon (flies) | striker | Tailwind: Swoops at its target. Downwind it hits half as hard again. |
| Meadow | Briarhorn | striker | Thorn Snare: Roots its target in thorns. |
| Meadow | Fallowmane (flies) | caller | Scatter Seed: Heals a hurt ally and grows wheat beneath it. |

The look that each model should have is in `idea` in `src/battle/rules/dragons.js`. "First Dragon" waits for the name of the
player's first dragon. Today's models are stand-ins from `src/battle/view/beasts.js`.

## Valley cards

One weather card shapes a round. If several clans want one, the coldest fire decides and the others keep theirs.

- **Turn the Wind** (weather): A strong wind blows from your camp to the middle.
- **Meltwater** (weather): Every field starts soaked. Wet wheat won’t burn.
- **Hard Frost** (weather): The spring starts the round frozen over.
- **Dry Spell** (weather): Fire spreads twice as easily.
- **Low Mist** (weather): Mist hides the middle for 15 seconds.
- **Thunderhead** (weather): Lightning strikes the highest or wettest dragons.
- **Early Thaw** (weather): The cold draws back this round.
- **Second Sowing**: Wheat stands tall on your side again.
- **Fresh Furrows**: Three furrows guard your camp from fire and shots.
- **Banked Fire**: Your camp fire gains 8 warmth.
- **Shed Scales**: Your dragons start with a 12% shield.
- **Open Gates**: Your dragons are 40% faster for 10 seconds.

## Ranked

Fallow, Furrow, Sheaf, Beacon and Hoard have three steps each. Waker is the top. The first two ranks never lose points and
a rank once reached is kept for the season. Points are saved in the browser, so they are practice only until a server exists.

## Code

- `src/battle/rules/`: plain data and functions, no three.js, clock or unseeded chance. The same inputs give the same match,
  and `replay` checks a recorded one. Numbers are in `settings.js`, `dragons.js` and `cards.js`.
- `src/battle/view/` draws it, and `src/stages/battle.js` connects both to the player.
- `npm run battle` plays it in a browser. `node tools/battle/balance.mjs` plays many matches and prints what they show, and
  `node tools/battle/tune.mjs` evens out the dragons.

## What the simulations show

Computer clans against each other, 2026-12-26. They can't tell whether it is fun or clear: that needs real players.

| check | result |
|---|---|
| Length at 4, 6 and 8 clans | 8.2, 8.5 and 8.6 minutes; reactions between clans in a fight: 26, 39 and 52 |
| Each dragon, finishing in the top half | 48 to 52% (1,200 matches; even is 50%) |
| Each camp around the valley | 49 to 51% |
| Out by round 3 | nobody; two or three of six are out before the final |
| Everyone against the leader | no: the warmest and coldest clans take the same damage |
| Fights with a chain of three or more reactions | 94% |
| Strong against weak computer clans | 59% against 41% |
| Whole team on one order | Hunt 61, Flank 58, Watch 58, Guard 47%, but Guard wins most often (23%, even is 17%) |
| Whole team of one type | Ember 63, Meadow 60, Frost 57, Storm 55, Stone 52, Tide 47% (about 5 points of chance either way) |

Still open: full Ember and Meadow teams are a little strong, eight clans may be too busy to follow, and most dragons yield in
a fight, which may feel harsh.
