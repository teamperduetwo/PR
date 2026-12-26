import { lettering } from '../../cinematic/film/lettering.js';
import { element, setText } from './element.js';

/** The first screen: the game's name while the opening loads, then what the player can do. */
export function createTitle() {
  const wire = element('div', 'wire', element('i'));
  const status = element('p', '', 'Opening the valley');
  const opening = element('div', 'opening', [status, wire]);
  const below = element('div', 'below', opening);
  const name = element('h1', 'name', [], lettering(import.meta.env.VITE_GAME_NAME.toUpperCase()));
  const root = element('main', 'title-screen', [name, element('p', 'line', 'Where the wheat stands gold in winter'), below]);

  return {
    root,
    setProgress(value) {
      wire.style.setProperty('--v', value);
      setText(status, value < 1 ? 'Opening the valley' : 'Almost there');
    },
    /** Shows the choices, [{ id, text, stay }], and resolves with the id of the one that starts the game. */
    choose(choices, onStay) {
      return new Promise((resolve) => {
        const buttons = choices.map(({ id, text, stay }) => {
          const button = element('button', '', text);
          button.addEventListener('click', () => {
            if (stay) onStay(id, button);
            else resolve(id);
          });
          return button;
        });
        below.replaceChildren(element('nav', 'choices', buttons));
        buttons[0].focus();
      });
    },
    leave() {
      if (root.inert) return;
      root.classList.add('leaving');
      root.inert = true;
      setTimeout(() => root.remove(), 800);
    },
  };
}
