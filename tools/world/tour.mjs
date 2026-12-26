// Walks the finished game to a few places and photographs the landscape there. Needs `npm run build` first.
//   node tools/world/tour.mjs [place,place]
import { withGame } from '../../tests/browser.mjs';

const PLACES = { arrival: [10, 101, 3.24], river: [50, 24, 2.3], woods: [2, -104, 3.0], green: [8, 34, 3.4], hill: [-62, -42, -0.9], bridge: [48, -9, 1.6], mound: [-84, -52, 1.2], barley: [24, 108, -1.9], meadow: [30, 34, 3.4] };
// Fixed cameras: where from (x, metres above the ground, z), what at, and the field of view.
const CAMERAS = { page: [[8.5, 4.6, 115], [3, 5.2, 0], 37], lawn: [[-10, 1.6, 30], [0, 0.5, 12], 45], wheat: [[22, 2.1, 104], [16, 0.6, 92], 45], fly: [[0, 60, 90], [0, 30, -200], 50], north: [[8, 5, 40], [40, 90, -900], 34], east: [[20, 30, 20], [900, 40, 200], 50], west: [[0, 30, 0], [-900, 40, 100], 50], south: [[0, 40, 0], [0, 30, 900], 50] };
const wanted = process.argv[2]?.split(',') ?? Object.keys(PLACES);
await withGame({ query: process.env.QUERY ?? 'skip', port: 4300 + (process.pid % 500), width: 1280, height: 720 }, async ({ page, step, until, shot }) => {
  await until(() => Boolean(window.game?.village), 'entering the village');
  for (const name of wanted) {
    if (CAMERAS[name]) {
      await page.evaluate(([c, l, fov]) => {
        const { village } = window.game; village.walk ??= village.follow.update; document.getElementById('ui').style.display = 'none';
        village.follow.update = () => { const cam = village.camera; cam.position.set(c[0], village.world.heightAt(c[0], c[2]) + c[1], c[2]); cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(...l); cam.updateMatrixWorld(); };
      }, CAMERAS[name]);
    } else {
      await page.evaluate(([x, z, heading]) => { const { village } = window.game, { player, follow } = village; if (village.walk) { follow.update = village.walk; village.camera.fov = 50; } player.walker.place({ x, z }, heading); follow.snap(player.position, heading); document.getElementById('ui').style.display = 'none'; }, PLACES[name]);
    }
    await step(2.5, 1); await step(0.1, 1); await shot(`world-${name}`);
    console.log(name, await page.evaluate(() => { const { calls, triangles } = window.game.view.renderer.info.render; return `${calls} draws, ${(triangles / 1e6).toFixed(2)}M triangles`; }));
  }
});
