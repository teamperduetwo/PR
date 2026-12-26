/** Makes an element. Children may be elements or text; `html` is only for our own drawings. */
export function element(tag, className = '', children = [], html = '') {
  const node = document.createElement(tag);
  node.className = className;
  if (html) node.innerHTML = html;
  node.append(...[children].flat());
  return node;
}

export const key = (name) => element('kbd', 'key', name);

/** Changes the text only when it is different, so that calls on every frame cost nothing. */
export function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

/** Starts a CSS animation again. */
export function replay(node, className = 'fresh') {
  node.classList.remove(className);
  void node.offsetWidth;
  node.classList.add(className);
}

/** An ear of wheat lying on its side: our mark between a heading and what follows. */
export const leaf = () => {
  const grain = (x, y, turn) => `<path transform="translate(${x} ${y}) rotate(${turn})" d="M0 0C4-3 9-3.4 14 0 9 3.4 4 3 0 0z"/>`;
  let grains = grain(100, 10, 0) + grain(100, 10, 180);
  for (let i = 0; i < 4; i += 1) {
    const x = 121 + i * 9;
    grains += grain(x, 9.4, -38) + grain(x, 10.6, 38) + grain(200 - x, 9.4, 218) + grain(200 - x, 10.6, 142);
  }
  return element('div', '', [], `<svg class="leaf" viewBox="0 0 200 20" aria-hidden="true">${grains}<path d="M0 9.6h50v.8H0zM150 9.6h50v.8h-50z" opacity=".7"/></svg>`).firstChild;
};
