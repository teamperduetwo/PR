/** Plays the real opening on a clock moved by hand, and takes a picture of each part. */
import { withGame } from './browser.mjs';

await withGame({ query: 'standin=village,hero,dragon', port: 4197, width: 960, height: 540 }, async ({ page, step, pass, until, shot }) => {
  const play = page.getByRole('button', { name: 'Begin' });
  await play.waitFor();
  await page.waitForTimeout(1200);
  await pass(1);
  await step(0.1);
  await shot('film-1-title');
  await play.click();
  await pass(0.8);
  // Jumping ahead in the film is quicker than playing it.
  const at = async (seconds, name) => {
    await page.evaluate((t) => window.game.stage.seek(t), seconds);
    await step(0.05);
    await shot(name);
  };
  await at(4, 'film-2-north');
  await at(37, 'film-3-name');
  await at(46, 'film-4-wheat');
  await at(62.18, 'film-5-end');
  await until(() => window.game.stage.waiting, 'the loading screen');
  await pass(2);
  await step(0.1);
  await shot('film-6-loading');
  await until(() => window.game.progress.value === 1, 'loading everything');
  await pass(4.4);
  await step(0.1);
  await shot('film-7-loaded');
  await until(() => window.game.stage.arriving, 'the doors opening');
  await pass(3.5);
  await step(0.1);
  await shot('film-8-arrival');
  await until(() => Boolean(window.game.village), 'entering the village');
  await pass(1);
  await step(0.1);
  await shot('film-9-village');
});
