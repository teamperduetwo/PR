/**
 * Valley cards. Each clan brings four and may play one between rounds.
 * Only one weather card can shape a round: if several clans want one, the coldest fire decides
 * and the others keep their cards. Clan cards always work.
 */
const card = (id, name, weather, text) => ({ id, name, weather, text });

export const CARDS = [
  card('windturn', 'Turn the Wind', true, 'A strong wind blows from your camp to the middle.'),
  card('meltwater', 'Meltwater', true, 'Every field starts soaked. Wet wheat won’t burn.'),
  card('hardfrost', 'Hard Frost', true, 'The spring starts the round frozen over.'),
  card('dryspell', 'Dry Spell', true, 'Fire spreads twice as easily.'),
  card('whiteout', 'Low Mist', true, 'Mist hides the middle for 15 seconds.'),
  card('thunderhead', 'Thunderhead', true, 'Lightning strikes the highest or wettest dragons.'),
  card('thaw', 'Early Thaw', true, 'The cold draws back this round.'),
  card('sowing', 'Second Sowing', false, 'Wheat stands tall on your side again.'),
  card('furrows', 'Fresh Furrows', false, 'Three furrows guard your camp from fire and shots.'),
  card('banked', 'Banked Fire', false, 'Your camp fire gains 8 warmth.'),
  card('scales', 'Shed Scales', false, 'Your dragons start with a 12% shield.'),
  card('fleet', 'Open Gates', false, 'Your dragons are 40% faster for 10 seconds.'),
];

export const cardById = Object.fromEntries(CARDS.map((entry) => [entry.id, entry]));
