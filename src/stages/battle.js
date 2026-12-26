import { Color, Raycaster, Scene, Vector2, Vector3 } from 'three';
import { Keeper } from '../battle/rules/keeper.js';
import { afterMatch, keeperSkill } from '../battle/rules/ladder.js';
import { DRAGONS, dragonById } from '../battle/rules/dragons.js';
import { CARDS } from '../battle/rules/cards.js';
import { Match, checkDeck } from '../battle/rules/match.js';
import { REACTION_NAMES, tellFight } from '../battle/rules/story.js';
import { Beasts } from '../battle/view/beasts.js';
import { Landmarks } from '../battle/view/camps.js';
import { Effects } from '../battle/view/effects.js';
import { FieldCamera } from '../battle/view/fieldCamera.js';
import { Ground } from '../battle/view/ground.js';
import { Pack } from '../battle/view/pack.js';
import { drawPortraits } from '../battle/view/portraits.js';
import { Screens } from '../battle/view/screens.js';
import { CLAN_STYLE, INK } from '../battle/view/style.js';
import { applyCraft } from '../craft/index.js';

const YOU = 0;
const NAMES = ['You', 'Harrow', 'Tarn', 'Corrie', 'Ashdown', 'Stane', 'Fenby', 'Holt'];
const STARTER = {
  deck: ['kilnhide', 'charrow', 'bellowmaw', 'firstdragon', 'sheafback', 'fallowmane', 'coppervane', 'lodeward'],
  hand: ['dryspell', 'windturn', 'scales', 'banked'],
};
const ORDER_KEYS = ['guard', 'hunt', 'flank', 'watch'];
const FIRST_ORDER = { guard: 'guard', striker: 'hunt', caller: 'watch' };
const SHOT_COLOR = { ember: INK.fire[1], frost: '#d5e8ec', storm: INK.bolt, stone: '#a79b83', tide: '#7fa9a4', meadow: '#d9b566' };

/** The village's hazy golden afternoon, seen from the valley floor. */
const AFTERNOON = {
  sunDirection: new Vector3(-0.62, 0.56, 0.5).normalize(), sunColor: new Color('#ffe3b0'), sunIntensity: 2.6,
  skyColor: new Color('#cfe0ea'), groundColor: new Color('#a89a5c'), ambientIntensity: 1.7,
  fogColor: new Color('#dcdcc4'), fogDensity: 0.0042,
};

/**
 * The Waking: choosing a deck, placing dragons, the fight and what came of it. The rules live in
 * src/battle/rules/ and know nothing about this file, which only feeds them and shows the result.
 */
export class BattleStage {
  static async create(options) {
    const stage = new BattleStage(options);
    const { context } = options;
    stage.screens.portraits = await drawPortraits(context.renderer, stage.beasts, context.breathe);
    stage.craft = await applyCraft({
      ...context, name: 'battle', scene: stage.scene, camera: stage.camera, look: stage.look, focus: new Vector3(), pieces: {},
    });
    return stage;
  }

  constructor({ context, look, input, ui, save, onSave, onLeave }) {
    Object.assign(this, { context, look, input, ui, save, onSave, onLeave });
    this.envBefore = {};
    for (const [name, value] of Object.entries(AFTERNOON)) {
      const { env } = context;
      this.envBefore[name] = value.isColor || value.isVector3 ? env[name].clone() : env[name];
      if (value.isColor || value.isVector3) env[name].copy(value);
      else env[name] = value;
    }
    this.windBefore = context.env.wind.clone();

    this.scene = new Scene();
    this.beasts = new Beasts();
    this.screens = new Screens(context.root, { on: (action, id) => this.#act(action, id) });
    this.ray = new Raycaster();
    this.pointer = new Vector2();
    this.time = 0;
    save.battle ??= { ...structuredClone(STARTER), lessonDone: false, clans: 6 };
    save.ranked ??= { points: 0, matches: 0, best: 0 };
    this.chosen = save.battle.deck[0] ?? DRAGONS[0].id;
    this.phase = 'hall';
    this.#prepare(this.#newMatch('practice'));
    this.camera = this.view.camera;
    this.#listen();
  }

  enter() {
    this.input.enabled = true;
    this.screens.visible = true;
    this.#toHall();
    this.view.update(0, this.input, true);
  }

  leave() {
    this.input.enabled = false;
    const { env } = this.context;
    for (const [name, value] of Object.entries(this.envBefore)) {
      if (typeof value === 'number') env[name] = value;
      else env[name].copy(value);
    }
    env.wind.copy(this.windBefore);
    this.stopListening.forEach((stop) => stop());
    this.craft?.dispose();
    this.#clearField();
    this.beasts.dispose();
    this.screens.dispose();
  }

  // --- Setting up a match -------------------------------------------------------------------

  #newMatch(kind) {
    const seed = (Math.random() * 2 ** 31) | 0;
    const { battle, ranked } = this.save;
    const count = kind === 'lesson' ? 4 : kind === 'ranked' ? 6 : battle.clans;
    const skill = kind === 'lesson' ? 0 : kind === 'ranked' ? keeperSkill(ranked.points) : 0.5;
    const own = kind === 'lesson' || checkDeck(battle) ? STARTER : battle;
    this.kind = kind;
    this.keepers = Array.from({ length: count }, (_, i) => new Keeper({ seed: seed + i * 7919, skill: i === YOU ? 0.9 : skill, gentle: kind === 'lesson' && i !== YOU }));
    return new Match({
      seed,
      clans: this.keepers.map((keeper, i) => ({ name: NAMES[i], ...(i === YOU ? { deck: [...own.deck], hand: [...own.hand] } : keeper.makeDeck()) })),
    });
  }

  /** Builds the picture of a match's valley. */
  #prepare(match) {
    this.#clearField();
    this.match = match;
    this.fight = null;
    this.ground = new Ground(match.land, this.context.env);
    this.effects = new Effects(this.ground);
    this.landmarks = new Landmarks({ ground: this.ground, clans: match.clans, time: this.context.env.time });
    this.pack = new Pack({ beasts: this.beasts, ground: this.ground, own: YOU });
    const view = new FieldCamera(this.ground);
    if (this.camera) view.camera = this.camera; // the craft teams hold on to the camera
    this.view = view;
    this.field = [this.ground.mesh, this.ground.plants, this.effects.object, this.landmarks.object, this.pack.object];
    this.scene.add(...this.field);
    match.open ??= match.land.radius;
    this.landmarks.arrange(match);
    this.actors = [];
  }

  #clearField() {
    if (!this.field) return;
    this.scene.remove(...this.field);
    for (const part of [this.ground, this.effects, this.landmarks, this.pack]) part.dispose();
    this.field = null;
  }

  #toHall() {
    this.phase = 'hall';
    this.fight = null;
    this.ground.uniforms.zone.value.set(0, 0, 0, 0);
    this.screens.clear();
    this.#showHall();
  }

  #showHall() {
    const { battle, ranked } = this.save;
    this.pack.clear();
    this.pack.quiet = true;
    // In front of the Sleeper, with the sun behind the camera.
    const heading = -0.62;
    this.actors = [this.#stand(this.chosen, Math.sin(heading) * 5.6, Math.cos(heading) * 5.6, 0)];
    const [actor] = this.actors;
    actor.faceX = Math.sin(heading + 0.7);
    actor.faceZ = Math.cos(heading + 0.7);
    this.pack.add(actor, YOU).heading = heading + 0.7;
    this.view.frame(actor.x, actor.z, 12.5, heading, 0.3, actor.kind.fly ? 3.4 : 0.9);
    const problem = checkDeck(battle);
    this.screens.hall({
      ...battle, chosen: this.chosen, points: ranked.points,
      problem: problem && `Your deck isn’t ready: ${problem.replace('a deck', 'it').replace('a hand', 'it')}.`,
    });
  }

  /** A dragon that isn't in a fight, for the picture only. */
  #stand(id, x, z, index) {
    return { kind: dragonById[id], index, x, z, hp: 1, full: 1, shield: 0, powerIn: 0 };
  }

  #start(kind) {
    this.#prepare(this.#newMatch(kind));
    this.card = null;
    this.placeShown = false;
    this.lastPlans = [];
    this.step = kind === 'lesson' ? 'pick' : null;
    this.#beginRound();
  }

  // --- Placing ------------------------------------------------------------------------------

  #beginRound() {
    const { match } = this;
    const cards = Object.fromEntries(match.standing.map(({ id }) => [id, id === YOU ? this.card : this.keepers[id].chooseCard(match, id)]));
    match.beginRound(cards);
    this.card = null;
    if (match.clans[YOU].out) {
      this.#fight();
      if (this.phase !== 'end') this.#finishYou();
      return;
    }
    this.phase = 'place';
    this.fight = null;
    this.effects.clear();
    this.landmarks.arrange(match);
    // Last round's team comes back to the same side of the camp, so small changes stay small.
    const size = match.teamSize;
    this.plan = this.lastPlans.slice(0, size).map((entry) => {
      const camp = match.camp(YOU);
      return { id: entry.id, order: entry.order, ...match.nearestSpot(YOU, camp.x + entry.dx, camp.z + entry.dz) };
    });
    this.chosen = null;
    this.seconds = this.kind === 'lesson' ? null : match.rules.planTime;
    this.#frameCamp();
    this.view.resetView();
    this.#showPlan();
    if (this.kind === 'lesson') this.step = match.round === 0 ? 'pick' : match.round === 1 ? 'wind' : match.round === 2 ? 'bonus' : null;
    this.#teach();
  }

  #frameCamp() {
    const camp = this.match.camp(YOU);
    this.view.frame(camp.x * 0.86, camp.z * 0.86, 34, Math.atan2(camp.x, camp.z), 0.8);
    this.ground.uniforms.zone.value.set(camp.x, camp.z, this.match.rules.campReach, 1);
  }

  #showPlan() {
    const { pack, plan } = this;
    pack.clear();
    this.actors = plan.map((entry, i) => this.#stand(entry.id, entry.x, entry.z, i));
    this.actors.forEach((actor) => pack.add(actor, YOU));
    pack.chosen = pack.figures[plan.findIndex((entry) => entry.id === this.chosen)] ?? null;
    this.#showPlaceScreen();
  }

  #showPlaceScreen() {
    const { match, plan, chosen, seconds } = this;
    this.screens.place({ match, you: YOU, plan, chosen, seconds, wind: this.#windWords() });
  }

  #windWords() {
    const camp = this.match.camp(YOU);
    const { x, z } = this.match.wind;
    const tail = -(camp.x * x + camp.z * z) / Math.hypot(camp.x, camp.z);
    const how = this.match.gust > 1.2 ? 'Strong wind' : this.match.gust > 0.95 ? 'Steady wind' : 'Light wind';
    return `${how} ${tail > 0.6 ? 'from behind you' : tail < -0.6 ? 'in your face' : 'from the side'}`;
  }

  #placeAt(x, z) {
    const { match, plan, chosen } = this;
    if (!chosen) return;
    const spot = match.nearestSpot(YOU, x, z);
    const placed = plan.find((entry) => entry.id === chosen);
    if (placed) Object.assign(placed, spot);
    else {
      if (plan.length >= match.teamSize) return;
      plan.push({ id: chosen, order: FIRST_ORDER[dragonById[chosen].role], ...spot });
    }
    if (this.step === 'spot') this.step = plan.length >= match.teamSize ? 'order' : 'pick';
    this.#showPlan();
    this.#teach();
  }

  #ready() {
    const { match, plan } = this;
    if (plan.length < match.teamSize) {
      const extra = this.keepers[YOU].plan(match, YOU).concat(match.clans[YOU].deck.map((id) => ({ id, order: 'hunt', ...match.camp(YOU) })));
      for (const entry of extra) if (plan.length < match.teamSize && !plan.some((p) => p.id === entry.id)) plan.push(entry);
    }
    const camp = match.camp(YOU);
    this.lastPlans = plan.map(({ id, order, x, z }) => ({ id, order, dx: x - camp.x, dz: z - camp.z }));
    this.#fight();
  }

  // --- Fighting -----------------------------------------------------------------------------

  #fight() {
    const { match, pack } = this;
    const plans = Object.fromEntries(match.standing.map(({ id }) => [id, id === YOU ? this.plan : this.keepers[id].plan(match, id)]));
    this.fight = match.place(plans);
    this.phase = 'fight';
    this.horn = 'ready';
    this.sinceStep = 0;
    this.hurry = false;
    this.quiet = 0;
    this.chosen = null;
    pack.clear();
    this.actors = this.fight.dragons;
    this.actors.forEach((dragon) => pack.add(dragon, dragon.clan.id).mark(dragon));
    this.ground.uniforms.zone.value.w = 0;
    this.landmarks.arrange(match);
    if (this.kind === 'lesson') this.step = match.round === 0 && match.rules.horn ? 'horn' : null;
    this.#teach();
    this.#showFight();
  }

  #showFight() {
    const { match, fight } = this;
    this.screens.fight({ match, you: YOU, holder: fight.holder?.id ?? -1, horn: this.horn, watching: match.clans[YOU].out });
  }

  #stepFight(dt) {
    const { fight, match, pack } = this;
    this.sinceStep += this.hurry ? dt * 8 : dt;
    const { tick } = fight.rules;
    while (this.sinceStep >= tick && !fight.over) {
      this.sinceStep -= tick;
      for (const { id } of match.standing) {
        if (id === YOU) continue;
        const at = this.keepers[id].horn(fight, id);
        if (at) fight.blowHorn(id, at.x, at.z);
      }
      fight.step();
      pack.figures.forEach((figure, i) => figure.mark(fight.dragons[i]));
      fight.events.forEach((event) => this.#show(event));
    }
    this.#showFight();
    this.#frameFight();
    if (fight.over) {
      this.afterglow = (this.afterglow ?? 0) + dt;
      if (this.afterglow > 1.6) {
        this.afterglow = 0;
        this.#settle();
      }
    }
  }

  #frameFight() {
    const { fight, match } = this;
    const mine = fight.dragons.filter((d) => d.clan.id === YOU && !d.down);
    const camp = match.land.camp(match.clans[YOU].seat, match.open);
    const heading = Math.atan2(camp.x, camp.z);
    if (!mine.length) {
      this.view.frame(0, 0, 46, heading, 0.85);
      return;
    }
    const x = mine.reduce((sum, d) => sum + d.x, 0) / mine.length;
    const z = mine.reduce((sum, d) => sum + d.z, 0) / mine.length;
    this.view.frame(x * 0.62, z * 0.62, 35, heading, 0.8);
  }

  /** Acts out one thing that happened in the rules. */
  #show(event) {
    const { effects, fight, pack } = this;
    const figure = (i) => pack.figures[i];
    const heart = (i) => figure(i).heart(new Vector3());
    switch (event.kind) {
      case 'attack': {
        figure(event.from).strike();
        figure(event.to).hit();
        if (event.ranged) effects.shot(heart(event.from), heart(event.to), SHOT_COLOR[figure(event.from).kind.type]);
        break;
      }
      case 'power': {
        const { x, z } = fight.dragons[event.dragon];
        figure(event.dragon).strike();
        const own = figure(event.dragon).clan === YOU;
        effects.ring(x, z, own ? 3.4 : 2.4, CLAN_STYLE[figure(event.dragon).clan].color);
        break;
      }
      case 'bolt': {
        const to = heart(event.to);
        const from = event.from ? new Vector3(event.from.x, event.from.y + 1, event.from.z) : to.clone().add(new Vector3(2, 22, -3));
        effects.bolt(from, to);
        figure(event.to).hit();
        break;
      }
      case 'gust':
        effects.gust(event.x, event.z, event.dx, event.dz);
        break;
      case 'breath':
        this.landmarks.breathe();
        effects.ring(0, 0, 14, INK.gold, 1.4);
        this.screens.say(event.clan === YOU ? 'The Sleeper breathes for you' : `It breathes for ${this.match.clans[event.clan].name}`, new Vector3(0, 6, 0));
        break;
      case 'horn':
        effects.ring(event.x, event.z, 5, CLAN_STYLE[event.clan].color, 1.1);
        break;
      case 'grow':
        effects.ring(event.x, event.z, event.radius, INK.wheat);
        break;
      case 'reaction': {
        const link = fight.links[event.link];
        const near = fight.dragons.some((d) => !d.down && d.clan.id === YOU && Math.hypot(d.x - event.x, d.z - event.z) < 5);
        // Only reactions that touch the player's dragons get words, one at a time.
        if ((link.clans.has(YOU) || near) && this.quiet <= 0 && REACTION_NAMES[event.name]) {
          this.screens.say(REACTION_NAMES[event.name], new Vector3(event.x, this.ground.heightAt(event.x, event.z) + 2.4, event.z));
          this.quiet = 1.4;
        }
        break;
      }
      case 'yield': {
        const clan = figure(event.dragon).clan;
        figure(event.dragon).leave(this.match.camp(clan));
        break;
      }
      default:
    }
  }

  // --- After a fight ------------------------------------------------------------------------

  #settle() {
    const { match, save } = this;
    const out = match.clans[YOU].out;
    const results = match.settle();
    this.landmarks.arrange(match);
    if (out) {
      if (match.phase === 'done') this.#finishYou();
      else this.#beginRound();
      return;
    }
    const result = results.find((entry) => entry.clan === YOU);
    this.story = tellFight(match, YOU, result);
    this.result = result;
    if (match.phase === 'done' || match.clans[YOU].out) {
      if (this.kind === 'ranked') {
        const { points } = save.ranked;
        const next = afterMatch(points, match.clans[YOU].place);
        this.ladder = { before: points, after: next.points, change: next.change };
        Object.assign(save.ranked, { points: next.points, matches: save.ranked.matches + 1, best: Math.max(save.ranked.best, next.points) });
      }
      if (this.kind === 'lesson') save.battle.lessonDone = true;
      this.onSave();
    }
    if (match.phase === 'done') this.#finishYou();
    else {
      this.phase = 'recap';
      this.#showRecap();
    }
  }

  #showRecap() {
    const { match, story, result, card } = this;
    const clan = match.clans[YOU];
    const last = match.isFinal;
    // Whoever isn't among the two warmest is placed when the final begins.
    const warmest = [...match.standing].sort((a, b) => b.fire - a.fire || a.id - b.id).slice(0, 2);
    const missed = last && !warmest.includes(clan);
    this.screens.recap({
      match, you: YOU, result, story, hand: clan.hand, card, cardsOpen: !missed && !(this.kind === 'lesson' && match.round < 3),
      next: clan.out ? 'See how you placed' : missed ? 'Two warmer fires go to the final' : last ? 'To the final' : 'Next round',
    });
    if (this.kind === 'lesson') this.screens.lesson(match.round === 1 ? 'Beating dragons and lying by the Sleeper warm your fire' : null);
  }

  #next() {
    this.screens.clear('centre', 'lesson');
    if (this.match.clans[YOU].out) this.#finishYou();
    else this.#beginRound();
  }

  #finishYou() {
    const { match } = this;
    const { place } = match.clans[YOU];
    if (this.kind === 'ranked' && !this.ladder) {
      // Placed by the final's guest list, not in a fight.
      const { ranked } = this.save;
      const next = afterMatch(ranked.points, place);
      this.ladder = { before: ranked.points, after: next.points, change: next.change };
      Object.assign(ranked, { points: next.points, matches: ranked.matches + 1, best: Math.max(ranked.best, next.points) });
    }
    if (this.kind === 'lesson') this.save.battle.lessonDone = true;
    this.onSave();
    this.phase = 'end';
    this.screens.clear();
    this.screens.end({ match, you: YOU, place, story: this.story, ladder: this.kind === 'ranked' ? this.ladder : null });
  }

  // --- What the player does -----------------------------------------------------------------

  #act(action, id) {
    const { battle } = this.save;
    const actions = {
      look: () => { this.chosen = id; this.#showHall(); },
      add: () => { battle.deck.push(id); this.onSave(); this.#showHall(); },
      drop: () => { battle.deck.splice(battle.deck.indexOf(id), 1); this.onSave(); this.#showHall(); },
      card: () => {
        const at = battle.hand.indexOf(id);
        if (at >= 0) battle.hand.splice(at, 1);
        else if (battle.hand.length < 4 && CARDS.some((c) => c.id === id)) battle.hand.push(id);
        this.onSave();
        this.#showHall();
      },
      clans: () => { battle.clans = Number(id); this.onSave(); this.#showHall(); },
      lesson: () => this.#begin('lesson'),
      ranked: () => this.#begin('ranked'),
      practice: () => this.#begin('practice'),
      again: () => this.#begin(this.kind === 'lesson' ? 'practice' : this.kind),
      leave: () => this.onLeave(),
      hall: () => { this.chosen = battle.deck[0]; this.#prepare(this.#newMatch('practice')); this.#toHall(); },
      pick: () => {
        // Clicking a placed dragon that is already chosen takes it off the field.
        if (this.chosen === id && this.plan.some((entry) => entry.id === id)) {
          this.plan = this.plan.filter((entry) => entry.id !== id);
          this.chosen = null;
        } else this.chosen = id;
        if (this.step === 'pick') this.step = 'spot';
        this.#showPlan();
        this.#teach();
      },
      order: () => this.#order(id),
      auto: () => {
        this.plan = this.keepers[YOU].plan(this.match, YOU);
        this.chosen = this.plan[0].id;
        if (['pick', 'spot'].includes(this.step)) this.step = 'order';
        this.#showPlan();
        this.#teach();
      },
      ready: () => this.#ready(),
      horn: () => this.#aimHorn(),
      hurry: () => { this.hurry = true; },
      play: () => { this.card = this.card === id ? null : id; this.#showRecap(); },
      next: () => this.#next(),
      watch: () => { this.screens.clear(); if (this.match.phase === 'cards') this.#watchOn(); },
      'leave-match': () => { this.screens.clear(); this.phase = 'end'; this.#finishYou(); },
    };
    actions[action]?.();
  }

  #begin(kind) {
    this.ladder = null;
    this.story = null;
    this.screens.clear();
    this.#start(kind);
  }

  #watchOn() {
    const { match } = this;
    match.beginRound(Object.fromEntries(match.standing.map(({ id }) => [id, this.keepers[id].chooseCard(match, id)])));
    this.#fight();
  }

  #order(order) {
    const entry = this.plan?.find(({ id }) => id === this.chosen);
    if (!entry || this.phase !== 'place') return;
    entry.order = order;
    if (this.step === 'order') this.step = 'ready';
    this.#showPlaceScreen();
    this.#teach();
  }

  #aimHorn() {
    if (this.phase !== 'fight' || this.horn === 'used' || !this.match.rules.horn) return;
    this.horn = this.horn === 'aim' ? 'ready' : 'aim';
    this.#showFight();
  }

  #listen() {
    const canvas = this.context.renderer.domElement;
    let held = null;
    let start = null;
    const down = (event) => {
      if (event.button !== 0 || !this.input.enabled) return;
      start = { x: event.clientX, y: event.clientY };
      if (this.phase !== 'place') return;
      const spot = this.#pointAt(event);
      const near = spot && this.plan
        .map((entry) => ({ entry, away: Math.hypot(entry.x - spot.x, entry.z - spot.z) }))
        .filter(({ away }) => away < 1.8).sort((a, b) => a.away - b.away)[0];
      if (near) {
        held = near.entry;
        this.chosen = held.id;
        this.#showPlan();
        this.#teach();
      }
    };
    const move = (event) => {
      if (!held) return;
      this.input.takeLook({}); // a dragged dragon must not turn the view as well
      const spot = this.#pointAt(event);
      if (!spot) return;
      Object.assign(held, this.match.nearestSpot(YOU, spot.x, spot.z));
      const i = this.plan.indexOf(held);
      Object.assign(this.actors[i], { x: held.x, z: held.z });
    };
    const up = (event) => {
      const still = start && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6;
      const wasHeld = held;
      held = null;
      start = null;
      if (!still || wasHeld) return;
      const spot = this.#pointAt(event);
      if (!spot) return;
      if (this.phase === 'place') this.#placeAt(spot.x, spot.z);
      if (this.phase === 'fight' && this.horn === 'aim' && this.fight.blowHorn(YOU, spot.x, spot.z)) {
        this.fight.events.filter((e) => e.kind === 'horn').forEach((e) => this.#show(e));
        this.horn = 'used';
        if (this.step === 'horn') this.step = null;
        this.#teach();
        this.#showFight();
      }
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    this.stopListening = [
      () => canvas.removeEventListener('pointerdown', down),
      () => canvas.removeEventListener('pointermove', move),
      () => canvas.removeEventListener('pointerup', up),
      this.input.onPress('KeyF', () => this.input.enabled && this.#aimHorn()),
      ...ORDER_KEYS.map((order, i) => this.input.onPress(`Digit${i + 1}`, () => this.input.enabled && this.#order(order))),
    ];
  }

  /** The place on the ground under the pointer. */
  #pointAt(event) {
    this.pointer.set((event.clientX / innerWidth) * 2 - 1, 1 - (event.clientY / innerHeight) * 2);
    this.ray.setFromCamera(this.pointer, this.camera);
    const { origin, direction } = this.ray.ray;
    if (direction.y > -0.02) return null;
    let height = 0;
    let x = 0;
    let z = 0;
    for (let i = 0; i < 6; i += 1) {
      const t = (height - origin.y) / direction.y;
      x = origin.x + direction.x * t;
      z = origin.z + direction.z * t;
      height = this.ground.heightAt(x, z);
    }
    return { x, z };
  }

  /** One short instruction at a time, cleared by doing it. */
  #teach() {
    if (!this.step) {
      if (this.kind === 'lesson') this.screens.lesson(null);
      return;
    }
    const more = this.plan.length > 0;
    this.screens.lesson({
      pick: more ? 'Choose another dragon' : 'Choose a dragon below',
      spot: 'Click the gold circle to place it',
      order: 'Choose an order on the right. Guard goes for the middle',
      ready: 'Press Ready. They fight on their own',
      horn: 'Press F, then click where your team should rally',
      wind: 'The wind changed. Fire and flyers like it behind them',
      bonus: 'Two dragons of one type share a bonus',
    }[this.step]);
  }

  // --- Every frame --------------------------------------------------------------------------

  update(dt, t) {
    this.time = t;
    if (this.phase === 'fight') this.#stepFight(dt);
    if (this.phase === 'place' && this.seconds !== null) {
      this.seconds -= dt;
      if (this.seconds <= 0) this.#ready();
    }
    this.quiet = Math.max(0, (this.quiet ?? 0) - dt);

    const { env } = this.context;
    const { match, fight, ground } = this;
    const wind = fight?.wind ?? match.wind;
    const shown = ground.uniforms.wind.value;
    const turning = 1 - Math.exp(-dt * 1.6);
    shown.x += (wind.x - shown.x) * turning;
    shown.y += (wind.z - shown.y) * turning;
    env.wind.copy(shown).multiplyScalar(2.6 * (fight?.gust ?? match.gust));

    const resting = this.phase === 'hall' ? match.land.radius + 90 : fight?.open ?? match.open;
    ground.setOpen(resting, dt);
    ground.sync(fight, dt);
    const holder = fight?.holder;
    ground.uniforms.holding.value += ((holder ? 1 : 0) - ground.uniforms.holding.value) * Math.min(1, dt * 6);
    ground.uniforms.holder.value.set(holder ? CLAN_STYLE[holder.id].color : INK.bone);

    const between = fight && !fight.over ? Math.min(1, this.sinceStep / fight.rules.tick) : 1;
    this.pack.update(dt, t, this.actors, between);
    this.effects.update(dt, fight);
    this.landmarks.update(dt, t, this.camera);
    this.view.update(dt, this.input);
    this.craft?.update(dt, t);
    this.#updateScreen(wind);
  }

  #updateScreen(wind) {
    const { fight, match } = this;
    // The arrow points where the wind blows on the screen, not on the map.
    const across = Math.atan2(wind.x, wind.z) - this.view.heading;
    const clock = this.phase === 'fight' ? 1 - fight.time / fight.seconds : (this.seconds ?? 0) / match.rules.planTime;
    const mates = this.phase === 'fight' ? this.pack.figures.map((figure, index) => ({ figure, index }))
      .filter(({ figure }) => figure.clan === YOU)
      .map(({ figure, index }) => ({ index, health: figure.health, power: figure.power, down: fight.dragons[index].down })) : [];
    this.screens.tick({ clock, mates, windTurn: 180 - (across * 180) / Math.PI });
    const at = (this.wordPoint ??= new Vector3());
    this.screens.updateWords((point) => {
      at.copy(point).project(this.camera);
      return { x: (at.x * 0.5 + 0.5) * innerWidth, y: (0.5 - at.y * 0.5) * innerHeight };
    });
  }
}
