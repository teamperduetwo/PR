/** Plays the lesson and a ranked match of clan battles, goes to the village and comes back. */
import assert from 'node:assert/strict';
import { withGame } from './browser.mjs';

await withGame({ query: 'battle&standin=all', port: 4197, width: 1280, height: 720 }, async ({ page, step, until, shot }) => {
  await page.addStyleTag({ content: 'pre { display: none }' });
  await until(() => window.game.stage?.phase === 'hall', 'opening the deck');

  /** Moves the battle on without drawing every frame. */
  const run = (seconds) => page.evaluate((count) => {
    const { game } = window;
    for (let i = 0; i < count; i += 1) {
      game.time += 0.05;
      game.env.time.value = game.time;
      game.stage.update(0.05, game.time);
    }
  }, seconds * 20);
  const picture = async (name) => {
    await step(0.02);
    await shot(name);
  };
  const phase = () => page.evaluate(() => window.game.stage.phase);
  const lesson = () => page.evaluate(() => document.querySelector('.battle .lesson')?.textContent);
  const plan = () => page.evaluate(() => window.game.stage.plan.map(({ id, x, z }) => ({ id, x, z })));
  /** Where a place on the ground is on the screen, in metres from the player's camp or from the middle. */
  const onScreen = (dx, dz, fromCamp = true) => page.evaluate(([x, z, camp]) => {
    const { match, ground, camera } = window.game.stage;
    const from = camp ? match.camp(0) : { x: 0, z: 0 };
    const at = camera.position.clone().set(from.x + x, ground.heightAt(from.x + x, from.z + z), from.z + z).project(camera);
    return [(at.x * 0.5 + 0.5) * innerWidth, (0.5 - at.y * 0.5) * innerHeight];
  }, [dx, dz, fromCamp]);
  /** Plays to the end with teams suggested by the game. */
  const finish = async () => {
    for (let i = 0; i < 80; i += 1) {
      const now = await phase();
      if (now === 'place') {
        await page.click('[data-do=auto]');
        await page.click('[data-do=ready]');
      } else if (now === 'fight') {
        if (await page.isVisible('[data-do=hurry]')) await page.click('[data-do=hurry]');
        await run(12);
      } else if (now === 'recap') {
        const card = page.locator('.panel .card').first();
        if (await card.isVisible()) await card.click();
        await page.click('[data-do=next]');
      } else return;
    }
    assert.fail('the match did not end');
  };

  await step(1.2, 3);
  await run(2);
  await picture('battle-1-deck');

  await page.click('[data-do=lesson]');
  await run(3);
  assert.match(await lesson(), /Choose a dragon/);
  await page.click('.deck .pic >> nth=0');
  await page.mouse.click(...await onScreen(1, 2));
  await page.click('.deck .pic >> nth=1');
  await page.mouse.click(...await onScreen(-3, -1));
  const [, second] = await plan();
  assert.ok(second, 'two dragons were placed');
  const camp = await page.evaluate(() => window.game.stage.match.camp(0));
  const [x, y] = await onScreen(second.x - camp.x, second.z - camp.z);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 90, y + 10, { steps: 3 });
  await page.mouse.up();
  assert.notDeepEqual((await plan())[1], second, 'dragging moves a dragon');
  await page.keyboard.press('Digit1');
  assert.match(await lesson(), /Ready/);
  await run(0.5);
  await picture('battle-2-placing');
  await page.click('[data-do=ready]');
  await run(6);
  await page.keyboard.press('KeyF');
  await page.mouse.click(...await onScreen(3, 3, false));
  assert.equal(await page.evaluate(() => window.game.stage.horn), 'used');
  await run(1);
  await picture('battle-3-fight');
  await finish();
  await picture('battle-4-end');
  assert.equal(await page.evaluate(() => window.game.save.battle.lessonDone), true);

  await page.click('[data-do=hall]');
  await page.click('[data-do=ranked]');
  await finish();
  assert.equal(await page.evaluate(() => window.game.save.ranked.matches), 1);
  await page.keyboard.press('Escape');
  await picture('battle-5-menu');
  assert.equal(await page.evaluate(() => window.game.paused), true, 'Escape opens the menu');
  await page.keyboard.press('Escape');

  await page.click('[data-do=hall]');
  await page.click('[data-do=leave]');
  await until(() => window.game.village && window.game.stage === window.game.village && window.game.fade === 0, 'going to the village');
  await picture('battle-6-village');
  await page.click('text=Clan battles');
  await until(() => window.game.stage.phase === 'hall', 'coming back');
});
console.log('Clan battles work: lesson, ranked match, menu, village and back.');
