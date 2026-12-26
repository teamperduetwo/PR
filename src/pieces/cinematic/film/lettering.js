// The Goldvale title, drawn from scratch: chisel-cut capitals with flared ends. The O is a grain of wheat,
// the A is an open gable. To rename the game, change the word; add a letter by adding a shape below.
const stem = (x0, y0, x1, y1, w = 13, a = 1.75, b = 1.75) => { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), nx = -dy / l * w / 2, ny = dx / l * w / 2, mx = (x0 + x1) / 2, my = (y0 + y1) / 2; return `M${x0 + nx * a} ${y0 + ny * a}Q${mx + nx * .55} ${my + ny * .55} ${x1 + nx * b} ${y1 + ny * b}L${x1 - nx * b} ${y1 - ny * b}Q${mx - nx * .55} ${my - ny * .55} ${x0 - nx * a} ${y0 - ny * a}Z`; };
const L = {
  G: [84, 'M80 16C68 4 52 -2 41 2C16 8 2 30 2 52C2 78 20 102 46 102C60 102 72 97 80 90L80 54L50 54L46 61L66 61L66 84C60 89 54 91 48 91C30 91 17 74 17 51C17 30 29 12 45 12C56 12 66 18 74 27Z'],
  O: [82, 'M41 -7C55 14 80 28 80 51C80 76 56 88 41 109C26 88 2 76 2 51C2 28 27 14 41 -7ZM41 16C33 28 17 35 17 51C17 67 33 74 41 87C49 74 65 67 65 51C65 35 49 28 41 16Z'],
  L: [60, stem(14, 0, 14, 100) + stem(8, 95, 56, 95, 10, 1, 2.3)],
  D: [84, stem(14, 0, 14, 100) + '|M14 0L36 0C63 3 82 24 82 50C82 76 63 97 36 100L14 100L14 90L33 89C53 86 67 71 67 50C67 29 53 14 33 11L14 10Z'],
  V: [84, stem(8, 0, 43, 103, 14, 1.8, .55) + stem(78, 0, 43, 103, 9, 2.2, .7)],
  A: [84, stem(43, -4, 6, 100, 9, .7, 2.2) + stem(43, -4, 78, 100, 14, .55, 1.8) + 'M43 58L51 73L43 88L35 73Z'],
  E: [62, stem(14, 0, 14, 100) + stem(8, 5, 56, 5, 10, 1, 2.2) + stem(16, 50, 47, 50, 9, .8, 2) + stem(8, 95, 58, 95, 10, 1, 2.3)],
};
export const NAME = 'GOLDVALE';
export function lettering(word = NAME, gap = 13) { let x = 8, d = ''; for (const c of word) { const g = L[c]; if (!g) throw new Error('No shape for ' + c); for (const part of g[1].split('|')) d += `<path transform="translate(${x} 12)" d="${part}"/>`; x += g[0] + gap; } return `<svg viewBox="0 0 ${x} 126" role="img" aria-label="${word[0] + word.slice(1).toLowerCase()}" fill="currentColor">${d}</svg>`; }
