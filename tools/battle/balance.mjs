/**
 * Plays many matches between computer-made clans and reports what they show.
 *   node tools/battle/balance.mjs [matches=300] [clans=6] [mode=mixed|styles|skill|mono] [horn=1] [json=1]
 */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { Match } from '../../src/battle/rules/match.js';
import { Keeper, playOut } from '../../src/battle/rules/keeper.js';
import { DRAGONS, TYPES, dragonById } from '../../src/battle/rules/dragons.js';
import { mix } from '../../src/battle/rules/exact.js';

const option = (name, fallback) => process.argv.find((a) => a.startsWith(`${name}=`))?.split('=')[1] ?? fallback;
const add = (table, key, values) => {
  const row = (table[key] ??= {});
  for (const [name, value] of Object.entries(values)) row[name] = (row[name] ?? 0) + value;
};

function run({ from, to, clans, mode, horn }) {
  const out = { totals: {}, dragons: {}, bonuses: {}, seats: {}, tail: {}, orders: {}, cards: {}, groups: {}, reactions: {}, depth: {}, cause: {}, rounds: {}, leader: {} };
  const styles = ['guard', 'hunt', 'flank', 'watch'];
  for (let seed = from; seed < to; seed += 1) {
    const groups = [];
    const keepers = [];
    const setups = [];
    for (let i = 0; i < clans; i += 1) {
      const options = { seed: mix(seed, i, 9), skill: 0.7 };
      let include = [];
      let group = 'mixed';
      if (mode === 'styles' && i === 0) options.style = group = styles[seed % 4];
      if (mode === 'skill') group = (options.skill = i % 2 ? 0.1 : 1) === 1 ? 'strong' : 'weak';
      if (mode === 'mono' && i === 0) {
        group = Object.keys(TYPES)[seed % 6];
        options.lineup = include = DRAGONS.filter((d) => d.type === group).map((d) => d.id);
      }
      const keeper = new Keeper(options);
      keepers.push(keeper);
      groups.push(group);
      setups.push({ name: `c${i}`, ...keeper.makeDeck(include) });
    }
    const match = new Match({ seed, clans: setups, rules: { horn } });
    const fielded = clans && setups.map(() => ({}));
    const bonuses = setups.map(() => ({}));
    const cards = setups.map(() => []);
    const orders = setups.map(() => ({}));
    let seconds = 0;
    playOut(match, keepers, (m, fight, results) => {
      seconds += fight.time + m.rules.planTime + m.rules.recapTime;
      add(out.rounds, m.history.length, { fights: 1, dragons: fight.dragons.length, down: fight.dragons.filter((d) => d.down).length, time: fight.time });
      for (const { clan, card, kept } of m.played) if (!kept) cards[clan].push(card);
      for (const d of fight.dragons) {
        fielded[d.clan.id][d.kind.id] = (fielded[d.clan.id][d.kind.id] ?? 0) + 1;
        orders[d.clan.id][d.order] = (orders[d.clan.id][d.order] ?? 0) + 1;
      }
      if (!m.history.at(-1).final) {
        const fires = results.map((r) => r.before);
        const top = Math.max(...fires);
        const low = Math.min(...fires);
        const mean = results.reduce((sum, r) => sum + r.change, 0) / results.length;
        for (const r of results) {
          const side = fight.clanById.get(r.clan);
          for (const { type, level } of side.bonuses.active) add(out.bonuses, `${type}${level}`, { n: 1, change: r.change - mean });
          if (side.bonuses.fullWing) add(out.bonuses, 'fullWing', { n: 1, change: r.change - mean });
          if (!side.bonuses.active.length) add(out.bonuses, 'none', { n: 1, change: r.change - mean });
          const tail = -(side.camp.x * m.lastWind.x + side.camp.z * m.lastWind.z) / Math.sqrt(side.camp.x ** 2 + side.camp.z ** 2);
          add(out.tail, tail > 0.5 ? 'behind' : tail < -0.5 ? 'against' : 'across', { n: 1, change: r.change });
          if (top > low) {
            const kind = r.before === top ? 'warmest' : r.before === low ? 'coldest' : 'between';
            const from = Object.values(side.takenFrom);
            add(out.leader, kind, { n: 1, taken: side.taken / fight.dragons.filter((d) => d.clan === side).length, attackers: from.filter((v) => v > 150).length, change: r.change });
          }
        }
      }
      let chains = 0;
      let crossed = 0;
      for (const link of fight.links) {
        if (['melt', 'steam', 'bridge', 'icebound', 'conduct', 'stubblefire', 'crack', 'updraft', 'fanned', 'runs'].includes(link.kind)) {
          add(out.reactions, link.kind, { n: 1, damage: link.damage });
          chains += link.depth >= 3 ? 1 : 0;
          crossed += link.clans.size > 1 ? 1 : 0;
        }
        add(out.depth, Math.min(link.depth, 6), { n: 1 });
      }
      add(out.totals, 'fights', { n: 1, chains, crossed, anyChain: chains > 0 ? 1 : 0, seconds: fight.time });
      for (const [cause, amount] of Object.entries(fight.damageBy)) add(out.cause, cause, { damage: amount });
    });
    const top = clans / 2;
    match.clans.forEach((clan, i) => {
      const result = { n: 1, top: clan.place <= top ? 1 : 0, win: clan.place === 1 ? 1 : 0, place: clan.place };
      add(out.seats, clan.seat, result);
      add(out.groups, groups[i], result);
      // Each clan counts once, shared between the dragons it fielded: otherwise long survivors weigh more.
      const total = Object.values(fielded[i]).reduce((sum, n) => sum + n, 0);
      for (const id of clan.deck) {
        const times = (fielded[i][id] ?? 0) / total;
        if (times) add(out.dragons, id, { n: times, top: result.top * times, win: result.win * times });
      }
      for (const [order, times] of Object.entries(orders[i])) add(out.orders, order, { n: times / total, top: (result.top * times) / total });
      for (const id of cards[i]) add(out.cards, id, result);
    });
    const early = match.clans.filter((clan) => clan.place > 2 && clan.outRound <= 2).length;
    add(out.totals, 'matches', { n: 1, seconds, rounds: match.history.length, early, lone: match.clans.filter((c) => c.place > 2 && c.outRound < 6).length, first: Math.min(...match.clans.map((c) => (c.place > 2 ? c.outRound : 99))) });
  }
  return out;
}

if (!isMainThread) {
  parentPort.postMessage(run(workerData));
} else {
  const matches = Number(option('matches', 300));
  const setup = { clans: Number(option('clans', 6)), mode: option('mode', 'mixed'), horn: option('horn', '1') === '1' };
  const threads = Math.min(availableParallelism(), matches);
  const started = Date.now();
  const parts = await Promise.all(Array.from({ length: threads }, (_, i) => new Promise((resolve, reject) => {
    const from = 1 + Math.floor((matches * i) / threads);
    const to = 1 + Math.floor((matches * (i + 1)) / threads);
    new Worker(new URL(import.meta.url), { workerData: { from, to, ...setup } }).once('message', resolve).once('error', reject);
  })));
  const all = parts[0];
  for (const part of parts.slice(1)) for (const [name, table] of Object.entries(part)) for (const [key, row] of Object.entries(table)) add(all[name], key, row);

  if (option('json')) {
    console.log(JSON.stringify(all));
    process.exit();
  }

  const percent = (value) => `${(100 * value).toFixed(1)}%`;
  const print = (title, table, columns) => {
    console.log(`\n${title}`);
    for (const [key, row] of Object.entries(table)) console.log(`  ${key.padEnd(13)}${columns(row, key)}`);
  };
  const { matches: m, fights: f } = all.totals;
  console.log(`${m.n} matches, ${setup.clans} clans, ${setup.mode}, horn ${setup.horn ? 'on' : 'off'}, ${((Date.now() - started) / 1000).toFixed(0)} s`);
  console.log(`match ${(m.seconds / m.n / 60).toFixed(1)} min in ${(m.rounds / m.n).toFixed(1)} rounds; fights ${(f.seconds / f.n).toFixed(0)} s; out by round 3: ${(m.early / m.n).toFixed(2)} clans and before the final ${(m.lone / m.n).toFixed(2)}; per fight ${(f.crossed / f.n).toFixed(1)} reactions between clans, ${(f.chains / f.n).toFixed(1)} deep chains, ${percent(f.anyChain / f.n)} of fights have one`);
  const standard = (row) => `top half ${percent(row.top / row.n)}  win ${percent(row.win / row.n)}  n ${Math.round(row.n)}`;
  print('Groups', all.groups, standard);
  print('Camps', all.seats, standard);
  const sorted = Object.fromEntries(Object.entries(all.dragons).sort((a, b) => b[1].top / b[1].n - a[1].top / a[1].n));
  print('Dragons', sorted, (row, id) => `${standard(row)}  ${dragonById[id].type} ${dragonById[id].role}`);
  print('Bonuses (warmth compared with the other clans that round)', all.bonuses, (row) => `${(row.change / row.n).toFixed(1)}  n ${Math.round(row.n)}`);
  print('Orders', all.orders, (row) => `top half ${percent(row.top / row.n)}  n ${Math.round(row.n)}`);
  print('Cards', all.cards, standard);
  print('Wind', all.tail, (row) => `${(row.change / row.n).toFixed(1)}`);
  print('Who gets hit', all.leader, (row) => `damage per dragon ${(row.taken / row.n).toFixed(0)}, attacked by ${(row.attackers / row.n).toFixed(2)} clans, warmth ${(row.change / row.n).toFixed(1)}`);
  print('Rounds', all.rounds, (row) => `yielded ${percent(row.down / row.dragons)}, ${(row.time / row.fights).toFixed(0)} s, reached ${row.fights}`);
  print('Reactions', all.reactions, (row) => `${(row.n / f.n).toFixed(2)} a fight, ${(row.damage / f.n).toFixed(0)} damage`);
  print('Chain length', all.depth, (row) => (row.n / f.n).toFixed(2));
  print('Damage', all.cause, (row) => (row.damage / f.n).toFixed(0));
}
