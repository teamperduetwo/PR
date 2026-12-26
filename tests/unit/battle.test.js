import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { CARDS } from '../../src/battle/rules/cards.js';
import { DRAGONS, TYPES, teamBonuses } from '../../src/battle/rules/dragons.js';
import { Random, cos, mix, sin } from '../../src/battle/rules/exact.js';
import { Fight } from '../../src/battle/rules/fight.js';
import { Keeper, playOut } from '../../src/battle/rules/keeper.js';
import { GROUND, Land } from '../../src/battle/rules/land.js';
import { Match, checkDeck, replay } from '../../src/battle/rules/match.js';
import { RULES } from '../../src/battle/rules/settings.js';
import { tellFight } from '../../src/battle/rules/story.js';

function newMatch(seed, count = 6, rules = {}) {
  const keepers = Array.from({ length: count }, (_, i) => new Keeper({ seed: mix(seed, i) }));
  const setup = { seed, rules, clans: keepers.map((keeper, i) => ({ name: `Clan ${i}`, ...keeper.makeDeck() })) };
  return { keepers, setup, match: new Match(setup) };
}

/** A small fight on empty ground, with the teams given as [id, x, z, order]. */
function skirmish(teams, options = {}) {
  const land = new Land(3, 4);
  land.ground.fill(GROUND.grass);
  land.wheat.fill(0);
  land.stones = [];
  return new Fight({
    land, wind: { x: 1, z: 0 }, rules: RULES, seed: 1, open: 30,
    clans: teams.map((team, id) => ({ id, seat: id, team: team.map(([name, x, z, order = 'hunt']) => ({ id: name, x, z, order })) })),
    ...options,
  });
}

test('the roster has four dragons of each type and every role in each type', () => {
  assert.equal(DRAGONS.length, 24);
  for (const type of Object.keys(TYPES)) {
    const own = DRAGONS.filter((d) => d.type === type);
    assert.equal(own.length, 4);
    assert.equal(new Set(own.map((d) => d.role)).size, 3);
  }
  assert.equal(new Set(DRAGONS.map((d) => d.id)).size, 24);
  assert.equal(CARDS.length, 12);
});

test('exact sine and cosine agree with the real ones', () => {
  for (let a = -20; a < 20; a += 0.37) {
    assert.ok(Math.abs(sin(a) - Math.sin(a)) < 1e-6);
    assert.ok(Math.abs(cos(a) - Math.cos(a)) < 1e-6);
  }
});

test('the rules use no clock, no unseeded chance and no maths that differs between browsers', () => {
  const folder = new URL('../../src/battle/rules/', import.meta.url);
  for (const file of readdirSync(folder)) {
    const code = readFileSync(new URL(file, folder), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
    const banned = code.match(/Math\.(?!sqrt|floor|ceil|round|min|max|abs|imul)\w+|Date\b|performance\b|from 'three/);
    assert.equal(banned, null, `${file} uses ${banned?.[0]}`);
  }
});

test('the same inputs give the same match, and a recorded match can be checked', () => {
  const play = () => {
    const { keepers, setup, match } = newMatch(42);
    const inputs = [];
    while (match.phase !== 'done') {
      const each = (name) => Object.fromEntries(match.standing.map(({ id }) => [id, keepers[id][name](match, id)]));
      const cards = each('chooseCard');
      match.beginRound(cards);
      const plans = each('plan');
      const horns = [];
      const fight = match.place(plans);
      while (!fight.over) {
        for (const { id } of match.standing) {
          const at = keepers[id].horn(fight, id);
          if (at) {
            horns.push({ tick: fight.tick, clan: id, ...at });
            fight.blowHorn(id, at.x, at.z);
          }
        }
        fight.step();
      }
      match.settle();
      inputs.push({ cards, plans, horns });
    }
    return { setup, inputs, checksum: match.checksum() };
  };
  const first = play();
  assert.equal(play().checksum, first.checksum);
  const sent = JSON.parse(JSON.stringify(first)); // as a server would get it
  assert.equal(replay(sent.setup, sent.inputs).checksum(), first.checksum);
  sent.inputs[2].plans[Object.keys(sent.inputs[2].plans)[0]][0].order = 'x';
  sent.inputs[2].plans[Object.keys(sent.inputs[2].plans)[0]][0].x += 3;
  assert.notEqual(replay(sent.setup, sent.inputs).checksum(), first.checksum);
});

for (const count of [2, 4, 6, 8]) {
  test(`${count} clans play to a finish with one place each`, () => {
    const { keepers, match } = newMatch(count * 7, count);
    playOut(match, keepers, (m, fight, results) => {
      for (const result of results) assert.ok(tellFight(m, result.clan, result).headline);
      for (const d of fight.dragons) assert.ok(Number.isFinite(d.x + d.z + d.hp));
    });
    assert.deepEqual(match.clans.map((c) => c.place).sort((a, b) => a - b), match.clans.map((_, i) => i + 1));
    assert.ok(match.history.at(-1).final);
    assert.ok(match.history.length <= RULES.rounds + 1);
  });
}

test('plans are checked: no borrowed, doubled or extra dragons, and none outside the camp', () => {
  const { match } = newMatch(5);
  match.beginRound({});
  const [clan] = match.clans;
  const stranger = DRAGONS.find((d) => !clan.deck.includes(d.id)).id;
  const fight = match.place({
    [clan.id]: [clan.deck[0], clan.deck[0], stranger, clan.deck[1], clan.deck[2]].map((id) => ({ id, x: 0, z: 0, order: 'hunt' })),
  });
  const mine = fight.dragons.filter((d) => d.clan.id === clan.id);
  assert.deepEqual(mine.map((d) => d.kind.id), clan.deck.slice(0, 2));
  const camp = match.camp(clan.id);
  for (const d of mine) assert.ok(Math.hypot(d.x - camp.x, d.z - camp.z) <= RULES.campReach + 1e-6);
});

test('decks need eight different dragons and four different cards', () => {
  const deck = DRAGONS.slice(0, 8).map((d) => d.id);
  const hand = CARDS.slice(0, 4).map((c) => c.id);
  assert.equal(checkDeck({ deck, hand }), null);
  assert.ok(checkDeck({ deck: [...deck.slice(1), deck[1]], hand }));
  assert.ok(checkDeck({ deck, hand: hand.slice(1) }));
});

test('one weather card wins the round, the coldest fire first, and the other card is kept', () => {
  const { match } = newMatch(9);
  match.round = 1;
  match.clans[0].hand = ['meltwater', 'scales'];
  match.clans[1].hand = ['hardfrost', 'scales'];
  match.clans[1].fire = 40;
  match.beginRound({ 0: 'meltwater', 1: 'hardfrost' });
  assert.equal(match.weather.id, 'hardfrost');
  assert.deepEqual(match.clans[0].hand, ['meltwater', 'scales']);
  assert.deepEqual(match.clans[1].hand, ['scales']);
});

test('fire runs with the wind and leaves stubble', () => {
  const fight = skirmish([[['kilnhide', 25, 25]], [['cairnback', -25, 25]]]);
  fight.land.wheat.fill(1);
  fight.ignite(0, 0, 1.5, fight.dragons[0]);
  let down = 0;
  let up = 0;
  const seen = new Set();
  for (let i = 0; i < 80; i += 1) {
    fight.step();
    for (const cell of fight.burning) seen.add(cell);
  }
  for (const cell of seen) {
    const { x } = fight.land.centre(cell);
    if (x > 2) down += 1;
    if (x < -2) up += 1;
  }
  assert.ok(down > up * 1.5, `${down} cells downwind, ${up} upwind`);
  assert.equal(fight.land.wheat[fight.land.index(0, 0)], 0);
});

test('a furrow stops fire, and rain puts it out as steam', () => {
  const fight = skirmish([[['mistmere', 25, 25]], [['cairnback', -25, 25]]]);
  fight.land.wheat.fill(1);
  const [rain] = fight.dragons;
  fight.ignite(0, 0, 2, rain);
  fight.plough(0, 0, 1, 0, 4, rain.clan, 20);
  assert.equal(fight.burn[fight.land.index(0, 0)], 0);
  const burning = [...fight.burning].filter((cell) => fight.burn[cell] > 0);
  assert.ok(burning.length > 0);
  fight.soak(0, 0, 4, 6, rain);
  assert.ok(burning.every((cell) => fight.burn[cell] === 0));
  assert.ok(fight.links.some((link) => link.kind === 'steam'));
});

test('meltwater runs along a furrow and freezes past the frost line', () => {
  const fight = skirmish([[['fenwallow', 0, 0]], [['cairnback', -25, 25]]]);
  const [marsh] = fight.dragons;
  fight.plough(0, 0, 1, 0, 14, marsh.clan, 99);
  const far = fight.land.index(0, 6.5);
  assert.ok(!fight.isWater(far));
  fight.soak(0, 0, 1.5, 30, marsh, { flood: true });
  assert.ok(fight.isWater(far));
  fight.open = 4;
  for (let i = 0; i < 5; i += 1) fight.step();
  assert.ok(fight.ice[far] > 0);
});

test('a bank covers walkers from shots but not from above', () => {
  const fight = skirmish([[['reedlance', -5, 0], ['charrow', -5, 1]], [['cairnback', 5, 0]]]);
  const [archer, flyer, target] = fight.dragons;
  fight.plough(2, 0, 1, 0, 6, target.clan, 30);
  assert.equal(fight.behindBank(archer, target), true);
  assert.equal(fight.behindBank(flyer, target), false);
});

test('water carries lightning on, frost freezes water, and fire melts the ice', () => {
  const fight = skirmish([
    [['coppervane', 0, 12]],
    [['cairnback', 0, 5], ['quernjaw', 3, 5], ['screehorn', 6, 5]],
  ]);
  const [bolt, ...others] = fight.dragons;
  fight.bolt(bolt, others[0], 100, 2);
  assert.equal(others.filter((d) => d.hp < d.full).length, 1, 'dry dragons stop it');
  fight.soak(3, 5, 6, 6, bolt, { flood: true });
  fight.bolt(bolt, others[0], 100, 2);
  assert.equal(others.filter((d) => d.hp < d.full).length, 3);

  const cell = fight.land.index(3, 5);
  assert.ok(fight.isWater(cell));
  fight.freeze(3, 5, 3, 8, bolt);
  assert.ok(!fight.isWater(cell));
  fight.ignite(3, 5, 3, bolt);
  assert.ok(fight.isWater(cell));
  const melt = fight.links.find((link) => link.kind === 'melt');
  assert.ok(melt.depth >= 3, 'water, then frost, then fire');
});

test('fire lifts flyers, keeps the cold off, and will not burn on frozen ground', () => {
  const fight = skirmish([[['charrow', 0, 0, 'guard']], [['cairnback', -25, 20]]]);
  const [flyer] = fight.dragons;
  fight.ignite(flyer.x, flyer.z, 3, flyer);
  for (let i = 0; i < 8; i += 1) fight.step();
  assert.ok(flyer.lift > 0.5);
  fight.open = 1;
  fight.burning.clear();
  fight.burn.fill(0);
  assert.equal(fight.ignite(20, 0, 2, flyer), -1);
});

test('holding the ground wakes the Sleeper for one clan, never for two at once', () => {
  const fight = skirmish([[['kilnhide', 3, 0, 'guard']], [['cairnback', 28, 0, 'watch']]]);
  for (let i = 0; i < 20; i += 1) fight.step();
  assert.equal(fight.holder.id, 0);
  assert.ok(fight.clans[0].hold > 1.5);
  fight.dragons[1].x = 4;
  fight.dragons[1].z = 0;
  const before = fight.clans[0].hold;
  fight.step();
  assert.equal(fight.holder, null);
  assert.equal(fight.clans[0].hold, before);
});

test('the horn works once a fight and can be switched off', () => {
  const teams = [[['kilnhide', 20, 0]], [['cairnback', -20, 0]]];
  const fight = skirmish(teams);
  assert.equal(fight.blowHorn(0, 0, 0), true);
  assert.equal(fight.blowHorn(0, 0, 0), false);
  assert.equal(skirmish(teams, { rules: { ...RULES, horn: false } }).blowHorn(0, 0, 0), false);
});

test('team bonuses count types at two and four, and all three roles', () => {
  const pair = teamBonuses(['kilnhide', 'slagtail', 'lodeward']);
  assert.deepEqual(pair.active, [{ type: 'ember', level: 2 }]);
  assert.equal(pair.fullWing, true);
  const full = teamBonuses(['rimeback', 'hoarfang', 'shardwing', 'palejaw']);
  assert.deepEqual(full.active, [{ type: 'frost', level: 4 }]);
});

test('every power can be used without breaking the fight', () => {
  const random = new Random(1);
  for (const { id } of DRAGONS) {
    const fight = skirmish([[[id, 0, 3], ['fallowmane', 1, 5]], [['cairnback', 0, -1], ['quernjaw', 2, 0]]], { seed: random.int(1e6) });
    fight.dragons[1].hp *= 0.5;
    let used = false;
    for (let i = 0; i < 300 && !fight.over; i += 1) {
      fight.step();
      used ||= fight.events.some((e) => e.kind === 'power' && e.dragon === 0);
    }
    assert.ok(used, `${id} never used its power`);
  }
});
