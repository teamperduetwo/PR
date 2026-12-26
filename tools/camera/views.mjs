/**
 * Pictures of the views a new player walks through, for judging composition.
 *
 *     npm run build && node tools/camera/views.mjs [view,view...]
 */
import { withGame } from '../../tests/browser.mjs';

// x, z, camera heading, then optionally pitch and distance.
const VIEWS = {
  start: [10, 101, 3.24],
  greet: [5.6, 94, 2.67],
  meadow: [6, 66, 3.1],
  rowan: [4, 22, 3.3],
  eggs: [2.2, 13, 3.5, 0.3, 4],
  hall: [-13, -18, 3.2],
  yard: [-36, 13, 4.6],
  river: [44, 12, 1.4],
  bridge: [50, -8.7, 1.57],
  fields: [20, 42, 1.3],
  hill: [-84, -60, 0.9],
  back: [0, 18, 0.15],
};
const ACTS = { arrival, follow: greetAndRun, fly, board };

const views = process.argv[2]?.split(',');
await withGame({ query: 'skip', port: Number(process.env.PORT ?? 4197), width: 1280, height: 720 }, async ({ page, step, until, shot }) => {
  await until(() => Boolean(window.game?.village), 'entering the village');
  await step(0.8, 2);
  await page.addStyleTag({ content: '#ui, pre { display: none !important }' });
  for (const name of views ?? [...Object.keys(ACTS), ...Object.keys(VIEWS)]) {
    if (ACTS[name]) {
      await ACTS[name](page, step);
      await shot(`view-${name}`);
      continue;
    }
    await page.evaluate(([x, z, heading, pitch = 0.2, distance = 5.4]) => {
      const { player, companion, follow } = window.game.village;
      const walk = follow.views?.walk ?? follow;
      walk.pitch = pitch;
      walk.distance = walk.wantedDistance = distance;
      player.walker.place({ x, z }, heading);
      if (companion.friend) companion.walker.place({ x: x + 2, z }, heading);
      follow.snap(player.position, heading);
    }, VIEWS[name]);
    await step(0.05);
    await shot(`view-${name}`);
  }
});

/** The first thing a new player sees. */
async function arrival(page, step) {
  await page.evaluate(() => {
    const { player, follow, world } = window.game.village;
    player.walker.place(world.spawn.position, world.spawn.heading);
    follow.snap(player.position, world.spawn.heading);
    window.game.village.enter();
  });
  await step(0.05);
}

/** The new friend runs up behind the hero, who should stay in sight. */
async function greetAndRun(page, step) {
  await page.evaluate(() => {
    const { player, companion, follow } = window.game.village;
    player.walker.place({ x: 4, z: 58 }, Math.PI);
    companion.walker.place({ x: 4, z: 61 }, Math.PI);
    companion.greet();
    follow.snap(player.position, Math.PI);
    window.game.input.held.add('KeyW');
  });
  await step(2.4, 36);
  await page.evaluate(() => window.game.input.held.clear());
}

/** There is no flying in the game yet, so a dragon is carried along a climbing turn. */
async function fly(page, step) {
  await page.evaluate(() => {
    const { village } = window.game;
    const { follow, companion: { dragon }, world, camera } = village;
    const position = dragon.object.position;
    position.set(-4, world.heightAt(-4, 92) + 9, 92);
    const subject = { position, velocity: position.clone().set(0, 2, -15), heading: Math.PI, turning: 0.35, speed: 15 };
    follow.snap(position, Math.PI);
    follow.setView('fly', subject);
    village.walkUpdate ??= village.update;
    village.update = (dt, t) => {
      subject.heading += subject.turning * dt;
      subject.velocity.set(Math.sin(subject.heading) * 15, 2, Math.cos(subject.heading) * 15);
      position.addScaledVector(subject.velocity, dt);
      dragon.object.rotation.set(0, subject.heading, 0);
      dragon.setMotion({ speed: 15, flying: true });
      dragon.update(dt, t);
      follow.update(dt, village.input, subject);
      world.update(dt, t, { camera, walkers: [] });
    };
  });
  await step(2.4, 36);
  await page.evaluate(() => { delete window.game.village.update; });
}

/** There is no battle board yet, so its place is outlined on the meadow. */
async function board(page, step) {
  const size = 14;
  await page.evaluate((side) => {
    const { follow, player, world } = window.game.village;
    const centre = player.position.clone().set(-8, world.heightAt(-8, 45), 45);
    player.walker.place({ x: -8, z: 45 + side / 2 }, Math.PI);
    follow.snap(player.position, Math.PI);
    follow.setView('board', player.walker, { seconds: 0, board: { centre, width: side, depth: side, heading: Math.PI } });
  }, size);
  await step(0.1, 2);
  await page.evaluate((side) => {
    const { camera, world } = window.game.village;
    camera.updateMatrixWorld();
    const lines = [];
    for (let i = 0; i <= 7; i += 1) {
      const at = -side / 2 + (side * i) / 7;
      for (const ends of [[[at, -side / 2], [at, side / 2]], [[-side / 2, at], [side / 2, at]]]) {
        const [a, b] = ends.map(([x, z]) => {
          const p = camera.position.clone().set(-8 + x, world.heightAt(-8, 45), 45 + z).project(camera);
          return [(p.x * 0.5 + 0.5) * innerWidth, (0.5 - p.y * 0.5) * innerHeight];
        });
        lines.push(`<path d="M${a}L${b}"/>`);
      }
    }
    document.body.insertAdjacentHTML('beforeend', `<svg id="grid" style="position:fixed;inset:0;width:100%;height:100%;stroke:#fff">${lines.join('')}</svg>`);
  }, size);
}
