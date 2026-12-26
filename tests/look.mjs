/**
 * Loads the finished pieces and takes pictures of the village, with draw and triangle counts.
 * Slow without a graphics card, because it draws the full picture: allow a few minutes.
 */
import { withGame } from './browser.mjs';

await withGame({ query: 'skip', port: 4198, width: 1280, height: 720 }, async ({ page, step, until, shot }) => {
  await until(() => Boolean(window.game?.village), 'entering the village');
  await step(1, 3);
  await shot('look-1-arrival');
  await page.evaluate(() => {
    const { player, companion, follow } = window.game.village;
    const { x, z } = companion.walker.position;
    player.walker.place({ x: x + 4.2, z: z + 1.4 }, Math.PI);
    follow.snap(player.position, Math.PI * 0.85);
  });
  await step(0.4, 3);
  await shot('look-2-dragon');
  console.log(await page.evaluate(() => {
    const { render, memory } = window.game.view.renderer.info;
    return `${render.calls} draws, ${(render.triangles / 1e6).toFixed(2)}M triangles, ${memory.textures} textures, ${memory.geometries} meshes`;
  }));
});
