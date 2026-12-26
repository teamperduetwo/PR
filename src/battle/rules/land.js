import { Random, clamp, cos, length, mix, sin, smooth } from './exact.js';
import { valleyRadius } from './settings.js';

const TAU = 6.283185307179586;
export const CELL = 1.25;
export const GROUND = { grass: 0, wheat: 1, water: 2, bare: 3 };
/** The Sleeper's own body, in the middle: walkers go round it. */
export const SLEEPER = { x: 0, z: 0, radius: 2.4 };
export const SPRING = { inner: 9.5, outer: 13 };

/**
 * The battlefield: the Sleeper's mound in the middle, a warm spring around it, and for every
 * clan the same helping of wheat, high ground and stones, set out a little unevenly.
 * It lasts for the whole match, so burnt fields stay thin in the next round.
 */
export class Land {
  constructor(seed, clans) {
    const random = new Random(mix(seed, 71));
    this.clans = clans;
    this.radius = valleyRadius(clans);
    this.turn = random.range(0, TAU);
    this.size = Math.ceil((this.radius * 2) / CELL) + 2;
    this.half = (this.size * CELL) / 2;

    const count = this.size * this.size;
    this.ground = new Uint8Array(count);
    this.wheat = new Float32Array(count);
    this.sown = new Uint8Array(count);

    const crowd = Math.min(1, 6.6 / clans);
    this.knolls = [];
    this.fields = [];
    this.stones = [SLEEPER];
    const middle = this.radius * 0.55;
    for (let i = 0; i < clans; i += 1) {
      const toCamp = this.campAngle(i);
      const between = toCamp + TAU / clans / 2;
      const knoll = middle + random.range(-0.8, 0.8);
      this.knolls.push({ x: sin(between) * knoll, z: cos(between) * knoll, radius: 5.2 * crowd, height: 2.8 });
      const field = middle + random.range(0.4, 1.6);
      const lean = toCamp + random.range(-0.05, 0.05);
      this.fields.push({ x: sin(lean) * field, z: cos(lean) * field, radius: 5.6 * crowd });
      for (const side of [-1, 1]) {
        const angle = toCamp + (side * TAU) / clans / 4.4;
        const away = this.radius * 0.76 + random.range(-0.7, 0.7);
        this.stones.push({ x: sin(angle) * away, z: cos(angle) * away, radius: random.range(0.8, 1.05) });
      }
    }

    for (let i = 0; i < count; i += 1) {
      const { x, z } = this.centre(i);
      const away = length(x, z);
      if (away < 7.5) this.ground[i] = GROUND.bare;
      else if (away > SPRING.inner && away < SPRING.outer) this.ground[i] = GROUND.water;
      else if (this.fields.some((f) => length(x - f.x, z - f.z) < f.radius + random.range(-0.7, 0.5))) {
        this.ground[i] = GROUND.wheat;
        this.wheat[i] = this.sown[i] = 1;
      }
    }
  }

  campAngle(clan) {
    return this.turn + (clan * TAU) / this.clans;
  }

  /** Where a clan's camp stands while `open` metres of the valley are free of the cold. */
  camp(clan, open) {
    const angle = this.campAngle(clan);
    const away = open - 5;
    return { x: sin(angle) * away, z: cos(angle) * away };
  }

  index(x, z) {
    const column = clamp(Math.floor((x + this.half) / CELL), 0, this.size - 1);
    const row = clamp(Math.floor((z + this.half) / CELL), 0, this.size - 1);
    return row * this.size + column;
  }

  centre(index) {
    const column = index % this.size;
    return { x: (column + 0.5) * CELL - this.half, z: ((index - column) / this.size + 0.5) * CELL - this.half };
  }

  /** Calls back for every cell whose centre is within `radius`. */
  around(x, z, radius, visit) {
    const reach = Math.ceil(radius / CELL);
    const column = Math.floor((x + this.half) / CELL);
    const row = Math.floor((z + this.half) / CELL);
    for (let r = Math.max(0, row - reach); r <= Math.min(this.size - 1, row + reach); r += 1) {
      for (let c = Math.max(0, column - reach); c <= Math.min(this.size - 1, column + reach); c += 1) {
        const dx = (c + 0.5) * CELL - this.half - x;
        const dz = (r + 0.5) * CELL - this.half - z;
        if (dx * dx + dz * dz <= radius * radius) visit(r * this.size + c);
      }
    }
  }

  heightAt(x, z) {
    const away = length(x, z);
    let height = 3 * (1 - smooth(1.5, 8.5, away));
    height -= 0.9 * smooth(SPRING.inner - 1, SPRING.inner + 1, away) * (1 - smooth(SPRING.outer - 1, SPRING.outer + 1, away));
    for (const knoll of this.knolls) {
      height += knoll.height * (1 - smooth(knoll.radius * 0.25, knoll.radius, length(x - knoll.x, z - knoll.z)));
    }
    return height + 3 * smooth(this.radius * 0.92, this.radius * 1.35, away);
  }

  /** Burnt and trampled fields come halfway back before the next round. */
  recover() {
    for (let i = 0; i < this.wheat.length; i += 1) {
      if (this.sown[i]) this.wheat[i] = Math.min(1, this.wheat[i] + 0.5);
      else this.wheat[i] = 0;
    }
  }
}
