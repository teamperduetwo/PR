// Takes pictures of the lab: node tools/world/shoot.mjs <out folder> <view,view> [width] [height] [query]
import { createServer } from 'vite';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = createRequire('/opt/node22/lib/node_modules/')('playwright'); }
const [out, views, w = 1280, h = 720, query = ''] = process.argv.slice(2);
const server = await createServer({ server: { port: 0, fs: { strict: false } }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) console.log(m.text().slice(0, 1500)); }); page.on('pageerror', (e) => console.log('PAGE', e.message));
await page.goto(`http://localhost:${server.httpServer.address().port}/tools/world/lab.html?still&${query}`);
try {
  await page.waitForFunction(() => window.lab, null, { timeout: 240000 }); console.log('ready ms', await page.evaluate(() => Math.round(lab.ready)));
  for (const v of views.split(',')) {
    const t = Date.now(), info = await page.evaluate((n) => lab.shot(n, 2), v);
    const data = await page.evaluate(() => lab.renderer.domElement.toDataURL('image/jpeg', 0.93));
    (await import('node:fs')).writeFileSync(`${out}/${v}.jpg`, Buffer.from(data.split(',')[1], 'base64')); console.log(v, JSON.stringify(info), `${Date.now() - t}ms`);
  }
} finally { await browser.close(); await server.close(); }
