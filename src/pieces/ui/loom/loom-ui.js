/* Loom game pieces. Each function returns { el, set(...), remove() }.
   No timers per frame, no resize or global key listeners: the game owns those.
   Text always goes in with textContent. */
import { icon, portrait } from './loom-icons.js';

const pct = v => Math.max(0, Math.min(100, v));
function h(cls, html = '', tag = 'div') { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; }
const put = (el, sel, t) => { el.querySelector(sel).textContent = t; };
const piece = (el, set = () => {}) => ({ el, set, remove: () => el.remove() });
const button = (label, cls, fn) => { const b = h('lm-btn ' + (cls || ''), '', 'button'); b.type = 'button'; b.textContent = label; if (fn) b.addEventListener('click', fn); return b; };

/** One full-screen layer. Add it above the canvas; clicks pass through except on controls. */
export function createRoot(parent = document.body) {
  const el = h('lm-root lm lm-screen'); parent.append(el);
  for (const c of ['weld', 'woad', 'madder', 'linen']) for (const s of ['hover', 'down']) el.append(h(`lm-btn ${c} is-${s}`));   // warms the hover images
  const warm = [...el.children]; warm.forEach(e => { e.style.cssText = 'position:absolute;left:-999px'; e.setAttribute('aria-hidden', 'true'); });
  setTimeout(() => warm.forEach(e => e.remove()), 3000);
  return el;
}

export function titleScreen({ title, start = 'Play', onStart }) {
  const el = h('lm-title-screen lm-on', '<h1></h1><div class="lm-band wing"></div>');
  put(el, 'h1', title); const b = button(start, 'lm-call', onStart); el.append(b);
  return { ...piece(el), focus: () => b.focus() };
}

/** Hold-to-skip. The game calls setProgress(0..1) while the key is held. */
export function skipHint({ key = 'Space', text = 'Hold to skip' } = {}) {
  const el = h('lm-hint lm-pin lm-br', '<span><span class="lm-hold"><span class="lm-key"></span></span><b></b></span>');
  put(el, '.lm-key', key); put(el, 'b', text);
  return { ...piece(el), setProgress: p => el.querySelector('.lm-hold').style.setProperty('--p', pct(p * 100)) };
}

function plate(cls, size, pic, o, bars) {
  const el = h('lm-plate ' + cls, `<div class="lm-hoop" style="--d:${size}">${portrait(pic)}</div><div class="side"><div class="lm-row lm-between"><b class="lm-head"></b><span class="lm-small lm-soft"></span></div>${bars.map(([k, i, c, n]) => `<div class="lm-row" ${k == 'health' ? 'style="--i:#ff9a84"' : ''}>${icon(i, n)}<div class="lm-bar ${c}" data-b="${k}" role="meter" aria-label="${n}" aria-valuemin="0" aria-valuemax="100" style="--h:${k == 'health' ? 26 : 20}"><u></u><i></i></div></div>`).join('')}</div>`);
  const set = v => {
    if (v.name != null) put(el, '.lm-head', v.name);
    if (v.level != null) put(el, '.lm-soft', 'Level ' + v.level);
    for (const [k] of bars) if (v[k] != null) { const b = el.querySelector(`[data-b=${k}]`), n = pct(v[k]); b.style.setProperty('--v', n); b.style.setProperty('--g', n); b.setAttribute('aria-valuenow', Math.round(n)); }
  };
  set(o); return piece(el, set);
}
/** Dragon first and largest, bottom left. */
export const dragonPanel = o => plate('lm-pin lm-bl', 190, o.portrait || 'marigale', o, [['health', 'heart', '', 'Health'], ['bond', 'bond', 'leaf', 'Bond']]);
/** The player sits just above the dragon, smaller. */
export const playerPanel = o => { const p = plate('small lm-pin', 116, 'keeper', o, [['health', 'heart', '', 'Health']]); p.el.style.cssText = 'left:calc(var(--u)*56);bottom:calc(var(--u)*262)'; return p; };

export function coins(n = 0) {
  const el = h('lm-chip lm-pin lm-tr', icon('bead', 'Beads') + '<b></b>'), set = v => put(el, 'b', v.toLocaleString('en-US'));
  set(n); return piece(el, set);
}

export function goal(o) {
  const el = h('lm-goal lm-pin lm-tl lm-hang', '<div class="cord"></div><div class="lm-panel"><div class="in"><h3 class="lm-head"></h3><div class="lm-row" style="margin-top:calc(var(--u)*12)"><div class="lm-bar weld"><i></i></div><span data-n></span></div></div></div>');
  let s = { value: 0, max: 1 };
  const set = v => { s = { ...s, ...v }; put(el, 'h3', s.text || ''); put(el, '[data-n]', `${s.value} of ${s.max}`); el.querySelector('.lm-bar').style.setProperty('--v', pct(s.value / s.max * 100)); };
  set(o); return piece(el, set);
}

/** "E Pick up egg". moveTo takes screen pixels, so the game can project a 3D point. */
export function interact({ key = 'E', text, onPress }) {
  const el = h('lm-prompt lm-float lm-focus', '<span class="lm-key"></span><b></b>', 'button'); el.type = 'button';
  if (onPress) el.addEventListener('click', onPress);
  const set = v => { if (v.key) put(el, '.lm-key', v.key); if (v.text) put(el, 'b', v.text); };
  set({ key, text });
  return { ...piece(el, set), moveTo: (x, y) => { el.style.transform = `translate(${x}px,${y}px)`; }, show: on => { el.style.visibility = on ? '' : 'hidden'; } };
}

/** controlsHint([['WASD','Walk'],['Shift','Run']]) */
export function controlsHint(list) {
  const el = h('lm-hint lm-pin lm-bc');
  for (const [k, t] of list) { const s = h('', '<span class="lm-key"></span><b></b>', 'span'); put(s, '.lm-key', k); put(s, 'b', t); el.append(s); }
  return piece(el);
}

export function toasts() {
  const el = h('lm-toasts lm-pin lm-br'); el.setAttribute('aria-live', 'polite');
  return { ...piece(el), show({ icon: i = 'speech', title, text = '', kind = '', ms = 4000 }) {
    const e = h('lm-notice lm-pull ' + kind, icon(i) + '<div><b></b><span></span></div>'); put(e, 'b', title); put(e, 'div span', text);
    el.append(e); while (el.children.length > 2) el.firstChild.remove(); setTimeout(() => e.remove(), ms);
  } };
}

/* keeps Tab inside an open menu */
function trap(el) { el.addEventListener('keydown', e => { if (e.key != 'Tab') return; const f = [...el.querySelectorAll('button,input')], a = f[0], z = f.at(-1); if (e.shiftKey && document.activeElement == a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement == z) { e.preventDefault(); a.focus(); } }); }

/** Talking or a choice. The first choice is the yellow one. */
export function dialog({ name, text, portrait: pic, choices = [{ label: 'Continue' }] }) {
  const el = h('lm-talk lm-panel linen lm-pin lm-bc lm-on', `<div class="in"><div class="who">${pic ? `<div class="lm-hoop" style="--d:150">${portrait(pic)}</div>` : ''}<div><h2 class="lm-title"></h2><p style="margin:calc(var(--u)*8) 0 0"></p></div></div><div class="lm-row" style="justify-content:flex-end"></div></div>`);
  put(el, 'h2', name); put(el, 'p', text); el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', name);
  const row = el.querySelector('.in>.lm-row'); [...choices].map((c, i) => button(c.label, i ? 'linen' : '', c.onPick)).reverse().forEach(b => row.append(b));
  trap(el); return { ...piece(el), focus: () => row.lastChild.focus() };
}

/** onChange(name, value): volume and music are 0 to 100, quality is low, medium or high. */
export function pauseMenu({ settings = {}, onChange = () => {}, onResume, onQuit }) {
  const s = { volume: 80, music: 60, quality: 'medium', ...settings };
  const el = h('lm-shade', '<div class="lm-menu lm-panel linen lm-hang" role="dialog" aria-modal="true" aria-label="Paused"><div class="in"><h2 class="lm-title">Taking a rest</h2></div></div>'), box = el.querySelector('.in');
  for (const [k, n] of [['volume', 'Sound'], ['music', 'Music']]) {
    const r = h('lm-set', '<span></span><input type="range" class="lm-range lm-focus" min="0" max="100"><output></output>', 'label'), i = r.querySelector('input'); put(r, 'span', n); i.value = s[k]; put(r, 'output', s[k]);
    i.addEventListener('input', () => { put(r, 'output', i.value); onChange(k, +i.value); }); box.append(r);
  }
  const q = h('lm-set', '<span>Picture</span><div class="lm-pick" role="radiogroup" aria-label="Picture quality"></div>'), g = q.querySelector('.lm-pick');
  for (const [v, n] of [['low', 'Faster'], ['medium', 'Balanced'], ['high', 'Prettier']]) { const b = h('lm-focus', '', 'button'); b.type = 'button'; b.textContent = n; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', s.quality == v); b.addEventListener('click', () => { [...g.children].forEach(c => c.setAttribute('aria-checked', c == b)); onChange('quality', v); }); g.append(b); }
  box.append(q); const go = button('Keep playing', '', onResume); box.append(go); if (onQuit) box.append(button('Leave game', 'linen', onQuit));
  trap(el); return { ...piece(el), focus: () => go.focus() };
}
