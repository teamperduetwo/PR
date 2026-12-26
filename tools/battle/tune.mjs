/**
 * Nudges each dragon's health and damage until none stands out, and writes them to dragons.js.
 *   node tools/battle/tune.mjs [passes=6] [matches=600]
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const option = (name, fallback) => Number(process.argv.find((a) => a.startsWith(`${name}=`))?.split('=')[1] ?? fallback);
const file = new URL('../../src/battle/rules/dragons.js', import.meta.url).pathname;
const balance = new URL('./balance.mjs', import.meta.url).pathname;
const to = (value, step) => Math.round(value / step) * step;

for (let pass = 1; pass <= option('passes', 6); pass += 1) {
  const out = JSON.parse(execFileSync('node', [balance, `matches=${option('matches', 600)}`, 'json=1'], { maxBuffer: 1e8 }));
  let source = readFileSync(file, 'utf8');
  const shares = [];
  for (const [id, row] of Object.entries(out.dragons)) {
    const share = row.top / row.n;
    shares.push(share);
    const factor = 1 - (share - 0.5) * 0.65;
    source = source.replace(/dragon\('\w+', '\w+', '([^']+)', \{([^}]*)\}/g, (line, name, stats) => {
      if (name.toLowerCase().replace(' ', '') !== id) return line;
      return line.replace(stats, stats
        .replace(/hp: (\d+)/, (_, hp) => `hp: ${to(hp * factor, 10)}`)
        .replace(/damage: (\d+)/, (_, damage) => `damage: ${to(damage * factor, 1)}`));
    });
  }
  writeFileSync(file, source);
  console.log(`pass ${pass}: top half from ${(100 * Math.min(...shares)).toFixed(1)}% to ${(100 * Math.max(...shares)).toFixed(1)}%`);
}
