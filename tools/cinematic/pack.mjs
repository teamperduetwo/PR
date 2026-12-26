/**
 * Turns the text files that the bake scripts write (world-data.js, dragon-data.js, keeper-data.js)
 * into the binary files that the game loads, which are a quarter smaller.
 *
 *     node tools/cinematic/pack.mjs <folder with the *-data.js files>
 */
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const from = process.argv[2];
const to = new URL('../../public/assets/cinematic/', import.meta.url);
const index = {};

/** Long strings become files; everything else goes in film.json, which names those files. */
async function pack(value, name) {
  if (typeof value === 'string' && value.length > 200) {
    await writeFile(new URL(`${name}.bin`, to), Buffer.from(value, 'base64'));
    return { file: `cinematic/${name}.bin` };
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const entries = await Promise.all(Object.entries(value).map(async ([key, part]) => [key, await pack(part, `${name}-${key}`)]));
  return Object.fromEntries(entries);
}

for (const name of ['world', 'dragon', 'keeper']) {
  const { default: data } = await import(pathToFileURL(resolve(from, `${name}-data.js`)));
  index[name] = await pack(data, name);
}
await writeFile(new URL('film.json', to), JSON.stringify(index));
