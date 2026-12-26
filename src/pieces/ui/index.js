import './ui.css';
import { createCompass } from './parts/compass.js';
import { element, key, leaf, replay, setText } from './parts/element.js';
import { paintEye } from './parts/eye.js';
import { createMenu } from './parts/menu.js';
import { createTitle } from './parts/title.js';

const CONTROLS = [
  [['W', 'A', 'S', 'D'], 'Move'], [['Drag'], 'Look around'], [['Shift'], 'Walk'], [['Space'], 'Jump'], [['Esc'], 'Settings'],
];
const SKIP_HINT_SECONDS = 4;

/** The interface over the game. Every call here is also in the stand-in. */
export async function create({ root }) {
  // Without this the first words would jump when the fonts arrive.
  await Promise.all(['400 40px "Forum"', '500 20px "Alegreya Sans"', '700 20px "Alegreya Sans"'].map((font) => document.fonts.load(font)))
    .catch(() => {});

  const title = createTitle();
  const compass = createCompass();
  const goalTitle = element('h2');
  const goalText = element('p');
  const goal = element('section', 'goal', [goalTitle, goalText]);
  const skipWire = element('div', 'wire', element('i'));
  const skip = element('div', 'skip-film', [element('span', '', ['Hold', key('Space'), 'to skip']), skipWire]);
  const controls = element('div', 'controls', CONTROLS.map(([keys, text]) => element('div', '', [element('span', 'keys', keys.map(key)), text])));
  const promptKey = key('');
  const promptText = element('b');
  const prompt = element('button', 'prompt', element('span', '', [promptKey, promptText]));
  prompt.tabIndex = -1;
  const noticeTitle = element('h3');
  const noticeText = element('p');
  const notice = element('div', 'notice', [noticeTitle, noticeText]);
  notice.setAttribute('role', 'status');
  const hud = element('div', '', [compass.root, goal, controls, prompt, notice]);
  hud.hidden = skip.hidden = prompt.hidden = notice.hidden = controls.hidden = true;
  root.append(hud, skip, title.root);

  let changeSettings = () => {};
  let press = null;
  let companion = null;
  let menu = null;
  prompt.addEventListener('click', () => press?.());

  // The way to skip shows at first, and again whenever the player reaches for the mouse.
  let sleep;
  const wakeSkip = () => {
    skip.classList.add('awake');
    clearTimeout(sleep);
    sleep = setTimeout(() => skip.classList.remove('awake'), SKIP_HINT_SECONDS * 1000);
  };

  const ui = {
    /** How much of the opening has loaded, 0 to 1. */
    setOpening: title.setProgress,
    /** Resolves with 'film' or 'village', inside the click that starts the game, so that sound can begin. */
    async title({ returning, settings }) {
      const choice = await title.choose([
        returning ? { id: 'village', text: 'Continue' } : { id: 'film', text: 'Begin' },
        ...(returning ? [{ id: 'film', text: 'Watch the opening' }] : []),
        { id: 'settings', text: 'Settings', stay: true },
      ], (id, button) => {
        const close = () => {
          ui.menu(null);
          removeEventListener('keydown', onKey);
          title.root.inert = false;
          button.focus();
        };
        const onKey = (event) => event.code === 'Escape' && close();
        addEventListener('keydown', onKey);
        title.root.inert = true;
        ui.menu({ settings, onClose: close, closeText: 'Done' });
      });
      title.leave();
      return choice;
    },
    closeTitle: title.leave,
    /** `held` is how far the skip key is held down, 0 to 1, or null when there is nothing to skip. */
    showSkip(held) {
      if (skip.hidden !== (held === null)) {
        skip.hidden = held === null;
        if (held === null) removeEventListener('pointermove', wakeSkip);
        else addEventListener('pointermove', wakeSkip);
        wakeSkip();
      }
      if (held) wakeSkip();
      skipWire.style.setProperty('--v', held ?? 0);
    },
    showHud(visible) { hud.hidden = !visible; },
    showControls(visible) {
      if (visible) controls.hidden = false;
      controls.classList.toggle('away', !visible);
    },
    /** { title, text } */
    setGoal(value) {
      if (goalTitle.textContent === value.title) return;
      goalTitle.textContent = value.title;
      goalText.textContent = value.text;
      replay(goal);
    },
    setCompass: compass.set,
    /** { key, text, x, y, onPress }, with x and y in pixels on the screen, or null for none. */
    setPrompt(value) {
      prompt.hidden = !value;
      press = value?.onPress;
      if (!value) return;
      setText(promptKey, value.key);
      setText(promptText, value.text);
      const x = Math.min(innerWidth - 110, Math.max(110, value.x));
      const y = Math.min(innerHeight - 60, Math.max(170, value.y));
      prompt.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    },
    /** The dragon at the player's side: { species, name, text }, or null. */
    setCompanion(value) {
      companion?.remove();
      companion = null;
      if (!value) return;
      const eye = element('div', 'eye');
      eye.style.backgroundImage = `url(${paintEye(value.species)})`;
      companion = element('section', 'companion', [eye, element('div', '', [element('h3', '', value.name), element('p', '', value.text)])]);
      hud.append(companion);
    },
    toast({ title: heading, text = '' }) {
      noticeTitle.textContent = heading;
      noticeText.textContent = text;
      notice.hidden = false;
      replay(notice);
    },
    /** The name of a place, in large letters, when the player arrives there. */
    announce({ title: name, text }) {
      const place = element('div', 'place', [element('h2', '', name), leaf(), element('p', '', text)]);
      place.addEventListener('animationend', () => place.remove());
      root.append(place);
    },
    onSettings(handler) { changeSettings = handler; },
    /** Opens the menu with { settings, onClose, closeText }, or closes it with null. */
    menu(options) {
      menu?.root.remove();
      menu = null;
      if (!options) return;
      menu = createMenu({ closeText: 'Return to the valley', ...options, onChange: (change) => changeSettings(change) });
      root.append(menu.root);
      menu.focus();
    },
  };
  return ui;
}
