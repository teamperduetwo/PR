import { Random, clamp, cos, length, sin } from './exact.js';
import { CELL, GROUND, SPRING } from './land.js';
import { dragonById, teamBonuses } from './dragons.js';
import { usePower } from './powers.js';

const TAU = 6.283185307179586;
const NOTHING = [];
const FLY_HEIGHT = 4.5;
const HEAT_LIFT = 3.5;
const LAND_STEP = 5; // land changes once in this many ticks
const THINK_STEP = 5;
const STRIKE = 0.8; // all ordinary attacks: lower means longer fights and more room for the land
const SHIELD_LIMIT = 0.4; // of full health

/**
 * One fight, moved forward with step(). Same options in, same result out.
 *
 * Every lasting change to the land remembers the `link` that made it. When one effect meets
 * another, a new link is added with the old one as its parent, so a chain of reactions can be
 * followed, credited and explained afterwards.
 */
export class Fight {
  /**
   * @param {object} options { land, clans: [{ id, seat, team: [{ id, x, z, order }], buffs }], wind: { x, z },
   *   gust, weather, open, rules, seed, final, trust, seconds, record }
   */
  constructor(options) {
    const { land, clans, wind, rules, seed, open } = options;
    this.land = land;
    this.rules = rules;
    this.random = new Random(seed);
    this.wind = wind;
    this.gust = options.gust ?? 1; // wind strength
    this.weather = options.weather ?? null;
    this.final = Boolean(options.final);
    this.record = options.record ?? true;
    this.startOpen = open;
    this.open = open;
    this.tick = 0;
    this.time = 0;
    this.seconds = options.seconds ?? rules.fightTime;
    this.over = false;
    this.events = []; // what happened during the last step, for whoever draws or tells the fight
    this.links = [];
    this.damageBy = {}; // cause: damage, for balance runs

    const count = land.ground.length;
    this.burn = new Float32Array(count);
    this.fireLink = new Int32Array(count).fill(-1);
    this.water = new Float32Array(count); // seconds of flood left
    this.wet = new Float32Array(count);
    this.wetLink = new Int32Array(count).fill(-1);
    this.ice = new Float32Array(count);
    this.iceLink = new Int32Array(count).fill(-1);
    this.mist = new Float32Array(count);
    this.wheatLink = new Int32Array(count).fill(-1);
    this.bare = new Uint8Array(count); // cells under a furrow
    this.burning = new Set();
    this.changing = new Set(); // cells with water, ice, wetness or mist to run down
    this.furrows = [];

    this.clans = clans.map((clan) => {
      const bonuses = teamBonuses(clan.team.map((entry) => entry.id));
      const level = Object.fromEntries(bonuses.active.map(({ type, level: at }) => [type, at]));
      return {
        id: clan.id, seat: clan.seat, buffs: clan.buffs ?? {}, bonuses, level,
        camp: land.camp(clan.seat, open),
        hold: 0, trust: options.trust?.[clan.id] ?? 0, breaths: 0,
        beaten: {}, dealt: 0, taken: 0, takenFrom: {}, healed: 0, horn: null, hornUsed: false,
      };
    });
    this.clanById = new Map(this.clans.map((clan) => [clan.id, clan]));

    this.dragons = [];
    this.yields = [];
    for (const clan of clans) for (const entry of clan.team) this.#addDragon(this.clanById.get(clan.id), entry);
    this.#applyWeather();
  }

  #addDragon(clan, { id, x, z, order }) {
    const kind = dragonById[id];
    const full = clan.bonuses.fullWing ? 1.06 : 1;
    const hp = kind.hp * full;
    const stone = clan.level.stone === 4 ? 0.2 : clan.level.stone ? 0.08 : 0;
    this.dragons.push({
      index: this.dragons.length, kind, clan, order, x, z,
      vx: 0, vz: 0, faceX: -x, faceZ: -z,
      hp, full: hp, might: full, shield: hp * (stone + (clan.buffs.shield ?? 0)),
      down: false, target: null, attackIn: this.random.range(0.2, 0.9),
      powerIn: kind.power.cooldown * this.random.range(0.3, 0.5),
      wet: 0, wetLink: -1, chill: 0, stun: 0, iceSafe: 0, root: 0, fast: clan.buffs.fast ?? 0,
      lift: 0, taunt: null, tauntTime: 0, tauntGuard: 0, ambush: 0, arrived: false, stored: 0,
      side: this.random.next() < 0.5 ? -1 : 1,
      wounds: {}, dealt: 0, healed: 0, reached: 0,
    });
  }

  #applyWeather() {
    const { land, weather } = this;
    const by = weather?.by ?? null;
    if (weather?.id === 'meltwater') {
      const link = this.link('soak', by);
      for (let i = 0; i < land.ground.length; i += 1) {
        if (land.wheat[i] <= 0) continue;
        this.wet[i] = 15;
        this.wetLink[i] = link;
        this.changing.add(i);
      }
    }
    if (weather?.id === 'hardfrost') {
      const link = this.link('frost', by);
      for (let i = 0; i < land.ground.length; i += 1) if (land.ground[i] === GROUND.water) this.#freezeCell(i, 999, link);
    }
    if (weather?.id === 'whiteout') this.spreadMist(0, 0, 17, 15);
    for (const clan of this.clans) {
      if (clan.buffs.furrows) {
        const away = length(clan.camp.x, clan.camp.z);
        const dx = -clan.camp.x / away;
        const dz = -clan.camp.z / away;
        for (const side of [-1, 0, 1]) this.plough(clan.camp.x + dx * 6 + dz * side * 6, clan.camp.z + dz * 6 - dx * side * 6, dx, dz, 4, clan, 999);
      }
    }
  }

  // --- Telling what happened ---------------------------------------------------------------

  emit(kind, data) {
    if (this.record) this.events.push({ kind, time: this.time, ...data });
  }

  /** Notes an effect or reaction. `by` is a dragon or a clan. Returns its number. */
  link(kind, by, parent = -1, other = -1) {
    const dragon = by?.kind ? by : null;
    const clan = dragon ? dragon.clan : by;
    const before = this.links[parent];
    const also = this.links[other];
    const entry = {
      number: this.links.length, kind, time: this.time,
      dragon: dragon?.index ?? -1, clan: clan?.id ?? -1,
      parent, other,
      depth: 1 + Math.max(before?.depth ?? 0, also?.depth ?? 0),
      clans: new Set([...(before?.clans ?? []), ...(also?.clans ?? [])]),
      damage: 0, victims: new Set(),
    };
    if (clan) entry.clans.add(clan.id);
    this.links.push(entry);
    return entry.number;
  }

  react(kind, by, parent, other, x, z) {
    const number = this.link(kind, by, parent, other);
    this.emit('reaction', { name: kind, x, z, link: number });
    return number;
  }

  // --- Reading the land --------------------------------------------------------------------

  isWater(cell) {
    return this.ice[cell] <= 0 && (this.land.ground[cell] === GROUND.water || this.water[cell] > 0);
  }

  inTallWheat(dragon) {
    return this.land.wheat[this.land.index(dragon.x, dragon.z)] > 0.5;
  }

  heightOf(dragon) {
    const ground = this.land.heightAt(dragon.x, dragon.z);
    return dragon.kind.fly ? ground + FLY_HEIGHT + dragon.lift * HEAT_LIFT : ground;
  }

  /** Is there a furrow's bank between a shooter and a walker? Flyers see over it. */
  behindBank(from, to) {
    if (from.kind.fly || to.kind.fly || !this.furrows.length) return false;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const square = dx * dx + dz * dz || 1;
    for (const furrow of this.furrows) {
      for (const point of furrow.points) {
        const t = clamp(((point.x - from.x) * dx + (point.z - from.z) * dz) / square, 0, 1);
        if (length(from.x + dx * t - point.x, from.z + dz * t - point.z) < 0.9) return true;
      }
    }
    return false;
  }

  enemiesNear(dragon, x, z, radius) {
    return this.dragons.filter((d) => !d.down && d.clan !== dragon.clan && length(d.x - x, d.z - z) <= radius);
  }

  alliesNear(dragon, x, z, radius) {
    return this.dragons.filter((d) => !d.down && d.clan === dragon.clan && length(d.x - x, d.z - z) <= radius);
  }

  /** Ground the cold has taken. Nothing burns there. */
  #frozen(cell) {
    const { x, z } = this.land.centre(cell);
    return length(x, z) > this.open + 1;
  }

  // --- Changing the land -------------------------------------------------------------------

  ignite(x, z, radius, by, parent = -1) {
    let link = -1;
    this.land.around(x, z, radius, (cell) => {
      if (this.ice[cell] > 0 || this.isWater(cell) || this.wet[cell] > 0) {
        this.#heatWetCell(cell, by, link);
        return;
      }
      if (this.bare[cell] || this.#frozen(cell)) return;
      if (link < 0) link = this.link('fire', by, parent);
      this.#burnCell(cell, 3, link);
    });
    return link;
  }

  /** Fire on ice melts it; fire on water or soaked ground turns to mist. */
  #heatWetCell(cell, by, parent) {
    const { x, z } = this.land.centre(cell);
    if (this.ice[cell] > 0) {
      const made = this.iceLink[cell];
      this.ice[cell] = 0;
      this.wet[cell] = Math.max(this.wet[cell], 6);
      const melt = this.#once('melt', by, parent, made, x, z);
      this.wetLink[cell] = melt;
    } else {
      this.mist[cell] = Math.max(this.mist[cell], 4);
      this.#once('steam', by, parent, this.wetLink[cell], x, z);
    }
    this.changing.add(cell);
  }

  /** The same meeting of two effects touches many cells; it counts and shows once. */
  #once(kind, by, parent, other, x, z) {
    for (let i = this.links.length - 1; i >= Math.max(0, this.links.length - 24); i -= 1) {
      const link = this.links[i];
      if (link.kind === kind && link.parent === parent && link.other === other && this.time - link.time < 6) return i;
    }
    return this.react(kind, by, parent, other, x, z);
  }

  #burnCell(cell, seconds, link) {
    const grown = this.wheatLink[cell];
    if (grown >= 0 && this.land.wheat[cell] > 0.3) {
      const { x, z } = this.land.centre(cell);
      link = this.#once('stubblefire', this.dragons[this.links[link].dragon] ?? this.clanById.get(this.links[link].clan), link, grown, x, z);
      this.wheatLink[cell] = -1;
    }
    this.burn[cell] = Math.max(this.burn[cell], this.land.wheat[cell] > 0.3 ? seconds + 2 : seconds);
    this.fireLink[cell] = link;
    this.burning.add(cell);
  }

  soak(x, z, radius, seconds, by, { flood = false, parent = -1 } = {}) {
    let link = -1;
    this.land.around(x, z, radius, (cell) => {
      if (link < 0) link = this.link(flood ? 'flood' : 'soak', by, parent);
      if (this.burn[cell] > 0) {
        const at = this.land.centre(cell);
        this.burn[cell] = 0;
        this.mist[cell] = 5;
        this.#once('steam', by, link, this.fireLink[cell], at.x, at.z);
      }
      if (flood) this.#flood(cell, seconds, link);
      else {
        this.wet[cell] = Math.max(this.wet[cell], seconds);
        this.wetLink[cell] = link;
      }
      this.changing.add(cell);
    });
    for (const dragon of this.dragons) {
      if (!dragon.down && length(dragon.x - x, dragon.z - z) <= radius) this.wetten(dragon, link);
    }
    return link;
  }

  #flood(cell, seconds, link) {
    if (this.bare[cell] && this.water[cell] <= 0) {
      const furrow = this.furrows.find((entry) => entry.cells.has(cell));
      if (furrow && !furrow.running) {
        furrow.running = true;
        const { x, z } = this.land.centre(cell);
        const by = this.dragons[this.links[link].dragon] ?? this.clanById.get(this.links[link].clan);
        const run = this.react('runs', by, link, -1, x, z);
        for (const next of furrow.cells) this.#flood(next, seconds, run);
        furrow.running = false;
      }
    }
    this.water[cell] = Math.max(this.water[cell], seconds);
    this.wet[cell] = Math.max(this.wet[cell], seconds);
    this.wetLink[cell] = link;
    this.changing.add(cell);
  }

  wetten(dragon, link) {
    dragon.wet = Math.max(dragon.wet, 4);
    dragon.wetLink = link;
  }

  /** Brings the frost line forward in a patch. Water turns to ice, and nothing burns there. */
  freeze(x, z, radius, seconds, by, parent = -1) {
    const link = this.link('frost', by, parent);
    this.land.around(x, z, radius, (cell) => {
      if (this.isWater(cell)) {
        const at = this.land.centre(cell);
        this.#freezeCell(cell, seconds, this.#once('bridge', by, link, this.wetLink[cell], at.x, at.z));
        return;
      }
      if (this.burn[cell] > 0) this.burn[cell] = 0;
      this.#freezeCell(cell, seconds, link);
    });
    return link;
  }

  #freezeCell(cell, seconds, link) {
    this.ice[cell] = Math.max(this.ice[cell], seconds);
    this.iceLink[cell] = link;
    this.changing.add(cell);
  }

  /** Breaks ice: whoever stands there falls in, soaked and slowed. */
  crackIce(x, z, radius, by) {
    let made = -1;
    let broke = false;
    this.land.around(x, z, radius, (cell) => {
      if (this.ice[cell] <= 0 || (this.water[cell] <= 0 && this.land.ground[cell] !== GROUND.water)) return;
      broke = true;
      made = Math.max(made, this.iceLink[cell]);
      this.ice[cell] = 0;
    });
    if (!broke) return;
    const link = this.react('crack', by, -1, made, x, z);
    for (const enemy of this.enemiesNear(by, x, z, radius)) {
      if (enemy.kind.fly) continue;
      this.wetten(enemy, link);
      this.chill(enemy, 2, by);
      this.hurt(enemy, 70, by, 'crack', link);
    }
  }

  grow(x, z, radius, by) {
    const link = this.link('grow', by);
    this.land.around(x, z, radius, (cell) => {
      if (this.land.ground[cell] === GROUND.water || this.burn[cell] > 0 || this.bare[cell] || this.ice[cell] > 0 || this.#frozen(cell)) return;
      this.land.wheat[cell] = 1;
      this.wheatLink[cell] = link;
    });
    this.emit('grow', { x, z, radius });
    return link;
  }

  /** Swings the wind partway toward a direction, for everyone. */
  bendWind(dx, dz) {
    const x = this.wind.x + dx * 0.8;
    const z = this.wind.z + dz * 0.8;
    const size = length(x, z);
    if (size > 0.1) this.wind = { x: x / size, z: z / size };
  }

  spreadMist(x, z, radius, seconds) {
    this.land.around(x, z, radius, (cell) => {
      this.mist[cell] = Math.max(this.mist[cell], seconds);
      this.changing.add(cell);
    });
  }

  /**
   * Ploughs a furrow across the direction (dx, dz). Ground fire can't cross the bare earth, its
   * bank is low cover, walkers climb it slowly, and water runs along its whole length.
   */
  plough(x, z, dx, dz, width, clan, seconds) {
    const furrow = { x, z, dx, dz, width, clan: clan.id, until: this.time + (clan.level.stone === 4 ? 999 : seconds), points: [], cells: new Set() };
    for (let along = -width / 2; along <= width / 2 + 0.01; along += 1) {
      const point = { x: x + dz * along, z: z - dx * along };
      furrow.points.push(point);
      this.land.around(point.x, point.z, 1, (cell) => furrow.cells.add(cell));
    }
    for (const cell of furrow.cells) {
      this.burn[cell] = 0;
      this.bare[cell] += 1;
      this.land.wheat[cell] = 0;
    }
    this.furrows.push(furrow);
    this.emit('furrow', { x, z });
  }

  #closeOldFurrows() {
    if (!this.furrows.some((furrow) => furrow.until <= this.time)) return;
    this.furrows = this.furrows.filter((furrow) => {
      if (furrow.until > this.time) return true;
      for (const cell of furrow.cells) this.bare[cell] -= 1;
      return false;
    });
  }

  // --- Hurting and helping -----------------------------------------------------------------

  /** `cause` says how it was hurt; `link` connects it to a chain on the land. */
  hurt(target, amount, by, cause, link = -1) {
    if (target.down || amount <= 0) return;
    const clan = by?.kind ? by.clan : by;
    if (target.clan.level.meadow === 4 && this.inTallWheat(target)) amount *= 0.75;
    if (target.tauntGuard > 0) amount *= 0.65;
    if ((target.clan === this.holder || target.order === 'guard') && length(target.x, target.z) < this.rules.sleeperRadius) amount *= 1 - this.rules.holdShelter;
    if (target.order === 'flank') amount *= 1.08;
    if (clan?.level?.frost === 4 && target.chill > 0) amount *= 1.06;
    const blocked = Math.min(target.shield, amount);
    target.shield -= blocked;
    target.hp -= amount - blocked;
    target.stored += amount;
    target.clan.taken += amount;
    if (clan && clan !== target.clan) {
      clan.dealt += amount;
      target.wounds[clan.id] = (target.wounds[clan.id] ?? 0) + amount;
      target.clan.takenFrom[clan.id] = (target.clan.takenFrom[clan.id] ?? 0) + amount;
      if (by.kind) by.dealt += amount;
    }
    this.damageBy[cause] = (this.damageBy[cause] ?? 0) + amount;
    if (link >= 0) {
      const entry = this.links[link];
      entry.damage += amount;
      entry.victims.add(target.index);
    }
    target.lastHurt = { cause, by: by?.kind ? by.index : -1, clan: clan?.id ?? -1, link };
    if (target.hp <= 0) this.#yield(target);
  }

  #yield(target) {
    target.down = true;
    target.hp = 0;
    let best = null;
    for (const [id, amount] of Object.entries(target.wounds)) {
      if (!best || amount > best.amount) best = { id: Number(id), amount };
    }
    if (best) {
      const { beaten } = this.clanById.get(best.id);
      beaten[target.clan.id] = (beaten[target.clan.id] ?? 0) + 1;
    }
    target.beatenBy = best?.id ?? -1;
    this.yields.push({ dragon: target.index, time: this.time, by: target.beatenBy, ...target.lastHurt });
    this.emit('yield', { dragon: target.index, by: target.beatenBy, last: target.lastHurt });
  }

  heal(target, amount, by) {
    if (target.down) return;
    const healed = Math.min(amount, target.full - target.hp);
    target.hp += healed;
    if (by) {
      by.healed += healed;
      by.clan.healed += healed;
    }
  }

  shield(target, amount) {
    target.shield = Math.min(target.full * SHIELD_LIMIT, target.shield + amount);
  }

  chill(target, seconds, by, link = -1) {
    const longer = by.clan.level.frost ? 1.33 : 1;
    if (target.wet > 0 && target.iceSafe <= 0) {
      this.react('icebound', by, link, target.wetLink, target.x, target.z);
      target.stun = Math.max(target.stun, 1.4);
      target.iceSafe = 8; // so nobody is frozen over and over
      target.wet = 0;
    }
    target.chill = Math.max(target.chill, seconds * longer);
  }

  push(target, dx, dz, distance) {
    const size = length(dx, dz) || 1;
    const share = target.kind.role === 'guard' ? 0.5 : 1;
    this.#moveTo(target, target.x + (dx / size) * distance * share, target.z + (dz / size) * distance * share);
  }

  /** Lightning. It jumps to soaked dragons nearby, friend or foe, and spares its own clan. */
  bolt(by, target, amount, jumps, { clan = by?.clan, parent = -1 } = {}) {
    const struck = new Set();
    let at = target;
    let from = by;
    let link = this.link('bolt', by ?? clan, parent);
    const reach = 7;
    const extra = clan?.level.storm ? 1 : 0;
    for (let left = jumps + extra; at; left -= 1) {
      struck.add(at);
      const soaked = at.wet > 0;
      this.emit('bolt', { from: from ? { x: from.x, z: from.z, y: this.heightOf(from) } : null, to: at.index });
      if (soaked) link = this.react('conduct', by ?? clan, link, at.wetLink, at.x, at.z);
      this.hurt(at, amount * (soaked ? 1.35 : 1), by ?? clan, 'lightning', link);
      if (left <= 0) break;
      from = at;
      let next = null;
      let nearest = reach;
      for (const other of this.dragons) {
        if (other.down || struck.has(other) || other.clan === clan) continue;
        if (other.wet <= 0 && clan?.level.storm !== 4) continue;
        const away = length(other.x - from.x, other.z - from.z);
        if (away < nearest) {
          nearest = away;
          next = other;
        }
      }
      at = next;
      amount *= at?.wet > 0 ? 0.85 : 0.45;
    }
  }

  /** How much harder a hit lands because of wind, height, heat and surprise. */
  advantage(by, target) {
    let factor = by.might;
    const dx = target.x - by.x;
    const dz = target.z - by.z;
    const away = length(dx, dz) || 1;
    if (by.kind.fly) {
      factor *= 1 + 0.15 * this.gust * ((dx * this.wind.x + dz * this.wind.z) / away);
      if (by.lift > 0.5) factor *= 1.25;
    } else if (!target.kind.fly) {
      const drop = this.land.heightAt(by.x, by.z) - this.land.heightAt(target.x, target.z);
      if (drop > 1) factor *= 1.15;
    }
    if (by.ambush > 0) factor *= 1.1;
    if (by.clan.horn) factor *= 1.15;
    if (by.wet > 0 && target.clan.level.tide === 4) factor *= 0.88;
    return factor;
  }

  #attack(by, target) {
    const { kind } = by;
    let amount = kind.damage * kind.every * STRIKE * this.advantage(by, target);
    if (this.mist[this.land.index(target.x, target.z)] > 0 && kind.range > 4) amount *= 0.6;
    if (kind.range > 4 && this.behindBank(by, target)) amount *= 0.55;
    this.emit('attack', { from: by.index, to: target.index, ranged: kind.range > 4 });
    if (kind.type === 'frost' && kind.role !== 'guard') this.chill(target, 1.2, by);
    if (kind.type === 'tide') this.wetten(target, this.link('soak', by));
    if (kind.type === 'storm' && target.wet > 0) {
      const link = this.#once('conduct', by, -1, target.wetLink, target.x, target.z);
      this.hurt(target, amount * 0.3, by, 'lightning', link);
    }
    this.hurt(target, amount, by, 'strike');
  }

  // --- The horn: one clan ability in each fight ----------------------------------------------

  /** Calls the whole team to a place: faster, stronger and shielded for a few seconds. */
  blowHorn(clanId, x, z) {
    const clan = this.clanById.get(clanId);
    if (!this.rules.horn || this.over || !clan || clan.hornUsed) return false;
    clan.hornUsed = true;
    const away = length(x, z);
    const most = Math.min(1, (this.open - 1) / (away || 1));
    clan.horn = { x: x * most, z: z * most, until: this.time + this.rules.hornTime };
    for (const dragon of this.dragons) {
      if (!dragon.down && dragon.clan === clan) this.shield(dragon, dragon.full * 0.08);
    }
    this.emit('horn', { clan: clanId, x: clan.horn.x, z: clan.horn.z });
    return true;
  }

  // --- Time --------------------------------------------------------------------------------

  step() {
    if (this.over) return;
    const dt = this.rules.tick;
    this.events.length = 0;
    this.tick += 1;
    this.time = this.tick * dt;
    if (this.weather?.id !== 'thaw') this.open -= this.rules.creep * dt;
    for (const clan of this.clans) if (clan.horn && this.time > clan.horn.until) clan.horn = null;

    if (this.tick % LAND_STEP === 0) this.#stepLand(LAND_STEP * dt);
    this.#closeOldFurrows();
    // The first to move changes every step, and so does the direction, so no camp is favoured.
    const count = this.dragons.length;
    const way = this.tick % 2 ? 1 : count - 1;
    for (let i = 0; i < count; i += 1) {
      const dragon = this.dragons[(this.tick * 5 + i * way) % count];
      if (!dragon.down) this.#stepDragon(dragon, dt);
    }
    if (this.weather?.id === 'thunderhead' && this.tick % 40 === 0) this.#thunder();
    this.#stepSleeper(dt);

    const standing = this.clans.filter((clan) => this.dragons.some((d) => !d.down && d.clan === clan));
    if (this.final) {
      const woken = this.clans.find((clan) => clan.trust >= this.rules.finalTrust);
      if (woken || standing.length <= 1) this.#finish(woken ?? standing[0] ?? null);
    } else if (standing.length === 0) this.#finish(null);
    else if (standing.length === 1 && (standing[0].holdAlone ?? 0) > 5) this.#finish(standing[0]);
    if (!this.over && this.time >= this.seconds) this.#finish(null);
  }

  #finish(winner) {
    this.over = true;
    this.winner = winner?.id ?? -1;
  }

  #thunder() {
    const open = this.dragons.filter((d) => !d.down);
    if (!open.length) return;
    let best = null;
    let most = -1;
    for (const dragon of open) {
      const draw = this.heightOf(dragon) + (dragon.wet > 0 ? 6 : 0) + this.random.range(0, 5);
      if (draw > most) {
        most = draw;
        best = dragon;
      }
    }
    this.bolt(null, best, 130, 1, { clan: null });
  }

  #stepLand(dt) {
    const { land } = this;
    for (const cell of [...this.changing]) {
      this.water[cell] = Math.max(0, this.water[cell] - dt);
      this.wet[cell] = Math.max(0, this.wet[cell] - dt);
      this.mist[cell] = Math.max(0, this.mist[cell] - dt);
      this.ice[cell] = Math.max(0, this.ice[cell] - dt);
      if (this.water[cell] > 0 && this.ice[cell] <= 0 && this.#frozen(cell)) this.#freezeCell(cell, 6, this.link('frost', null, this.wetLink[cell]));
      if (this.wet[cell] <= 0) this.wetLink[cell] = -1;
      if (this.ice[cell] <= 0) this.iceLink[cell] = -1;
      if (this.water[cell] + this.wet[cell] + this.mist[cell] + this.ice[cell] <= 0) this.changing.delete(cell);
    }
    const dry = this.weather?.id === 'dryspell' ? 2 : 1;
    const { x: wx, z: wz } = this.wind;
    for (const cell of [...this.burning]) {
      if (this.burn[cell] <= 0) {
        this.burning.delete(cell);
        this.fireLink[cell] = -1;
        continue;
      }
      this.burn[cell] -= dt;
      const link = this.fireLink[cell];
      if (land.wheat[cell] > 0 && this.burn[cell] <= 0.5) land.wheat[cell] = 0;
      for (let row = -1; row <= 1; row += 1) {
        for (let column = -1; column <= 1; column += 1) {
          if (!row && !column) continue;
          const next = cell + row * land.size + column;
          if (next < 0 || next >= land.wheat.length || this.burn[next] > 0 || this.bare[next]) continue;
          if (land.wheat[next] <= 0.3) continue;
          const along = (column * wx + row * wz) / length(column, row);
          const chance = clamp((0.16 + 0.26 * along * this.gust) * dry, 0.015, 0.8);
          if (this.random.next() > chance) continue;
          if (this.wet[next] > 0 || this.ice[next] > 0 || this.#frozen(next)) continue;
          this.#burnCell(next, 3, link);
        }
      }
    }
  }

  #stepSleeper(dt) {
    const counts = new Map();
    for (const dragon of this.dragons) {
      if (dragon.down || length(dragon.x, dragon.z) > this.rules.sleeperRadius) continue;
      counts.set(dragon.clan, (counts.get(dragon.clan) ?? 0) + 1);
    }
    let holder = null;
    let most = 0;
    for (const [clan, count] of counts) {
      if (count > most) {
        most = count;
        holder = clan;
      } else if (count === most) holder = null;
    }
    this.holder = holder;
    this.contested = !holder && counts.size > 1;
    if (!holder) return;
    holder.hold += dt;
    holder.trust += dt;
    holder.holdAlone = (holder.holdAlone ?? 0) + dt;
    if (holder.hold >= (holder.breaths + 1) * this.rules.breathAfter) {
      holder.breaths += 1;
      this.emit('breath', { clan: holder.id });
      for (const dragon of this.dragons) {
        const away = length(dragon.x, dragon.z);
        if (dragon.down || away > 10) continue;
        if (dragon.clan === holder) this.heal(dragon, dragon.full * 0.15, null);
        else this.push(dragon, dragon.x || 1, dragon.z, 5);
      }
      this.land.around(0, 0, SPRING.outer + 1, (cell) => { this.ice[cell] = 0; });
      // Its breath drives the cold back and turns the wind to blow from the holder's side.
      this.open = Math.min(this.startOpen, this.open + this.rules.breathThaw);
      const away = length(holder.camp.x, holder.camp.z);
      this.wind = { x: -holder.camp.x / away, z: -holder.camp.z / away };
    }
  }

  // --- One dragon --------------------------------------------------------------------------

  #stepDragon(dragon, dt) {
    const { kind, clan } = dragon;
    for (const name of ['wet', 'chill', 'stun', 'iceSafe', 'root', 'fast', 'ambush', 'tauntTime', 'tauntGuard']) {
      if (dragon[name] > 0) dragon[name] -= dt;
    }
    this.#standOnLand(dragon, dt);
    if (dragon.down) return;
    dragon.attackIn -= dt;
    dragon.powerIn -= dt;
    dragon.vx = dragon.vz = 0;
    if (dragon.stun > 0) return;

    if (!dragon.target || dragon.target.down || (this.tick + dragon.index) % THINK_STEP === 0) this.#chooseTarget(dragon);
    const { target } = dragon;
    const away = target ? length(target.x - dragon.x, target.z - dragon.z) : Infinity;

    if (target && dragon.powerIn <= 0 && away <= kind.power.reach && usePower(this, dragon, target)) {
      dragon.powerIn = kind.power.cooldown;
      this.emit('power', { dragon: dragon.index, name: kind.power.name, x: target.x, z: target.z });
      return;
    }
    if (target && away <= kind.range) {
      dragon.faceX = target.x - dragon.x;
      dragon.faceZ = target.z - dragon.z;
      if (dragon.attackIn <= 0) {
        dragon.attackIn = kind.every;
        this.#attack(dragon, target);
      }
      if (!clan.horn && (kind.range < 4 || !this.#crowded(dragon))) {
        this.#separate(dragon, dt);
        return;
      }
    }
    this.#move(dragon, dt);
  }

  #standOnLand(dragon, dt) {
    const { kind, clan } = dragon;
    const cell = this.land.index(dragon.x, dragon.z);
    if (length(dragon.x, dragon.z) > this.open && !this.#fireNear(dragon)) {
      this.hurt(dragon, dragon.full * this.rules.coldDamage * dt, null, 'cold');
    }

    let hot = this.burn[cell] > 0 ? this.fireLink[cell] : -1;
    if (kind.fly) {
      // Rising heat reaches a little beyond the flames, and it lifts anyone.
      if (hot < 0) this.land.around(dragon.x, dragon.z, 2, (near) => { if (this.burn[near] > 0) hot = this.fireLink[near]; });
      const before = dragon.lift;
      dragon.lift = clamp(dragon.lift + (hot >= 0 ? 2 : -0.5) * dt, 0, 1);
      if (hot >= 0 && before <= 0.5 && dragon.lift > 0.5) this.react('updraft', dragon, hot, -1, dragon.x, dragon.z);
    } else if (hot >= 0) {
      const fire = this.links[hot];
      const by = this.dragons[fire.dragon] ?? this.clanById.get(fire.clan);
      const own = fire.clan === clan.id;
      const hotter = this.clanById.get(fire.clan)?.level.ember ? 1.8 : 1;
      const skin = kind.type === 'ember' ? 0.25 : own ? 0.4 : 1;
      this.hurt(dragon, 62 * hotter * skin * dt, by, 'fire', hot);
    }
    if (hot >= 0 && clan.level.ember === 4) this.heal(dragon, dragon.full * 0.03 * dt, dragon);

    if (!kind.fly && this.ice[cell] <= 0 && (this.isWater(cell) || this.wet[cell] > 0)) this.wetten(dragon, this.wetLink[cell]);
    const frost = this.links[this.ice[cell] > 0 ? this.iceLink[cell] : -1];
    if (!kind.fly && frost && frost.clan !== clan.id && frost.clan >= 0 && kind.type !== 'frost') dragon.chill = Math.max(dragon.chill, 0.3);
    if (clan.level.tide && (this.isWater(cell) || this.wet[cell] > 0)) this.heal(dragon, dragon.full * 0.015 * dt, dragon);
    if (clan.level.meadow && this.land.wheat[cell] > 0.5) this.heal(dragon, dragon.full * 0.05 * dt, dragon);
  }

  /** Anything burning nearby keeps the cold off. */
  #fireNear(dragon) {
    let near = false;
    this.land.around(dragon.x, dragon.z, 3, (cell) => { near ||= this.burn[cell] > 0; });
    return near;
  }

  #hidden(dragon, other) {
    const cell = this.land.index(other.x, other.z);
    const cover = this.mist[cell] > 0 || (!other.kind.fly && this.land.wheat[cell] > 0.5);
    return cover && length(other.x - dragon.x, other.z - dragon.z) > 9;
  }

  #chooseTarget(dragon) {
    if (dragon.tauntTime > 0 && !dragon.taunt.down) {
      dragon.target = dragon.taunt;
      return;
    }
    const { kind, clan } = dragon;
    const friends = dragon.order === 'watch' ? this.#teamCentre(dragon) : null;
    // With nobody left to watch over, a dragon hunts.
    const order = dragon.order === 'watch' && !friends ? 'hunt' : dragon.order;
    if (order === 'flank' && !dragon.arrived && !clan.horn) {
      const close = this.#nearest(dragon, 3.5);
      dragon.target = close;
      return;
    }
    let best = null;
    let bestScore = Infinity;
    for (const other of this.dragons) {
      if (other.down || other.clan === clan || this.#hidden(dragon, other)) continue;
      const away = length(other.x - dragon.x, other.z - dragon.z);
      let score = away + (other.hp / other.full) * 2;
      if (other === dragon.target) score -= 1.5;
      if (order === 'guard' && length(other.x, other.z) > 10 && away > kind.range + 1) continue;
      if (order === 'watch' && away > kind.range + 2 && length(other.x - friends.x, other.z - friends.z) > 9) continue;
      if (order === 'flank') score = away + other.full / 420;
      if (clan.horn && length(other.x - clan.horn.x, other.z - clan.horn.z) < 7) score -= 8;
      if (score < bestScore) {
        bestScore = score;
        best = other;
      }
    }
    dragon.target = best;
  }

  #nearest(dragon, within) {
    let best = null;
    for (const other of this.dragons) {
      if (other.down || other.clan === dragon.clan) continue;
      const away = length(other.x - dragon.x, other.z - dragon.z);
      if (away < within) {
        within = away;
        best = other;
      }
    }
    return best;
  }

  /** Where the friends this dragon escorts are. Watchers don't follow each other. */
  #teamCentre(dragon) {
    let x = 0;
    let z = 0;
    let count = 0;
    for (const other of this.dragons) {
      if (other.down || other.clan !== dragon.clan || other.order === 'watch') continue;
      x += other.x;
      z += other.z;
      count += 1;
    }
    return count ? { x: x / count, z: z / count } : null;
  }

  /** Shooters step back when someone reaches them. */
  #crowded(dragon) {
    return this.#nearest(dragon, 2.6) !== null && dragon.chill <= 0;
  }

  /** Where a dragon wants to go: { x, z }, or null to stay. */
  #goal(dragon) {
    const { order, clan, kind, target } = dragon;
    if (clan.horn && length(clan.horn.x - dragon.x, clan.horn.z - dragon.z) > 3.5) return clan.horn;

    if (kind.range >= 4 && target) {
      const away = length(target.x - dragon.x, target.z - dragon.z);
      if (away < 2.6) return { x: dragon.x * 2 - target.x, z: dragon.z * 2 - target.z };
    }
    if (order === 'guard') {
      if (target) return target;
      const angle = this.land.campAngle(clan.seat) + (dragon.index % 4) * 0.5 - 0.75;
      const post = { x: sin(angle) * 4.6, z: cos(angle) * 4.6 };
      return length(post.x - dragon.x, post.z - dragon.z) > 1 ? post : null;
    }
    if (order === 'flank' && !dragon.arrived) {
      // Along the edge of the open ground to a neighbour's side, then in.
      const angle = this.land.campAngle(clan.seat) + dragon.side * (TAU / this.land.clans) * 0.6;
      const at = this.open * 0.66;
      const post = { x: sin(angle) * at, z: cos(angle) * at };
      if (length(post.x - dragon.x, post.z - dragon.z) < 3 || this.time > 6) {
        dragon.arrived = true;
        dragon.ambush = 3;
        this.#chooseTarget(dragon);
        return dragon.target;
      }
      return post;
    }
    const centre = order === 'watch' ? this.#teamCentre(dragon) : null;
    if (centre) {
      if (kind.fly) {
        const angle = this.time * 0.9 + dragon.index * 2;
        return { x: centre.x + sin(angle) * 4, z: centre.z + cos(angle) * 4 };
      }
      if (target) return target;
      const knoll = this.#knollNear(centre);
      const post = knoll ?? centre;
      return length(post.x - dragon.x, post.z - dragon.z) > 1.5 ? post : null;
    }
    return target ?? { x: 0, z: 0 };
  }

  #knollNear(point) {
    let best = null;
    let nearest = 9;
    for (const knoll of this.land.knolls) {
      if (length(knoll.x, knoll.z) > this.open - 2) continue;
      const away = length(knoll.x - point.x, knoll.z - point.z);
      if (away < nearest) {
        nearest = away;
        best = knoll;
      }
    }
    return best;
  }

  #speed(dragon) {
    const { kind, clan } = dragon;
    if (dragon.root > 0) return 0;
    const cell = this.land.index(dragon.x, dragon.z);
    let speed = kind.speed;
    if (!kind.fly) {
      if (this.bare[cell]) speed *= 0.65;
      if (this.isWater(cell)) speed *= kind.type === 'tide' ? 1.15 : 0.55;
      else if (this.ice[cell] > 0) speed *= kind.type === 'frost' || this.links[this.iceLink[cell]]?.clan === clan.id ? 1.35 : 1;
    } else speed *= 1 + 0.12 * this.gust * ((dragon.faceX * this.wind.x + dragon.faceZ * this.wind.z) / (length(dragon.faceX, dragon.faceZ) || 1));
    if (dragon.chill > 0) speed *= 0.65;
    if (dragon.fast > 0) speed *= 1.4;
    if (clan.horn) speed *= 1.35;
    return speed;
  }

  #move(dragon, dt) {
    const goal = this.#goal(dragon);
    if (!goal) {
      this.#separate(dragon, dt);
      return;
    }
    let dx = goal.x - dragon.x;
    let dz = goal.z - dragon.z;
    const away = length(dx, dz);
    if (away > 0.05) {
      dx /= away;
      dz /= away;
      // Slide around whatever stands in the way.
      for (const block of this.#blocks(dragon)) {
        const bx = block.x - dragon.x;
        const bz = block.z - dragon.z;
        const gap = length(bx, bz);
        const ahead = (bx * dx + bz * dz) / (gap || 1);
        if (gap > block.radius + 2.2 || ahead < 0.2 || gap > away) continue;
        const turn = dx * bz - dz * bx || dragon.side;
        const way = turn > 0 ? 1 : -1;
        dx += (bz / gap) * way * 1.6 * ahead;
        dz -= (bx / gap) * way * 1.6 * ahead;
      }
      const size = length(dx, dz) || 1;
      const speed = Math.min(this.#speed(dragon), away / dt);
      dragon.vx = (dx / size) * speed;
      dragon.vz = (dz / size) * speed;
      dragon.faceX = dx;
      dragon.faceZ = dz;
      this.#moveTo(dragon, dragon.x + dragon.vx * dt, dragon.z + dragon.vz * dt);
    }
    this.#separate(dragon, dt);
  }

  #blocks(dragon) {
    return dragon.kind.fly ? NOTHING : this.land.stones;
  }

  #separate(dragon, dt) {
    if (dragon.root > 0) return;
    for (const other of this.dragons) {
      if (other === dragon || other.down || other.kind.fly !== dragon.kind.fly) continue;
      const dx = dragon.x - other.x;
      const dz = dragon.z - other.z;
      const room = (dragon.kind.size + other.kind.size) * 0.85;
      const away = length(dx, dz);
      if (away >= room) continue;
      const shove = (room - away) * Math.min(1, 6 * dt);
      const size = away || 1;
      this.#moveTo(dragon, dragon.x + ((dx || dragon.side) / size) * shove, dragon.z + (dz / size) * shove);
    }
  }

  #moveTo(dragon, x, z) {
    // The cold hurts, so nobody walks into it willingly, but a push can put them there.
    const limit = this.land.radius - 1;
    const away = length(x, z);
    if (away > limit) {
      x *= limit / away;
      z *= limit / away;
    }
    dragon.x = x;
    dragon.z = z;
    for (const block of this.#blocks(dragon)) this.#pushOut(dragon, block);
  }

  #pushOut(dragon, block) {
    const room = block.radius + dragon.kind.size * 0.45;
    const dx = dragon.x - block.x;
    const dz = dragon.z - block.z;
    const away = length(dx, dz);
    if (away >= room) return;
    dragon.x = block.x + ((dx || 0.01) / (away || 0.01)) * room;
    dragon.z = block.z + (dz / (away || 0.01)) * room;
  }

  /** Used by powers that carry a dragon across the field. */
  dash(dragon, x, z, visit) {
    const steps = Math.max(1, Math.ceil(length(x - dragon.x, z - dragon.z) / 1.2));
    const from = { x: dragon.x, z: dragon.z };
    for (let i = 1; i <= steps; i += 1) {
      const px = from.x + ((x - from.x) * i) / steps;
      const pz = from.z + ((z - from.z) * i) / steps;
      visit?.(px, pz);
      this.#moveTo(dragon, px, pz);
    }
    this.emit('dash', { dragon: dragon.index, from, to: { x: dragon.x, z: dragon.z } });
  }

  /** Fires within reach leap ahead in a direction. */
  fanFires(x, z, radius, dx, dz, by) {
    let link = -1;
    const size = length(dx, dz) || 1;
    const lit = [];
    this.land.around(x, z, radius, (cell) => {
      if (this.burn[cell] <= 0) return;
      if (link < 0) link = this.react('fanned', by, this.fireLink[cell], -1, x, z);
      lit.push(cell);
    });
    for (const cell of lit) {
      const at = this.land.centre(cell);
      for (let step = 1; step <= 3; step += 1) {
        const next = this.land.index(at.x + (dx / size) * CELL * step, at.z + (dz / size) * CELL * step);
        if (this.bare[next]) break;
        if (this.isWater(next) || this.ice[next] > 0 || this.wet[next] > 0) this.#heatWetCell(next, by, link);
        else this.#burnCell(next, 2.5, link);
      }
    }
  }

  /** A short number that changes if anything about the fight does. */
  checksum() {
    let h = 0x811c9dc5;
    const add = (value) => {
      h = Math.imul(h ^ (Math.round(value * 1024) | 0), 0x01000193) >>> 0;
    };
    for (const d of this.dragons) {
      add(d.x);
      add(d.z);
      add(d.hp);
    }
    for (const clan of this.clans) add(clan.hold);
    add(this.links.length);
    add(this.burning.size);
    return h;
  }
}

