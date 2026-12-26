import { Game } from './core/game.js';
import { loadSave } from './services/save.js';

const options = new URLSearchParams(location.search);

async function start() {
  const save = await loadSave();
  const game = new Game({
    canvas: document.getElementById('view'),
    uiRoot: document.getElementById('ui'),
    save,
    options,
  });
  // For automated tests and for looking at one frame at a time from the browser console.
  if (import.meta.env.DEV || options.has('debug')) window.game = game;
  await game.run();
}

start().catch((error) => {
  console.error(error);
  const message = document.createElement('p');
  message.style.cssText = 'position:fixed;inset:0;margin:auto;height:4em;text-align:center;color:#f3ead6;font:18px/1.5 system-ui';
  message.textContent = document.createElement('canvas').getContext('webgl2')
    ? 'The game could not start. Please reload the page.'
    : 'This game needs WebGL 2. Please try a current version of Chrome, Edge, Firefox or Safari.';
  document.body.append(message);
});
