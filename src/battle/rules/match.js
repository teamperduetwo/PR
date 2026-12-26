import { Fight } from './fight.js';
import { Land } from './land.js';
import { CARDS, cardById } from './cards.js';
import { dragonById } from './dragons.js';
import { Random, clamp, cos, length, mix, sin } from './exact.js';
import { RULES } from './settings.js';

const TAU = 6.283185307179586;

/**
 * A whole match for 2 to 8 clans in one valley. Nothing here knows about screens or clocks:
 *
 *   beginRound(cards)   cards: { clanId: cardId }        → phase 'place'
 *   place(plans)        plans: { clanId: [{ id, x, z, order }] } → match.fight, phase 'fight'
 *   fight.step() …      until fight.over
 *   settle()            fires cool and warm, clans go out → phase 'cards' or 'done'
 *
 * The setup and these inputs are all a server needs to repeat a match and check its result.
 */
export class Match {
  /** clans: [{ name, deck: [8 dragon ids], hand: [4 card ids] }]. */
  constructor({ seed, clans, rules = {}, record = true }) {
    this.rules = { ...RULES, ...rules };
    this.seed = seed;
    this.record = record;
    this.land = new Land(seed, clans.length);
    const random = new Random(mix(seed, 5));
    const seats = random.shuffle(clans.map((_, i) => i));
    this.clans = clans.map((clan, id) => {
      const problem = checkDeck(clan, this.rules);
      if (problem) throw new Error(`${clan.name}: ${problem}`);
      return { ...clan, id, seat: seats[id], fire: this.rules.fire, hand: [...clan.hand], out: false, place: 0 };
    });
    // Each wind blows once before any comes back, so every camp gets it from behind.
    this.winds = random.shuffle(clans.map((_, i) => i));
    this.random = random;
    this.lastWind = null;
    this.round = 0;
    this.phase = 'cards';
    this.history = [];
    this.#nextWind();
  }

  get standing() {
    return this.clans.filter((clan) => !clan.out);
  }

  /** The next fight is the final once two clans are left or the rounds run out. */
  get isFinal() {
    return this.round >= this.rules.rounds || this.standing.length <= 2;
  }

  get teamSize() {
    return this.rules.teamSize[Math.min(this.round, this.rules.teamSize.length - 1)];
  }

  #nextWind() {
    const toward = this.land.campAngle(this.winds[this.round % this.winds.length]) + TAU / 2;
    this.wind = { x: sin(toward), z: cos(toward) };
    this.gust = this.random.range(0.7, 1.2);
  }

  #open(weather) {
    const share = this.rules.open[this.isFinal ? this.rules.open.length - 1 : this.round];
    return this.land.radius * share + (weather?.id === 'thaw' ? 3 : 0);
  }

  /** Clans whose fire is coldest choose first, and one weather card can win the round. */
  beginRound(cards = {}) {
    if (this.phase !== 'cards') throw new Error(`Cards can't be played during '${this.phase}'`);
    this.weather = null;
    this.played = [];
    if (this.isFinal) {
      // Only two can meet in the final. The rest are placed by how warm their fires are.
      const order = [...this.standing].sort((a, b) => b.fire - a.fire || a.id - b.id);
      order.slice(2).reverse().forEach((clan) => this.#putOut(clan));
    }
    for (const clan of this.clans) clan.buffs = {};
    const order = [...this.standing].sort((a, b) => a.fire - b.fire || a.id - b.id);
    for (const clan of order) {
      const id = cards[clan.id];
      const at = clan.hand.indexOf(id);
      if (this.round === 0 || at < 0) continue;
      const card = cardById[id];
      if (card.weather) {
        if (this.weather) {
          this.played.push({ clan: clan.id, card: id, kept: true });
          continue;
        }
        this.weather = { id, by: clan };
      }
      clan.hand.splice(at, 1);
      this.played.push({ clan: clan.id, card: id, kept: false });
      this.#playCard(clan, id);
    }
    this.open = this.#open(this.weather);
    this.final = this.isFinal;
    this.phase = 'place';
  }

  #playCard(clan, id) {
    if (id === 'windturn') {
      const toward = this.land.campAngle(clan.seat) + TAU / 2;
      this.wind = { x: sin(toward), z: cos(toward) };
      this.gust = 1.4;
    }
    if (id === 'banked') clan.fire = Math.min(this.rules.fire, clan.fire + 8);
    if (id === 'scales') clan.buffs.shield = 0.12;
    if (id === 'fleet') clan.buffs.fast = 10;
    if (id === 'furrows') clan.buffs.furrows = true;
    if (id === 'sowing') {
      const { land } = this;
      const camp = land.camp(clan.seat, this.#open(this.weather));
      for (let i = 0; i < land.wheat.length; i += 1) {
        const { x, z } = land.centre(i);
        if (land.sown[i] && length(x - camp.x, z - camp.z) < 14) land.wheat[i] = 1;
      }
      land.around(camp.x * 0.8, camp.z * 0.8, 5, (cell) => { if (land.ground[cell] !== 2) land.wheat[cell] = 1; });
    }
  }

  camp(clanId) {
    return this.land.camp(this.clans[clanId].seat, this.open);
  }

  /** Moves a spot to the nearest one where this clan may place a dragon. */
  nearestSpot(clanId, x, z) {
    const camp = this.camp(clanId);
    const away = length(x - camp.x, z - camp.z);
    const scale = away > this.rules.campReach ? this.rules.campReach / away : 1;
    let px = camp.x + (x - camp.x) * scale;
    let pz = camp.z + (z - camp.z) * scale;
    const out = length(px, pz);
    if (out > this.open - 1.5) {
      px *= (this.open - 1.5) / out;
      pz *= (this.open - 1.5) / out;
    }
    return { x: px, z: pz };
  }

  place(plans) {
    if (this.phase !== 'place') throw new Error(`Dragons can't be placed during '${this.phase}'`);
    const clans = this.standing.map((clan) => {
      const used = new Set();
      const team = [];
      for (const { id, x, z, order } of plans[clan.id] ?? []) {
        if (team.length >= this.teamSize || used.has(id) || !clan.deck.includes(id)) continue;
        used.add(id);
        team.push({ id, order: ['guard', 'hunt', 'flank', 'watch'].includes(order) ? order : 'hunt', ...this.nearestSpot(clan.id, Number(x) || 0, Number(z) || 0) });
      }
      return { id: clan.id, seat: clan.seat, team, buffs: clan.buffs };
    });
    let trust;
    if (this.final) {
      // The warmer fire starts the final with some of the Sleeper's trust.
      const [a, b] = this.standing;
      const lead = clamp((a.fire - b.fire) * 0.12, -6, 6);
      trust = { [a.id]: Math.max(0, lead), [b.id]: Math.max(0, -lead) };
    }
    this.lastWind = this.wind;
    this.fight = new Fight({
      land: this.land, clans, wind: this.wind, gust: this.gust, weather: this.weather, open: this.open,
      rules: this.rules, seed: mix(this.seed, 1000 + this.round), final: this.final, trust,
      seconds: this.final ? this.rules.finalTime : this.rules.fightTime, record: this.record,
    });
    this.phase = 'fight';
    return this.fight;
  }

  /** Turns a finished fight into warmth. Returns one line per clan. */
  settle() {
    const { fight, rules, round } = this;
    if (this.phase !== 'fight' || !fight.over) throw new Error('The fight is not over');
    const standing = this.standing;
    let results;
    if (this.final) {
      results = this.#settleFinal(standing);
    } else {
      const byFire = [...standing].sort((a, b) => b.fire - a.fire || a.id - b.id);
      const worth = (id) => {
        if (standing.length > 2 && byFire[0].id === id && byFire[0].fire > byFire[1].fire) return rules.bounty.warmest;
        return byFire.at(-1).id === id && byFire.at(-2).fire > byFire.at(-1).fire ? rules.bounty.coldest : rules.bounty.other;
      };
      const beatenBefore = Object.fromEntries(standing.map((clan) => [clan.id, worth(clan.id)]));
      results = standing.map((clan) => {
        const side = fight.clanById.get(clan.id);
        const lost = fight.dragons.filter((d) => d.clan === side && d.down).length;
        const beaten = Object.values(side.beaten).reduce((sum, n) => sum + n, 0);
        const won = Object.entries(side.beaten).reduce((sum, [id, n]) => sum + n * beatenBefore[id], 0);
        const parts = {
          cold: -rules.cold[round], yields: -lost * rules.yieldCost[round],
          beaten: won, hold: side.hold * rules.holdWarmth,
        };
        const change = parts.cold + parts.yields + parts.beaten + parts.hold;
        return { clan: clan.id, before: clan.fire, change, parts, lost, beaten, hold: side.hold };
      });
      for (const result of results) {
        const clan = this.clans[result.clan];
        clan.fire = Math.min(rules.fire, clan.fire + result.change);
      }
      // Coldest first, so that going out together still gives different places. The two warmest always reach the final.
      const out = standing.filter((clan) => clan.fire <= 0).sort((a, b) => a.fire - b.fire || a.id - b.id);
      while (standing.length > 2 && standing.length - out.length < 2) this.#keepAlight(out.pop());
      out.forEach((clan) => this.#putOut(clan));
      for (const result of results) result.after = Math.max(0, this.clans[result.clan].fire);
    }
    this.history.push({ round, final: this.final, results, checksum: fight.checksum(), time: fight.time });
    this.land.recover();
    this.round += 1;
    if (this.standing.length <= 1) {
      this.standing.forEach((clan) => { clan.place = 1; });
      this.phase = 'done';
    } else {
      this.phase = 'cards';
      this.#nextWind();
    }
    return results;
  }

  /** A fire that would have gone out, but whose clan is still one of the last two. */
  #keepAlight(clan) {
    clan.fire = 1;
  }

  #settleFinal(standing) {
    const { fight } = this;
    const score = (clan) => {
      const side = fight.clanById.get(clan.id);
      const health = fight.dragons.reduce((sum, d) => (d.clan === side ? sum + d.hp / d.full : sum), 0);
      return (fight.winner === clan.id ? 1000 : 0) + side.trust + health * 0.01 + clan.fire * 0.0001;
    };
    const [first, second] = [...standing].sort((a, b) => score(b) - score(a) || a.id - b.id);
    this.#putOut(second);
    return [first, second].map((clan) => ({
      clan: clan.id, before: clan.fire, after: clan.fire, change: 0, won: clan === first,
      hold: fight.clanById.get(clan.id).hold,
    }));
  }

  #putOut(clan) {
    clan.place = this.standing.length;
    clan.out = true;
    clan.outRound = this.round;
  }

  checksum() {
    return mix(...this.history.map((entry) => entry.checksum), ...this.clans.map((clan) => clan.place));
  }
}

/** Says what is wrong with a deck, or returns null. */
export function checkDeck({ deck, hand }, rules = RULES) {
  if (new Set(deck).size !== rules.deckSize || deck.length !== rules.deckSize) return `a deck needs ${rules.deckSize} different dragons`;
  if (deck.some((id) => !dragonById[id])) return 'the deck has an unknown dragon';
  if (new Set(hand).size !== rules.handSize || hand.length !== rules.handSize) return `a hand needs ${rules.handSize} different cards`;
  if (hand.some((id) => !CARDS.some((card) => card.id === id))) return 'the hand has an unknown card';
  return null;
}

/** Repeats a match from its setup and inputs: [{ cards, plans, horns: [{ tick, clan, x, z }] }]. */
export function replay(setup, inputs) {
  const match = new Match({ ...setup, record: false });
  for (const { cards, plans, horns = [] } of inputs) {
    if (match.phase === 'done') break;
    match.beginRound(cards);
    const fight = match.place(plans);
    while (!fight.over) {
      for (const horn of horns) if (horn.tick === fight.tick) fight.blowHorn(horn.clan, horn.x, horn.z);
      fight.step();
    }
    match.settle();
  }
  return match;
}
