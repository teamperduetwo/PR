/** The way from the village to the battle, until the village has a place for it. */
export function openDoor(root, onEnter) {
  const button = Object.assign(document.createElement('button'), { textContent: 'Clan battles', type: 'button' });
  button.style.cssText = `position:absolute;right:24px;top:24px;pointer-events:auto;cursor:pointer;padding:11px 22px;color:#ece5d3;
    background:#0d0f0fe6;border:1px solid #d8b25c;font:600 17px/1.3 system-ui,sans-serif`;
  button.addEventListener('click', onEnter);
  root.append(button);
  return button;
}
