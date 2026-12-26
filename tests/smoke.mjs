/** Plays the whole opening, from title to pause menu, with quick stand-ins for the pieces. */
import assert from 'node:assert/strict';
import { withGame } from './browser.mjs';

await withGame({ query: 'standin=all', port: 4199 }, async ({ page, step, until, shot }) => {
  const play = page.getByRole('button', { name: 'Play' });
  await play.waitFor();
  await step(1, 4);
  await shot('1-title');
  await play.click();
  await step(2, 4);
  await shot('2-cinematic');
  await page.keyboard.down('Space');
  await step(1, 4);
  await page.keyboard.up('Space');
  await until(() => Boolean(window.game.village), 'entering the village');
  await step(1, 4);
  await shot('3-village');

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
  await shot('4-prompt');
  await page.keyboard.press('KeyE');
  await step(0.6, 6);
  await shot('5-dragon');
  assert.equal(await page.evaluate(() => window.game.village.companion.friend), true, 'the dragon became a friend');
  await page.keyboard.press('Escape');
  await shot('6-menu');
  assert.equal(await page.evaluate(() => window.game.paused), true, 'Escape opens the menu');
});
console.log('The opening, village, dragon and menu all work.');
