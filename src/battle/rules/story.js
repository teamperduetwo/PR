/** Tells one clan, in plain words, what decided its fight. */

const CHAINS = {
  stubblefire: (l) => `${l.who} set light to wheat that ${l.other} had grown`,
  conduct: (l) => `${l.who}’s lightning ran through water from ${l.other}`,
  icebound: (l) => `${l.who} froze dragons that ${l.other} had soaked`,
  crack: (l) => `${l.who} broke the ice that ${l.other} had made`,
  bridge: (l) => `${l.who} froze water from ${l.other}`,
  fanned: (l) => `${l.who} drove ${l.other}’s fire forward`,
  fire: (l) => `${l.who}’s fire spread`,
  bolt: (l) => `${l.who}’s lightning struck`,
  flood: (l) => `${l.who}’s meltwater spread`,
  runs: (l) => `${l.who}’s meltwater ran down a furrow`,
  frost: (l) => `${l.who} brought the frost in`,
};
const SEEN = ['stubblefire', 'conduct', 'icebound', 'crack', 'bridge', 'fanned', 'melt', 'steam', 'updraft', 'runs'];
export const REACTION_NAMES = {
  stubblefire: 'Field fire', conduct: 'Water carries it', icebound: 'Frozen', crack: 'Ice breaks',
  bridge: 'Ice road', fanned: 'Fire leaps', melt: 'Ice melts', steam: 'Steam', updraft: 'Rising heat', runs: 'Furrow floods',
};

const many = (count, one, more = `${one}s`) => `${['no', 'one', 'two', 'three', 'four', 'five', 'six'][count] ?? count} ${count === 1 ? one : more}`;

/**
 * Returns { headline, moment, advice }. `result` is this clan's line from Match.settle().
 * `moment` is the land effect that mattered most to the clan, or null.
 */
export function tellFight(match, clanId, result) {
  const { fight } = match;
  const side = fight.clanById.get(clanId);
  const name = (id) => (id === clanId ? 'you' : match.clans[id]?.name ?? 'the valley');
  const owner = (link) => {
    if (!link || link.clan < 0) return 'the spring';
    const dragon = fight.dragons[link.dragon];
    if (!dragon) return name(link.clan);
    return link.clan === clanId ? `your ${dragon.kind.name}` : `${name(link.clan)}’s ${dragon.kind.name}`;
  };
  const capital = (text) => text[0].toUpperCase() + text.slice(1);

  let moment = null;
  let weight = 90; // smaller effects aren't worth a line
  for (const link of fight.links) {
    const mineHurt = [...link.victims].filter((i) => fight.dragons[i].clan === side).length;
    if (link.clan !== clanId && !mineHurt) continue;
    const surprise = SEEN.includes(link.kind) ? 1.6 : 1;
    const value = link.damage * surprise * (link.clan === clanId ? 1 : mineHurt / link.victims.size);
    if (!CHAINS[link.kind] || value <= weight) continue;
    weight = value;
    const maker = fight.links[link.other >= 0 ? link.other : link.parent];
    const hits = link.clan === clanId ? link.victims.size : mineHurt;
    const text = CHAINS[link.kind]({ who: owner(link), other: owner(maker) });
    moment = {
      text: `${capital(text)} and hit ${link.clan === clanId ? many(hits, 'dragon') : `${many(hits, 'dragon')} of yours`}.`,
      kind: link.kind, time: link.time, good: link.clan === clanId,
    };
  }

  const lost = fight.yields.filter((y) => fight.dragons[y.dragon].clan === side);
  const team = fight.dragons.filter((d) => d.clan === side).length;
  const hunters = {};
  for (const { by } of lost) if (by >= 0) hunters[by] = (hunters[by] ?? 0) + 1;
  const [hunter] = Object.entries(hunters).sort((a, b) => b[1] - a[1])[0] ?? [];
  const hold = Math.round(side.hold);
  const beaten = Object.values(side.beaten).reduce((sum, n) => sum + n, 0);

  let headline;
  if (match.history.at(-1)?.final) headline = result.won ? 'The Sleeper woke for you.' : 'The Sleeper woke for the other clan.';
  else if (hold >= 10) headline = `You held the Sleeper’s ground for ${hold} seconds.`;
  else if (beaten >= 3) headline = `Your team beat ${many(beaten, 'dragon')}.`;
  else if (hunter !== undefined && hunters[hunter] >= 2) headline = `${capital(name(Number(hunter)))} beat ${many(hunters[hunter], 'dragon')} of yours.`;
  else if (!lost.length) headline = 'All your dragons were still standing.';
  else headline = `You beat ${many(beaten, 'dragon')} and lost ${many(lost.length, 'dragon')}.`;

  const mine = fight.dragons.filter((d) => d.clan === side);
  let advice = null;
  if (result.change < 0 && !match.history.at(-1)?.final) {
    const early = lost.filter((y) => y.time < 16);
    if (!mine.some((d) => d.kind.role === 'guard')) advice = 'Bring a Guard. It takes the hits for the others.';
    else if (early.length >= 2) advice = 'Two dragons fell early. Place them closer together, or let one Flank.';
    else if (hold < 2 && !mine.some((d) => d.order === 'guard')) advice = 'Nobody went for the middle. Give one dragon the Guard order.';
    else if (lost.filter((y) => y.cause === 'fire').length) advice = 'Fire follows the wind. Keep walkers out of the wheat downwind of Ember.';
    else if (lost.filter((y) => y.cause === 'lightning').length) advice = 'Lightning jumps between soaked dragons. Keep walkers out of the water.';
    else if (lost.length === team) advice = 'Use the horn sooner. It speeds up and shields the whole team.';
  }
  return { headline, moment, advice };
}
