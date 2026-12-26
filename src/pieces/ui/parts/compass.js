import { element, setText } from './element.js';

const WIDTH = 760; // interface units, see --u
const PER_DEGREE = WIDTH / 150;
const LETTERS = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
const EDGE = 0.4; // how far from the middle a mark may go, as a share of the width

const MARKS = {
  dragon: '<svg viewBox="0 0 36 36" fill="currentColor"><path d="M18 5C10 9 5 14 3 18c2 4 7 9 15 13 8-4 13-9 15-13-2-4-7-9-15-13zm0 4.500c5.500 3 9 6 11 8.500-2 2.500-5.500 5.500-11 8.500C12.500 23.500 9 20.500 7 18c2-2.500 5.500-5.500 11-8.500z"/><path d="M18 10c3 5 3 11 0 16-3-5-3-11 0-16z"/></svg>',
};

/** A strip of sky directions. North is up the valley, towards the mountains. */
export function createCompass() {
  const root = element('div', 'compass');
  const ring = element('div', 'ring');
  for (let degree = -180; degree < 540; degree += 15) {
    const letter = LETTERS[(degree + 360) % 360];
    const mark = letter ? element('b', '', letter) : element('i');
    mark.style.left = `calc(var(--u) * ${(degree * PER_DEGREE).toFixed(1)})`;
    ring.append(mark);
  }
  root.append(ring);
  const marks = new Map();

  return {
    root,
    /** `bearing` is in radians clockwise from north. Each mark is { id, kind, bearing, distance }. */
    set(bearing, list) {
      const degrees = ((bearing * 180) / Math.PI + 360) % 360;
      ring.style.transform = `translateX(calc(var(--u) * ${(-degrees * PER_DEGREE).toFixed(2)}))`;
      for (const [id, node] of marks) {
        if (list.some((mark) => mark.id === id)) continue;
        node.remove();
        marks.delete(id);
      }
      for (const { id, kind, bearing: to, distance } of list) {
        if (!marks.has(id)) {
          marks.set(id, element('div', 'mark', element('span'), MARKS[kind]));
          root.append(marks.get(id));
        }
        const node = marks.get(id);
        const turn = ((((to - bearing) * 180) / Math.PI + 540) % 360) - 180;
        const x = Math.max(-EDGE * WIDTH, Math.min(EDGE * WIDTH, turn * PER_DEGREE));
        node.style.transform = `translateX(calc(var(--u) * ${x.toFixed(2)}))`;
        setText(node.lastChild, `${Math.round(distance)} m`);
      }
    },
  };
}
