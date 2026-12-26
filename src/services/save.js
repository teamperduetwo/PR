const KEY = 'game.save';
const VERSION = 1;

/** The computer's own accessibility setting decides until the player does. */
const prefersCalm = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const fresh = () => ({
  version: VERSION,
  settings: { quality: 'medium', music: 0.7, effects: 0.8, reducedMotion: prefersCalm() },
  goals: [],
  dragons: [],
  ranked: { points: 0, matches: 0, best: 0 }, // practice only: real ranks need a server
});

/**
 * The player's saved game, kept in this browser. The calls are async so that an
 * account on a server can replace this file without changing who uses it.
 */
export async function loadSave() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY));
    if (stored?.version !== VERSION) return fresh();
    const base = fresh();
    return { ...base, ...stored, settings: { ...base.settings, ...stored.settings } };
  } catch {
    return fresh(); // blocked storage or a damaged save: start again instead of failing to open
  }
}

export async function storeSave(save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch (error) {
    console.warn('The game could not be saved in this browser.', error);
  }
}
