/** Plain loading bar. A finished loading piece can also bring its own `scene` and `camera`. */
export async function create({ root }) {
  const screen = document.createElement('div');
  screen.style.cssText = 'position:absolute;inset:0;display:grid;place-content:center;background:#1d2a30';
  const bar = document.createElement('progress');
  bar.max = 1;
  bar.setAttribute('aria-label', 'Loading the village');
  bar.style.width = '320px';
  screen.append(bar);
  return {
    async show() { root.append(screen); },
    setProgress(value) { bar.value = value; },
    update() {},
    async hide() {},
    dispose() { screen.remove(); },
  };
}
