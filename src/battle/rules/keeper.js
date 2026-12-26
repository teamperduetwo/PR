import { CARDS } from './cards.js';
import { DRAGONS, TYPES, dragonById, teamBonuses } from './dragons.js';
import { Random, cos, length, sin } from './exact.js';

/**
 * A computer-made clan. It uses only what a player can see: the wind, the fires, its own deck.
 * `skill` from 0 to 1 is how many teams it thinks through, how well it reads the wind and how often
 * it makes a beginner's mistakes: a dragon left at home, or an order that doesn't suit it.
 */
export class Keeper {
  constructor({ seed, skill = 0.6, style = null, lineup = null, gentle = false }) {
    this.random = new Random(seed);
    this.skill = skill;
    this.gentle = gentle; // always fields one dragon too few, for a player's first match
    this.style = style; // fixes one order for every dragon, for tests
    this.lineup = lineup; // always tries to field these first, for tests
  }

  /** Two main types of four make a deck; now and then something looser. */
  makeDeck(include = []) {
    const { random } = this;
    const types = random.shuffle(Object.keys(TYPES));
    const chosen = new Set(include);
    const wanted = random.next() < 0.6 ? types.slice(0, 2) : types.slice(0, 4);
    const pool = [
      ...random.shuffle(DRAGONS.filter((d) => wanted.includes(d.type))),
      ...random.shuffle(DRAGONS),
    ];
    for (const { id } of pool) {
      if (chosen.size >= 8) break;
      chosen.add(id);
    }
    return { deck: [...chosen], hand: random.shuffle(CARDS).slice(0, 4).map((card) => card.id) };
  }

  chooseCard(match, clanId) {
    const { hand, fire } = match.clans[clanId];
    if (match.round === 0 || !hand.length) return null;
    const { random } = this;
    const roundsLeft = match.rules.rounds + 1 - match.round;
    if (random.next() > hand.length / roundsLeft + 0.15) return null;
    const deck = match.clans[clanId].deck.map((id) => dragonById[id]);
    const has = (type) => deck.filter((d) => d.type === type).length;
    const worth = {
      windturn: deck.filter((d) => d.fly).length + has('ember'),
      meltwater: has('tide') + has('storm') * 1.5, hardfrost: has('frost') * 2,
      dryspell: has('ember') * 2, whiteout: deck.filter((d) => d.range < 4).length * 0.6,
      thunderhead: has('stone'), thaw: 1.5, sowing: has('meadow') * 1.5 + has('ember') * 0.5,
      furrows: 3, banked: match.isFinal ? 0 : 3 + (100 - fire) * 0.03, scales: 4, fleet: 3,
    };
    return [...hand].sort((a, b) => worth[b] - worth[a] || (a < b ? -1 : 1))[random.next() < this.skill ? 0 : random.int(hand.length)];
  }

  plan(match, clanId) {
    const clan = match.clans[clanId];
    const size = match.teamSize;
    let best = null;
    let bestScore = -Infinity;
    const tries = 3 + Math.round(this.skill * 14);
    for (let i = 0; i < tries; i += 1) {
      const team = this.random.shuffle(clan.deck).slice(0, size);
      const score = this.#rate(team, match, clan) + this.random.range(0, 2.5 - 1.5 * this.skill);
      if (score > bestScore) {
        bestScore = score;
        best = team;
      }
    }
    if (this.lineup) best = [...new Set([...this.lineup, ...best])].slice(0, size);
    const forgets = this.gentle || this.random.next() < 0.4 - this.skill;
    if (forgets && size > 1) best = best.slice(0, size - 1);
    return this.#arrange(best, match, clanId);
  }

  #rate(team, match, clan) {
    const kinds = team.map((id) => dragonById[id]);
    const { active, fullWing } = teamBonuses(team);
    let score = active.reduce((sum, { level }) => sum + (level === 4 ? 4 : 1.3), 0) + (fullWing ? 1 : 0);
    const front = kinds.filter((d) => d.role === 'guard').length;
    score += front === 0 ? -1.5 : front > 2 ? -1 : 0.5;
    if (kinds.every((d) => d.role !== 'striker')) score -= 1.5;
    const camp = match.camp(clan.id);
    const away = length(camp.x, camp.z);
    const tail = -(camp.x * match.wind.x + camp.z * match.wind.z) / away; // 1 when it blows from behind
    for (const kind of kinds) {
      if (kind.fly) score += tail * match.gust * this.skill;
      if (kind.type === 'ember') score += tail * this.skill;
    }
    return score;
  }

  #arrange(team, match, clanId) {
    const { random } = this;
    const camp = match.camp(clanId);
    const away = length(camp.x, camp.z);
    const inward = { x: -camp.x / away, z: -camp.z / away };
    return team.map((id, i) => {
      const kind = dragonById[id];
      const forward = { guard: 5, striker: 2, caller: -1 }[kind.role] + random.range(-1, 1);
      const side = (i - (team.length - 1) / 2) * 3 + random.range(-0.8, 0.8);
      return {
        id, order: this.style ?? this.#order(kind),
        ...match.nearestSpot(clanId, camp.x + inward.x * forward + inward.z * side, camp.z + inward.z * forward - inward.x * side),
      };
    });
  }

  #order(kind) {
    const roll = this.random.next();
    if (this.random.next() > this.skill + 0.5) return ['guard', 'hunt', 'flank', 'watch'][this.random.int(4)];
    if (kind.role === 'guard') return roll < 0.7 ? 'guard' : 'hunt';
    if (kind.role === 'caller') return roll < 0.6 ? 'watch' : roll < 0.85 ? 'guard' : 'hunt';
    if (roll < 0.35) return 'hunt';
    if (roll < 0.65) return 'flank';
    return roll < 0.85 ? 'guard' : 'watch';
  }

  /** Blows the horn when the team is fighting and its health is worth saving. Returns a place or null. */
  horn(fight, clanId) {
    const clan = fight.clanById.get(clanId);
    if (!clan || clan.hornUsed || !fight.rules.horn || fight.tick % 10 !== 0 || fight.time < 8) return null;
    const mine = fight.dragons.filter((d) => d.clan === clan && !d.down);
    if (!mine.length) return null;
    const health = mine.reduce((sum, d) => sum + d.hp / d.full, 0) / mine.length;
    const contesting = fight.holder && fight.holder !== clan && health > 0.5;
    if (!contesting && health > 0.55 && fight.time < 30) return null;
    if (this.random.next() > 0.15 + this.skill * 0.3) return null;
    const angle = fight.land.campAngle(clan.seat);
    return { x: sin(angle) * 4.6, z: cos(angle) * 4.6 };
  }
}

/** Plays a whole match between computer-made clans. `watch(match)` is called after every fight. */
export function playOut(match, keepers, watch) {
  while (match.phase !== 'done') {
    const choose = (name) => Object.fromEntries(match.standing.map(({ id }) => [id, keepers[id][name](match, id)]));
    match.beginRound(choose('chooseCard'));
    const fight = match.place(choose('plan'));
    while (!fight.over) {
      for (const { id } of match.standing) {
        const place = keepers[id].horn(fight, id);
        if (place) fight.blowHorn(id, place.x, place.z);
      }
      fight.step();
    }
    const results = match.settle();
    watch?.(match, fight, results);
  }
  return match;
}
