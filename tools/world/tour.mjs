// Walks the finished game to a few places and photographs the landscape there. Needs `npm run build` first.
//   node tools/world/tour.mjs [place,place]
import { withGame } from '../../tests/browser.mjs';

const PLACES = { arrival: [10, 101, 3.24], river: [50, 24, 2.3], woods: [2, -104, 3.0], green: [8, 34, 3.4], hill: [-62, -42, -0.9], bridge: [48, -9, 1.6], mound: [-84, -52, 1.2], barley: [24, 108, -1.9] };
const wanted = process.argv[2]?.split(',') ?? Object.keys(PLACES);
await withGame({ query: 'skip', port: 4300 + (process.pid % 500), width: 1280, height: 720 }, async ({ page, step, until, shot }) => {
  await until(() => Boolean(window.game?.village), 'entering the village');
  for (const name of wanted) {
    await page.evaluate(([x, z, heading]) => { const { player, follow } = window.game.village; player.walker.place({ x, z }, heading); follow.snap(player.position, heading); document.getElementById('ui').style.display = 'none'; }, PLACES[name]);
    await step(2.5, 1); await step(0.1, 1); await shot(`world-${name}`);
    console.log(name, await page.evaluate(() => { const { calls, triangles } = window.game.view.renderer.info.render; return `${calls} draws, ${(triangles / 1e6).toFixed(2)}M triangles`; }));
  }
});
