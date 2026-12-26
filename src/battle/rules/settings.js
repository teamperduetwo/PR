/** Every number that shapes a match. Distances are metres, times are seconds. */
export const RULES = {
  /** One big clan ability during the fight. Turn it off to make fights watch-only. */
  horn: true,
  hornTime: 5,

  tick: 0.1,
  planTime: 25,
  fightTime: 45,
  finalTime: 60,
  recapTime: 8,

  /** Regular rounds before the two warmest clans meet in the final. */
  rounds: 6,
  teamSize: [2, 3, 4, 4, 4, 4, 4],
  deckSize: 8,
  handSize: 4,

  /** How much of the valley the cold leaves open, by round; the last entry is the final. */
  open: [1, 0.94, 0.87, 0.8, 0.73, 0.66, 0.6],
  creep: 0.2, // metres a second during a fight
  coldDamage: 0.035, // share of full health a second

  fire: 100,
  cold: [10, 13, 17, 21, 25, 30],
  yieldCost: [3, 4, 5, 6, 7, 8],
  bounty: { warmest: 8, other: 6, coldest: 4 },
  holdWarmth: 2.6, // for each second on the Sleeper's ground
  holdShelter: 0.4, // how much less damage the holders take there
  sleeperRadius: 7,
  breathAfter: 8, // seconds of holding before the Sleeper breathes for a clan
  breathThaw: 2.5, // metres of ground the breath wins back
  finalTrust: 30, // seconds of holding that win the final

  campReach: 8,
};

/** Room for more clans means a slightly wider valley. */
export const valleyRadius = (clans) => 26 + 1.5 * clans;
