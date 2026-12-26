import './loom/tokens.css';
import './loom/loom.css';
import * as Loom from './loom/loom-ui.js';

const CONTROLS = [['WASD', 'Run'], ['Drag', 'Look'], ['Shift', 'Walk'], ['Space', 'Jump'], ['Esc', 'Menu']];

/** The woven interface, behind the calls that the game makes. */
export async function create({ root }) {
  const layer = Loom.createRoot(root);
  const toasts = Loom.toasts();
  const controls = Loom.controlsHint(CONTROLS);
  const goal = Loom.goal({ text: '' });
  const skip = Loom.skipHint({ key: 'Space', text: 'Skip' });
  let pressPrompt = () => {};
  const prompt = Loom.interact({ text: '', onPress: () => pressPrompt() });
  let menu = null;
  let promptText = '';
  let goalText = '';
  let changeSettings = () => {};

  // Goals without steps to count show only their text.
  const goalSteps = goal.el.querySelector('.lm-row');
  goalSteps.style.display = 'none';

  return {
    /** Shows the first screen. Resolves inside the click that starts the game, so sound can begin. */
    title() {
      return new Promise((resolve) => {
        const screen = Loom.titleScreen({
          title: import.meta.env.VITE_GAME_NAME,
          onStart: () => { screen.remove(); resolve(); },
        });
        layer.append(screen.el);
        screen.focus();
      });
    },

    showSkip(visible) {
      if (visible) layer.append(skip.el);
      else skip.remove();
    },

    showHud(visible) {
      if (visible) layer.append(goal.el, toasts.el);
      else [goal, toasts].forEach((part) => part.remove());
    },

    showControls(visible) {
      if (visible) layer.append(controls.el);
      else controls.remove();
    },

    setGoal(text) {
      if (text === goalText) return;
      goalText = text;
      goal.set({ text });
    },

    /** { key, text, x, y, onPress }, with x and y in pixels on the screen, or null for none. */
    setPrompt(value) {
      if (!value) {
        if (promptText) prompt.remove();
        promptText = '';
        return;
      }
      if (value.text !== promptText) {
        promptText = value.text;
        pressPrompt = value.onPress;
        prompt.set(value);
        layer.append(prompt.el);
      }
      prompt.moveTo(value.x, value.y);
    },

    /** { icon, title, text, kind } */
    toast(notice) { toasts.show(notice); },

    onSettings(handler) { changeSettings = handler; },

    /** Opens the menu with { settings, onClose }, or closes it with null. */
    menu(options) {
      menu?.remove();
      menu = null;
      if (!options) return;
      const { settings, onClose } = options;
      menu = Loom.pauseMenu({
        settings: { volume: Math.round(settings.effects * 100), music: Math.round(settings.music * 100), quality: settings.quality },
        onChange: (name, value) => {
          if (name === 'volume') changeSettings({ effects: value / 100 });
          if (name === 'music') changeSettings({ music: value / 100 });
          if (name === 'quality') changeSettings({ quality: value });
        },
        onResume: onClose,
      });
      layer.append(menu.el);
      menu.focus();
    },
  };
}
