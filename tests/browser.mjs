import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { preview } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
export const OUTPUT = new URL('./output/', import.meta.url).pathname;

/**
 * Serves dist/ from a sub-folder, as GitHub Pages does, and opens it in a browser whose
 * game clock is moved by hand. Fails on any page error, console error or missing file.
 */
export async function withGame({ query, port, width = 960, height = 540 }, play) {
  await mkdir(OUTPUT, { recursive: true });
  const server = await preview({ base: '/PR/', preview: { port }, logLevel: 'error' });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    page.setDefaultTimeout(240_000);
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    page.on('pageerror', (error) => errors.push(error.stack));
    page.on('response', (response) => response.status() >= 400 && errors.push(`${response.status()} ${response.url()}`));
    await page.goto(`http://localhost:${port}/PR/?manual&debug&${query}`);

    const step = (seconds, frames = 1) => page.evaluate(async ([s, n]) => {
      for (let i = 0; i < n; i += 1) {
        window.game.step(s / n);
        await new Promise((resolve) => setTimeout(resolve));
      }
    }, [seconds, frames]);
    /** Moves time along without drawing, for the parts that nobody looks at. */
    const pass = (seconds) => page.evaluate((s) => {
      const { view } = window.game;
      view.render = () => {};
      for (let left = s; left > 0; left -= 0.1) window.game.step(Math.min(left, 0.1));
      delete view.render;
    }, seconds);
    const until = async (condition, label) => {
      for (let i = 0; i < 1200; i += 1) {
        if (await page.evaluate(condition)) return;
        if (errors.length) break;
        await pass(0.1);
        await page.waitForTimeout(20);
      }
      assert.fail(`${label} did not happen`);
    };
    const shot = (name) => page.screenshot({ path: `${OUTPUT}${name}.png` });
    await play({ page, step, pass, until, shot });
    assert.deepEqual(errors, []);
  } catch (error) {
    if (errors.length) console.error(errors.join('\n'));
    throw error;
  } finally {
    await browser.close();
    await server.close();
  }
}
