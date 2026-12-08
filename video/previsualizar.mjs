// Toma fotos sueltas de las escenas animadas para revisarlas: node previsualizar.mjs intro:2 intro:10 ...
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const out = path.join(here, 'build', 'preview');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(pathToFileURL(path.join(here, 'escenas.html')).href);
await page.evaluate(() => document.fonts.ready);
for (const arg of process.argv.slice(2)) {
  const [name, t] = arg.split(':');
  await page.evaluate(([n, s]) => window.render(n, s), [name, Number(t)]);
  await page.waitForTimeout(80);
  const file = path.join(out, `${name}-${t}.jpg`);
  await page.screenshot({ path: file, type: 'jpeg', quality: 80 });
  console.log(file);
}
await browser.close();
