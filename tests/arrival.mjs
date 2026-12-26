/**
 * Draws the first view of the village and puts it beside the approved picture in docs/look/.
 * Look at tests/output/arrival-compare.png before you merge anything that changes the picture.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { OUTPUT, withGame } from './browser.mjs';

const CAMERA = { x: 8.5, z: 115, above: 4.6, target: [3, 5.2, 0], fov: 37 };
const CLOCK = 20; // seconds, so that wind and clouds are the same every time

const approved = (await readFile(new URL('../docs/look/arrival.webp', import.meta.url))).toString('base64');

await withGame({ query: 'skip&standin=hero,dragon', port: 4196, width: 1280, height: 720 }, async ({ page, until }) => {
  await until(() => Boolean(window.game?.village), 'entering the village');
  await page.evaluate(([view, clock]) => {
    const { game } = window;
    const stage = game.village;
    const { camera, world, player, companion } = stage;
    player.hero.object.visible = companion.dragon.object.visible = false;
    camera.position.set(view.x, world.heightAt(view.x, view.z) + view.above, view.z);
    camera.fov = view.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(...view.target);
    camera.updateMatrixWorld();
    world.update(0, clock, { camera, walkers: [] });
    game.view.render(stage, game.look, clock, 0);
    document.querySelectorAll('#ui, pre').forEach((element) => { element.hidden = true; element.style.display = 'none'; });
  }, [CAMERA, CLOCK]);
  const now = (await page.screenshot()).toString('base64');
  const { picture, difference } = await page.evaluate(async ([before, after]) => {
    const load = async (type, data) => createImageBitmap(await (await fetch(`data:image/${type};base64,${data}`)).blob());
    const images = [await load('webp', before), await load('png', after)];
    const { width, height } = images[0];
    const canvas = Object.assign(document.createElement('canvas'), { width: width * 2, height });
    const context = canvas.getContext('2d', { willReadFrequently: true });
    images.forEach((image, i) => context.drawImage(image, i * width, 0));
    const [a, b] = [0, 1].map((i) => context.getImageData(i * width, 0, width, height).data);
    let sum = 0;
    for (let i = 0; i < a.length; i += 1) sum += Math.abs(a[i] - b[i]);
    return { picture: canvas.toDataURL('image/png').split(',')[1], difference: sum / (width * height * 3) };
  }, [approved, now]);
  await writeFile(`${OUTPUT}arrival-compare.png`, Buffer.from(picture, 'base64'));
  console.log(`Average difference from the approved picture: ${difference.toFixed(2)} of 255 (left: approved, right: now)`);
});
