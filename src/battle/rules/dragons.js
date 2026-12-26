/**
 * The dragons that fight in the Waking. `idea` is the design each finished model should show.
 * range and speed are metres, `every` is seconds between attacks.
 */
export const TYPES = {
  ember: {
    name: 'Ember', two: 'Your fires burn 80% hotter.', four: 'Your dragons also heal in or above fire.',
  },
  frost: {
    name: 'Frost', two: 'Your chills last a third longer.', four: 'Chilled enemies also take 6% more damage.',
  },
  storm: {
    name: 'Storm', two: 'Your lightning jumps once more.', four: 'It also jumps, weaker, between dry dragons.',
  },
  stone: {
    name: 'Stone', two: 'Your dragons start with an 8% shield.', four: 'The shield is 20% and your furrows stay open.',
  },
  tide: {
    name: 'Tide', two: 'Your dragons heal in water.', four: 'Soaked enemies also hit 12% softer.',
  },
  meadow: {
    name: 'Meadow', two: 'Your dragons heal in tall wheat.', four: 'They also take 25% less damage there.',
  },
};

export const ROLES = {
  guard: { name: 'Guard', text: 'Takes the hits' },
  striker: { name: 'Striker', text: 'Deals the damage' },
  caller: { name: 'Caller', text: 'Helps the team and shapes the land' },
};

const dragon = (type, role, name, stats, power, idea) => ({
  id: name.toLowerCase().replace(' ', ''), type, role, name, fly: false, ...stats, power, idea,
});

export const DRAGONS = [
  dragon('ember', 'guard', 'Kilnhide', { hp: 1100, damage: 49, range: 2.4, every: 1.2, speed: 3.6, size: 1.25 },
    { name: 'Open the Kiln', cooldown: 9, reach: 5, text: 'Vents fire around itself.' },
    'Squat and heavy, with cracked clay plates that glow at the seams like a sealed kiln.'),
  dragon('ember', 'striker', 'Slagtail', { hp: 810, damage: 92, range: 2.2, every: 0.9, speed: 5.6, size: 0.85 },
    { name: 'Spark Run', cooldown: 8, reach: 11, text: 'Dashes at its target and leaves a line of fire.' },
    'Lean and low like a stoat, with a heavy tail crusted in cooling slag.'),
  dragon('ember', 'striker', 'Charrow', { fly: true, hp: 500, damage: 55, range: 7, every: 1.3, speed: 5.2, size: 0.8 },
    { name: 'Falling Cinders', cooldown: 9, reach: 9, text: 'Drops burning cinders on its target.' },
    'A narrow-winged raptor with a split tail and soot-black, heat-cracked wings.'),
  dragon('ember', 'caller', 'Bellowmaw', { hp: 560, damage: 40, range: 6, every: 1.4, speed: 3.8, size: 1.05 },
    { name: 'Great Breath', cooldown: 10, reach: 10, text: 'Blows fire forward and makes nearby fires leap ahead.' },
    'A deep pleated throat that fills like a smith’s bellows before every breath.'),

  dragon('frost', 'guard', 'Rimeback', { hp: 1080, damage: 47, range: 2.4, every: 1.2, speed: 3.7, size: 1.25 },
    { name: 'Bring the Frost', cooldown: 9, reach: 5, text: 'Freezes the ground around it and chills enemies.' },
    'A broad ox-like back covered in overlapping ice shingles, with breath that falls instead of rising.'),
  dragon('frost', 'striker', 'Hoarfang', { hp: 680, damage: 76, range: 2.3, every: 1, speed: 5.2, size: 0.95 },
    { name: 'Cold Pounce', cooldown: 7, reach: 9, text: 'Leaps at its target. Chilled targets take double.' },
    'A winter-furred hunter with a white ruff and two long lower teeth of clear ice.'),
  dragon('frost', 'striker', 'Shardwing', { fly: true, hp: 430, damage: 49, range: 8, every: 1.4, speed: 4.8, size: 0.85 },
    { name: 'Icefall', cooldown: 9, reach: 9, text: 'Throws a fan of ice that chills everyone it hits.' },
    'Wings made of long separate blades of ice that ring when it turns.'),
  dragon('frost', 'caller', 'Palejaw', { fly: true, hp: 500, damage: 37, range: 7, every: 1.4, speed: 4.8, size: 0.85 },
    { name: 'Winter Road', cooldown: 10, reach: 14, text: 'Freezes a road toward the fight. Allies on ice are faster.' },
    'Gaunt and bone-pale, with a long frost-split jaw and thin, torn wings.'),

  dragon('storm', 'guard', 'Thrumback', { hp: 1000, damage: 43, range: 2.4, every: 1.2, speed: 3.8, size: 1.2 },
    { name: 'Struck Drum', cooldown: 8, reach: 6, text: 'Lets out the force of the blows it took as lightning.' },
    'A barrel chest under a taut hide that hums and flickers when it is struck.'),
  dragon('storm', 'striker', 'Coppervane', { hp: 410, damage: 44, range: 8, every: 1.4, speed: 4.2, size: 0.95 },
    { name: 'Forked Bolt', cooldown: 8, reach: 10, text: 'Lightning that jumps between soaked dragons.' },
    'A tall crest of green-copper blades that swings to face the wind.'),
  dragon('storm', 'striker', 'Forkwing', { fly: true, hp: 590, damage: 75, range: 3, every: 1, speed: 6, size: 0.8 },
    { name: 'Thunder Dive', cooldown: 8, reach: 12, text: 'Dives onto its target and stuns it.' },
    'A dark swift with long scythe wings and a pale fork running through each one.'),
  dragon('storm', 'caller', 'Galecrest', { fly: true, hp: 490, damage: 38, range: 6.5, every: 1.4, speed: 5, size: 0.95 },
    { name: 'Hard Gust', cooldown: 10, reach: 9, text: 'Throws enemies back, drives fire on and bends the wind.' },
    'A tall ragged crest and long throat spines that show the wind before it arrives.'),

  dragon('stone', 'guard', 'Cairnback', { hp: 980, damage: 37, range: 2.4, every: 1.3, speed: 3.3, size: 1.3 },
    { name: 'Break Ground', cooldown: 10, reach: 11, text: 'Ploughs a furrow. Its bank stops fire and gives cover from shots.' },
    'Stacked slabs along its back, mossy at the top, like a way-marker that stood up.'),
  dragon('stone', 'guard', 'Quernjaw', { hp: 980, damage: 42, range: 2.4, every: 1.2, speed: 3.6, size: 1.2 },
    { name: 'Grindstone', cooldown: 9, reach: 5, text: 'Makes nearby enemies attack it and shields itself.' },
    'A huge round jaw ridged like a millstone, on short bowed legs.'),
  dragon('stone', 'striker', 'Screehorn', { hp: 750, damage: 75, range: 2.4, every: 1.2, speed: 4.6, size: 1.05 },
    { name: 'Rockslide', cooldown: 9, reach: 10, text: 'Charges through. Breaks ice and knocks enemies aside.' },
    'Forward-set shoulders and swept slate horns, always leaning into its next charge.'),
  dragon('stone', 'caller', 'Lodeward', { hp: 430, damage: 26, range: 5.5, every: 1.4, speed: 3.8, size: 1.05 },
    { name: 'Plate the Wing', cooldown: 10, reach: 9, text: 'Gives nearby allies a stone shield.' },
    'Loose dark plates that hover a hand’s width off its shoulders.'),

  dragon('tide', 'guard', 'Fenwallow', { hp: 1060, damage: 40, range: 2.4, every: 1.2, speed: 3.6, size: 1.3 },
    { name: 'Meltwater', cooldown: 10, reach: 5, text: 'Spills meltwater that runs along furrows and soaks everyone near.' },
    'A wide, flat marsh dragon with reeds growing along its spine.'),
  dragon('tide', 'striker', 'Millrace', { hp: 690, damage: 74, range: 2.3, every: 0.95, speed: 5.2, size: 0.95 },
    { name: 'Head of Water', cooldown: 8, reach: 11, text: 'Rides a wave at its target and leaves water behind.' },
    'Sleek, scar-dark and quick as a pike, with a ribbed paddle tail.'),
  dragon('tide', 'striker', 'Reedlance', { hp: 420, damage: 46, range: 8.5, every: 1.4, speed: 4.2, size: 0.95 },
    { name: 'Long Jet', cooldown: 8, reach: 10, text: 'A jet of water that soaks and pushes its target.' },
    'A heron’s neck and a needle snout on a still, upright body.'),
  dragon('tide', 'caller', 'Mistmere', { fly: true, hp: 460, damage: 29, range: 6.5, every: 1.4, speed: 4.6, size: 0.95 },
    { name: 'Soft Rain', cooldown: 10, reach: 10, text: 'Rain that heals allies, soaks the ground and puts out fire.' },
    'Long torn fins and a grey body half lost in its own fog.'),

  dragon('meadow', 'guard', 'Sheafback', { hp: 930, damage: 38, range: 2.4, every: 1.2, speed: 3.6, size: 1.25 },
    { name: 'Deep Roots', cooldown: 10, reach: 6, text: 'Grows tall wheat around itself and heals.' },
    'A thick mane of ripe wheat that runs down its back and seeds where it walks.'),
  dragon('meadow', 'striker', 'First Dragon', { fly: true, hp: 610, damage: 71, range: 3, every: 1, speed: 5.6, size: 0.85 },
    { name: 'Tailwind', cooldown: 8, reach: 10, text: 'Swoops at its target. Downwind it hits half as hard again.' },
    'A broad-winged hunter in weathered field colors. Its look is being redesigned.'),
  dragon('meadow', 'striker', 'Briarhorn', { hp: 710, damage: 69, range: 2.3, every: 1.05, speed: 4.8, size: 1 },
    { name: 'Thorn Snare', cooldown: 9, reach: 7, text: 'Roots its target in thorns.' },
    'Antlers of living briar that dry out as it tires.'),
  dragon('meadow', 'caller', 'Fallowmane', { fly: true, hp: 420, damage: 31, range: 6.5, every: 1.4, speed: 4.8, size: 0.75 },
    { name: 'Scatter Seed', cooldown: 10, reach: 10, text: 'Heals a hurt ally and grows wheat beneath it.' },
    'Rangy and scarred, with a ragged straw-colored mane that sheds seed as it flies.'),
];

export const dragonById = Object.fromEntries(DRAGONS.map((entry) => [entry.id, entry]));

export const ORDERS = {
  guard: { name: 'Guard', text: 'Takes the Sleeper’s ground and holds it.' },
  hunt: { name: 'Hunt', text: 'Goes straight for the nearest enemy.' },
  flank: { name: 'Flank', text: 'Circles round and ambushes the softest enemy. Takes 8% more damage.' },
  watch: { name: 'Watch', text: 'Stays with the team. Flyers circle, walkers take high ground.' },
};

/** Counts types and roles in a team: { types: { ember: 2 }, active: [{ type, level }], fullWing }. */
export function teamBonuses(ids) {
  const types = {};
  const roles = new Set();
  for (const id of ids) {
    const { type, role } = dragonById[id];
    types[type] = (types[type] ?? 0) + 1;
    roles.add(role);
  }
  const active = Object.keys(types)
    .filter((type) => types[type] >= 2)
    .map((type) => ({ type, level: types[type] >= 4 ? 4 : 2 }));
  return { types, active, fullWing: roles.size === 3 };
}
