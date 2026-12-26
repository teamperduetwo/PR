import './standin.css';

const element = (tag, className, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });

/** Plain replacement for the interface. It also shows every call that the game makes. */
export async function create({ root }) {
  const ui = element('div', 'standin-ui');
  const title = element('div', 'title');
  const start = element('button', '', 'Play');
  title.append(start);
  const skip = element('div', 'skip card', 'Hold Space to skip');
  const goal = element('div', 'goal card');
  const keys = element('div', 'keys card', 'WASD to move, drag to look, scroll to zoom, Shift to walk, Space to jump, Esc for menu');
  const prompt = element('div', 'prompt card');
  const toast = element('div', 'toast card');
  toast.setAttribute('role', 'status');
  const menu = element('div', 'menu card');
  const parts = [title, skip, goal, keys, prompt, toast, menu];
  parts.forEach((part) => { part.hidden = true; });
  ui.append(...parts);
  root.append(ui);

  const setText = (part, text) => {
    if (part.textContent !== (text ?? '')) part.textContent = text ?? '';
    part.hidden = !text;
  };
  let hideToast;
  let changeSettings = () => {};

  const field = (label, input, name, read) => {
    const wrapper = element('label', '', label);
    input.addEventListener('input', () => changeSettings({ [name]: read(input) }));
    wrapper.append(input);
    return wrapper;
  };
  const volume = (label, name, value) => {
    const input = Object.assign(element('input'), { type: 'range', min: 0, max: 1, step: 0.05, value });
    return field(label, input, name, (range) => Number(range.value));
  };

  return {
    /** Shows the first screen. Resolves inside the click that starts the game, so sound can begin. */
    title() {
      title.hidden = false;
      start.focus();
      return new Promise((resolve) => {
        start.addEventListener('click', () => { title.hidden = true; resolve('film'); }, { once: true });
      });
    },
    /** `held` is how far the skip key is held down, 0 to 1, or null when there is nothing to skip. */
    showSkip(held) { skip.hidden = held === null; },
    showHud(visible) { goal.hidden = !visible || !goal.textContent; },
    showControls(visible) { keys.hidden = !visible; },
    setGoal(value) { setText(goal, value.title); },
    setOpening() {},
    closeTitle() {},
    setCompass() {},
    setCompanion() {},
    announce() {},
    /** { key, text, x, y, onPress }, with x and y in pixels on the screen, or null for none. */
    setPrompt(value) {
      setText(prompt, value && `${value.key}: ${value.text}`);
      if (value) prompt.style.translate = `calc(${value.x}px - 50%) calc(${value.y}px - 100%)`;
    },
    toast({ title: heading, text = '' }) {
      setText(toast, `${heading} ${text}`);
      clearTimeout(hideToast);
      hideToast = setTimeout(() => { toast.hidden = true; }, 5000);
    },
    onSettings(handler) { changeSettings = handler; },
    /** Opens the menu with { settings, onClose }, or closes it with null. */
    menu(options) {
      menu.hidden = !options;
      if (!options) return;
      const { settings, onClose } = options;
      const quality = element('select');
      for (const value of ['low', 'medium', 'high']) quality.add(new Option(value, value));
      quality.value = settings.quality;
      const calm = Object.assign(element('input'), { type: 'checkbox', checked: settings.reducedMotion });
      const close = element('button', '', 'Back to the game');
      close.onclick = onClose;
      menu.replaceChildren(
        volume('Music', 'music', settings.music),
        volume('Effects', 'effects', settings.effects),
        field('Graphics', quality, 'quality', (select) => select.value),
        field('Less camera motion', calm, 'reducedMotion', (box) => box.checked),
        close,
      );
      close.focus();
    },
  };
}
