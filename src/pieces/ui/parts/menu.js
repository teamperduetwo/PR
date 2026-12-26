import { element, leaf } from './element.js';

const PICTURE = { low: 'Faster', medium: 'Balanced', high: 'Finest' };

/** The settings panel. `onChange` gets only the setting that changed. */
export function createMenu({ settings, onChange, onClose, closeText }) {
  const slider = (label, name) => {
    const input = Object.assign(document.createElement('input'), {
      type: 'range', min: 0, max: 100, step: 5, value: Math.round(settings[name] * 100),
    });
    const value = element('output');
    const show = () => {
      value.textContent = input.value;
      input.style.setProperty('--v', `${input.value}%`);
    };
    input.addEventListener('input', () => {
      show();
      onChange({ [name]: input.value / 100 });
    });
    show();
    return element('label', 'setting', [element('span', '', label), input, value]);
  };

  const levels = Object.entries(PICTURE).map(([level, label]) => {
    const button = element('button', '', label);
    button.ariaPressed = String(level === settings.quality);
    button.addEventListener('click', () => {
      levels.forEach((other) => { other.ariaPressed = String(other === button); });
      onChange({ quality: level });
    });
    return button;
  });
  const picture = element('div', 'setting', [element('span', '', 'Picture'), element('div', 'choice', levels)]);

  const close = element('button', 'act', closeText);
  close.addEventListener('click', onClose);
  const panel = element('section', 'panel', [
    element('h2', '', 'Settings'), leaf(), slider('Music', 'music'), slider('Sounds', 'effects'), picture, close,
  ]);
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', 'Settings');
  return { root: element('div', 'veil', panel), focus: () => close.focus({ focusVisible: false }) };
}
