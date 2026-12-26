/** The way from the village to the battle, until the village has a place for it. */
export function openDoor(root, onEnter) {
  const button = Object.assign(document.createElement('button'), { textContent: 'Clan battles', type: 'button' });
  button.style.cssText = `position:absolute;right:24px;top:24px;pointer-events:auto;cursor:pointer;padding:11px 22px;color:#ece5d3;
    background:#1b130ce6;border:1px solid #e0b75c;font:700 17px/1.3 var(--text)`;
  button.addEventListener('click', onEnter);
  root.append(button);
  return button;
}
