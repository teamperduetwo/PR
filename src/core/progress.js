/** Combines the progress of several weighted parts into one number that never goes down. */
export class Progress {
  constructor() {
    this.parts = new Map();
    this.value = 0;
  }

  add(name, weight) {
    this.parts.set(name, { weight, value: 0 });
    return (value) => this.#set(name, value);
  }

  #set(name, value) {
    const part = this.parts.get(name);
    part.value = Math.max(part.value, Math.min(1, value));
    let total = 0;
    let done = 0;
    for (const { weight, value: v } of this.parts.values()) {
      total += weight;
      done += weight * v;
    }
    this.value = Math.max(this.value, done / total);
  }
}
