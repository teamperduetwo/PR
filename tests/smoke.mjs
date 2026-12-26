/**
 * Plays the opening from title to village in a real browser, with its clock under test control.
 * Run `npm run build` first. Pictures go to tests/output/. Fails on any page or console error.
 */
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { preview } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUTPUT = new URL('./output/', import.meta.url).pathname;
await mkdir(OUTPUT, { recursive: true });

// Served from a sub-folder, as on GitHub Pages.
const server = await preview({ base: '/PR/', preview: { port: 4199 }, logLevel: 'error' });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(error.stack));
  page.on('requestfailed', (request) => errors.push(`failed: ${request.url()}`));
  page.on('response', (response) => response.status() >= 400 && errors.push(`${response.status()} ${response.url()}`));

  const step = (seconds, frames = 1) => page.evaluate(async ([s, n]) => {
    for (let i = 0; i < n; i += 1) {
      window.game.step(s / n);
      await new Promise((resolve) => setTimeout(resolve));
    }
  }, [seconds, frames]);
  const stepUntil = async (condition, label) => {
    for (let i = 0; i < 600; i += 1) {
      if (await page.evaluate(condition)) return;
      await step(0.1);
      if (errors.length) break;
    }
    assert.fail(`${label} did not happen`);
  };
  const shot = (name) => page.screenshot({ path: `${OUTPUT}${name}.png` });

  await page.goto('http://localhost:4199/PR/?manual&debug');
  const play = page.getByRole('button', { name: /play|start|begin/i });
  await play.waitFor();
  await step(1, 4);
  await shot('1-title');
  await play.click();
  await step(2, 4);
  await shot('2-cinematic');
  await page.keyboard.press('Space');
  await step(0.8, 4);
  await shot('3-loading');
  await stepUntil(() => Boolean(window.game.village), 'entering the village');
  await step(1, 4);
  await shot('4-village');

  const position = () => page.evaluate(() => window.game.village.player.position.toArray());
  const before = await position();
  await page.keyboard.down('KeyW');
  await step(1, 20);
  await page.keyboard.up('KeyW');
  await step(0.6, 8);
  const after = await position();
  const walked = Math.hypot(after[0] - before[0], after[2] - before[2]);
  assert.ok(walked > 2, `the hero walked only ${walked.toFixed(2)} m`);

  // Put the hero beside the dragon and greet it.
  await page.evaluate(() => {
    const { player, companion } = window.game.village;
    const { x, z } = companion.walker.position;
    player.walker.place({ x: x + 1.8, z: z + 1.8 }, player.walker.heading);
  });
  await step(1.2, 12);
  await shot('5-prompt');
  await page.keyboard.press('KeyE');
  await step(0.6, 6);
  await page.waitForTimeout(700); // the notice slides in on the browser's own clock
  await shot('6-dragon');
  assert.equal(await page.evaluate(() => window.game.village.companion.friend), true, 'the dragon became a friend');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  await shot('7-menu');
  assert.equal(await page.evaluate(() => window.game.paused), true, 'Escape opens the menu');
  assert.deepEqual(errors, []);
  console.log('The opening, village, dragon and menu all work.');
} catch (error) {
  if (errors.length) console.error(errors.join('\n'));
  throw error;
} finally {
  await browser.close();
  await server.close();
}
