// Renderiza las escenas animadas cuadro a cuadro (30 fps) y las imágenes de subtítulos.
// Uso: node render_escenas.mjs            -> build/escenas/<escena>/fNNNNN.jpg y build/subtitulos/NN.png
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const guion = JSON.parse(fs.readFileSync(path.join(here, 'guion.json'), 'utf8'));
const FPS = 30;
const soloSubs = process.argv.includes('--solo-subtitulos');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(pathToFileURL(path.join(here, 'escenas.html')).href);
await page.evaluate(() => document.fonts.ready);

if (!soloSubs) {
  for (const escena of guion.escenas) {
    for (const clip of escena.clips.filter(c => c.escena)) {
      const dir = path.join(here, 'build', 'escenas', clip.escena);
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      const n = Math.round(clip.duracion * FPS);
      for (let i = 0; i < n; i++) {
        await page.evaluate(([s, t]) => window.render(s, t), [clip.escena, i / FPS]);
        await page.screenshot({ path: path.join(dir, `f${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 92 });
      }
      console.log(`${clip.escena}: ${n} cuadros`);
    }
  }
}

const subs = path.join(here, 'build', 'subtitulos');
const trozosFile = path.join(subs, 'trozos.json');
if (fs.existsSync(trozosFile)) {
  const trozos = JSON.parse(fs.readFileSync(trozosFile, 'utf8'));
  for (const f of fs.readdirSync(subs).filter(f => f.endsWith('.png'))) fs.rmSync(path.join(subs, f));
  for (const [i, tr] of trozos.entries()) {
    await page.evaluate(([v, t]) => window.subtitle(v, t), [tr.voz, tr.texto]);
    await page.locator('#sub span').screenshot({ path: path.join(subs, `${String(i).padStart(2, '0')}.png`), omitBackground: true });
  }
}
const k = fs.existsSync(trozosFile) ? JSON.parse(fs.readFileSync(trozosFile, 'utf8')).length : 0;
console.log(`subtítulos: ${k}`);
await browser.close();
