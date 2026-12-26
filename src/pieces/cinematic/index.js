import { lettering } from './film/lettering.js';
import { openTheatre } from './theatre.js';
import './cinematic.css';

/** The opening film: a lone dragon crosses the frozen north and finds the golden valley. */
export async function create(context) {
  const theatre = await openTheatre(context);
  const name = document.createElement('div');
  name.className = 'film-name';
  name.innerHTML = lettering(import.meta.env.VITE_GAME_NAME.toUpperCase());
  context.root.prepend(name);
  let shown = -1;

  return {
    finished: false,
    render: (clear) => theatre.render(clear),
    resize: (...size) => theatre.resize(...size),
    play() { theatre.playFilm(); },
    seek(seconds) { theatre.time = seconds; },
    skip() { this.finished = true; },
    update(dt) {
      theatre.update(dt);
      if (theatre.mode === 'film' && theatre.filmFinished) this.finished = true;
      const opacity = this.finished ? 0 : theatre.titleOpacity;
      if (opacity !== shown) name.style.opacity = shown = opacity;
    },
    /** Called when the film ends or is skipped. */
    leave() {
      theatre.quiet(0.9);
      name.remove();
    },
    dispose() { theatre.dispose(); },
  };
}
