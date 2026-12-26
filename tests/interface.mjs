/** Takes a picture of each part of the interface over the real village. */
import { withGame } from './browser.mjs';

await withGame({ query: 'skip', port: 4195, width: 1600, height: 900 }, async ({ page, step, pass, until, shot }) => {
  await page.addStyleTag({ content: 'pre { display: none }' });
  await until(() => Boolean(window.game?.village), 'entering the village');
  await page.waitForTimeout(1500); // the interface moves on the browser's own clock
  await pass(0.7);
  await step(0.1);
  // The name of the place, held at the moment when it is fully shown.
  await page.evaluate(() => {
    window.game.ui.announce(window.game.village.world.title);
    document.querySelector('.place').getAnimations().forEach((animation) => { animation.pause(); animation.currentTime = 2500; });
  });
  await shot('ui-1-arrival');
  await page.evaluate(() => {
    document.querySelector('.place')?.remove();
    const { player, companion, follow } = window.game.village;
    const { x, z } = companion.walker.position;
    player.walker.place({ x: x + 3.4, z: z + 3.6 }, Math.PI * 1.25);
    follow.snap(player.position, Math.PI * 1.12);
  });
  await pass(0.8);
  await step(0.1);
  await shot('ui-2-greet');
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(1300);
  await pass(1.4);
  await step(0.1);
  await shot('ui-3-together');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await shot('ui-4-settings');
});
