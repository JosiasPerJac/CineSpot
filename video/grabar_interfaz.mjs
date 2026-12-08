// Graba la interfaz web real (servidor en http://127.0.0.1:8765) en segmentos de video.
// Cada segmento: capturas en tiempo real con su marca de tiempo -> build/segmentos/<nombre>/
// Uso: node grabar_interfaz.mjs [nombre ...]   (sin argumentos graba todos)
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const URL_BASE = process.env.CINESPOT_URL || 'http://127.0.0.1:8765/';
const OUT = path.join(here, 'build', 'segmentos');

// Cursor simulado y rótulo de versión, inyectados solo para la grabación.
const OVERLAY = `
#vid-cursor{position:fixed;left:0;top:0;width:30px;height:30px;z-index:99999;pointer-events:none;transition:transform .7s cubic-bezier(.45,.05,.25,1);filter:drop-shadow(0 3px 4px #0006)}
#vid-cursor.click::after{content:"";position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:50%;border:3px solid #b93123;animation:vidping .45s ease-out forwards}
@keyframes vidping{from{transform:scale(.4);opacity:1}to{transform:scale(1.6);opacity:0}}
#vid-chip{position:fixed;right:24px;top:96px;z-index:99998;padding:10px 18px;border-radius:8px;background:#25201bee;color:#fff1d6;font:600 19px "DM Sans",Arial,sans-serif;box-shadow:0 8px 20px #0004;transition:opacity .3s}
#vid-chip b{color:#f0c47a;margin-right:8px}
#vid-chip.lock b{color:#9fd08f}#vid-chip.nolock b{color:#ff8f7a}
`;
const CURSOR_SVG = `<svg viewBox="0 0 24 24" width="30" height="30"><path d="M4 2l15 11-6.5 1.2L16.5 21l-3 1.4-3.7-6.9L4 20z" fill="#fff" stroke="#25201b" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

async function setup(page) {
  await page.addStyleTag({ content: OVERLAY });
  await page.evaluate(svg => {
    const c = document.createElement('div'); c.id = 'vid-cursor'; c.innerHTML = svg;
    c.style.transform = 'translate(640px,420px)'; document.body.appendChild(c);
    const chip = document.createElement('div'); chip.id = 'vid-chip'; chip.hidden = true; document.body.appendChild(chip);
  }, CURSOR_SVG);
}
async function moveTo(page, selector, { dx = 0, dy = 0, wait = 750 } = {}) {
  const box = await page.locator(selector).first().boundingBox();
  const x = box.x + box.width / 2 + dx, y = box.y + box.height / 2 + dy;
  await page.evaluate(([x, y]) => { document.getElementById('vid-cursor').style.transform = `translate(${x}px,${y}px)`; }, [x, y]);
  await page.waitForTimeout(wait);
}
async function click(page, selector, opts) {
  await moveTo(page, selector, opts);
  await page.evaluate(() => { const c = document.getElementById('vid-cursor'); c.classList.remove('click'); void c.offsetWidth; c.classList.add('click'); });
  await page.locator(selector).first().click();
}
async function chip(page, text) {
  await page.evaluate(text => {
    const el = document.getElementById('vid-chip');
    if (!text) { el.hidden = true; return; }
    el.hidden = false; el.innerHTML = text;
    el.className = /SIN Lock/.test(text) ? 'nolock' : /CON Lock/.test(text) ? 'lock' : '';
  }, text);
}
function versionChip(tipo, lock) {
  const n = { 'basico,false': 1, 'basico,true': 2, 'complejo,false': 3, 'complejo,true': 4 }[`${tipo},${lock}`];
  return `<b>Versión ${n}</b>${tipo === 'basico' ? 'Entero' : 'Diccionario'} · ${lock ? 'CON Lock' : 'SIN Lock'}`;
}
async function setLock(page, on) {
  if ((await page.locator('#use-lock').isChecked()) !== on) await click(page, 'label.switch-label', { dx: -60 });
}

async function record(page, name, seconds, actions) {
  const dir = path.join(OUT, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const frames = [];
  let recording = true;
  const start = Date.now();
  const loop = (async () => {
    while (recording) {
      const t = Date.now();
      const buf = await page.screenshot({ type: 'jpeg', quality: 90 });
      frames.push([t - start, buf]);
    }
  })();
  const result = await actions();
  const remaining = seconds * 1000 - (Date.now() - start);
  if (remaining > 0) await page.waitForTimeout(remaining);
  recording = false;
  await loop;
  // Lista para el demuxer concat de ffmpeg con la duración real de cada captura.
  let list = '';
  frames.forEach(([t, buf], i) => {
    const file = `f${String(i).padStart(5, '0')}.jpg`;
    fs.writeFileSync(path.join(dir, file), buf);
    const next = i + 1 < frames.length ? frames[i + 1][0] : seconds * 1000;
    list += `file '${file}'\nduration ${Math.max(0.001, (next - t) / 1000).toFixed(3)}\n`;
  });
  list += `file 'f${String(frames.length - 1).padStart(5, '0')}.jpg'\n`;
  fs.writeFileSync(path.join(dir, 'lista.txt'), list);
  console.log(`${name}: ${frames.length} capturas en ${seconds}s (${(frames.length / seconds).toFixed(1)} fps)`, result ?? '');
  return result;
}

async function prepararSimulador(page, { tipo, lock }) {
  await page.selectOption('#resource-type', tipo);
  if ((await page.locator('#use-lock').isChecked()) !== lock) await page.locator('label.switch-label').click();
  await page.evaluate(() => {
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('thread-count', 3); set('delay', 100);
  });
}

async function abrir(page, hash) {
  await page.goto('about:blank');
  await page.goto(URL_BASE + hash);
  await page.evaluate(() => document.fonts.ready);
  await setup(page);
}

// Demo guiada cuadro a cuadro a 30 fps usando el control de posición de la propia página.
async function recordDemo(page, name, t0, t1, fps = 30) {
  const dir = path.join(OUT, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  if ((await page.locator('#toggle-play').getAttribute('aria-pressed')) === 'true') await page.locator('#toggle-play').click();
  await page.evaluate(() => { document.getElementById('vid-cursor').style.display = 'none'; });
  const n = Math.round((t1 - t0) * fps);
  let list = '';
  for (let i = 0; i < n; i++) {
    await page.evaluate(v => { const s = document.getElementById('seek'); s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); }, t0 + i / fps);
    const file = `f${String(i).padStart(5, '0')}.jpg`;
    await page.screenshot({ path: path.join(dir, file), type: 'jpeg', quality: 90 });
    list += `file '${file}'
duration ${(1 / fps).toFixed(5)}
`;
  }
  list += `file 'f${String(n - 1).padStart(5, '0')}.jpg'
`;
  fs.writeFileSync(path.join(dir, 'lista.txt'), list);
  console.log(`${name}: ${n} cuadros (${t0}s–${t1}s de la demo)`);
}

const SEGMENTOS = {
  // 2 · Interfaz: navegar al simulador y recorrer las cuatro versiones.
  async interfaz(page) {
    await abrir(page, '#demostracion');
    await page.locator('#toggle-play').click(); // pausa la demo de fondo
    await page.waitForTimeout(400);
    return record(page, 'interfaz', 16, async () => {
      await page.waitForTimeout(900);
      await click(page, 'nav a[data-view="simulador"]');
      await page.waitForTimeout(900);
      await chip(page, versionChip('complejo', true));
      await moveTo(page, '#resource-type'); await page.waitForTimeout(500);
      await page.selectOption('#resource-type', 'basico'); await chip(page, versionChip('basico', true));
      await page.waitForTimeout(1500);
      await setLock(page, false); await chip(page, versionChip('basico', false));
      await page.waitForTimeout(1500);
      await moveTo(page, '#resource-type'); await page.waitForTimeout(300);
      await page.selectOption('#resource-type', 'complejo'); await chip(page, versionChip('complejo', false));
      await page.waitForTimeout(1500);
      await setLock(page, true); await chip(page, versionChip('complejo', true));
      await page.waitForTimeout(800);
      await moveTo(page, '#thread-count'); await page.waitForTimeout(400);
      await moveTo(page, '#delay');
    });
  },
  // 4a · Demo guiada, fase sin bloqueo (0 s – 7.6 s de la demo).
  async demo_sin_lock(page) {
    await abrir(page, '#demostracion');
    await recordDemo(page, 'demo_sin_lock', 0, 7.25);
  },
  // 4b · Ejecución real: diccionario sin Lock.
  async sim_sin_lock(page) {
    await abrir(page, '#simulador');
    await prepararSimulador(page, { tipo: 'complejo', lock: true });
    await chip(page, versionChip('complejo', true));
    await page.waitForTimeout(300);
    return record(page, 'sim_sin_lock', 13, async () => {
      await page.waitForTimeout(500);
      await setLock(page, false); await chip(page, versionChip('complejo', false));
      await page.waitForTimeout(600);
      await click(page, '.run-button');
      await page.locator('#results-table table').waitFor();
      await page.waitForTimeout(1200);
      await moveTo(page, '#run-summary', { wait: 900 });
      await page.evaluate(() => window.scrollBy({ top: 330, behavior: 'smooth' }));
      await page.waitForTimeout(900);
      await moveTo(page, '#results-table tbody tr:nth-child(1)', { dx: 120, wait: 1000 });
      return page.locator('#run-summary').innerText();
    });
  },
  // 5a · Demo guiada, fase con bloqueo (8.2 s – 15.9 s de la demo).
  async demo_con_lock(page) {
    await abrir(page, '#demostracion');
    await recordDemo(page, 'demo_con_lock', 8.2, 15.95);
  },
  // 5b · Ejecución real: diccionario con Lock.
  async sim_con_lock(page) {
    await abrir(page, '#simulador');
    await prepararSimulador(page, { tipo: 'complejo', lock: false });
    await chip(page, versionChip('complejo', false));
    await page.waitForTimeout(300);
    return record(page, 'sim_con_lock', 12, async () => {
      await page.waitForTimeout(400);
      await setLock(page, true); await chip(page, versionChip('complejo', true));
      await page.waitForTimeout(500);
      await click(page, '.run-button');
      await page.locator('#results-table table').waitFor();
      await page.waitForTimeout(1200);
      await moveTo(page, '#run-summary', { wait: 900 });
      await page.evaluate(() => window.scrollBy({ top: 330, behavior: 'smooth' }));
      await page.waitForTimeout(900);
      await moveTo(page, '#results-table tbody tr:nth-child(1)', { dx: 120, wait: 1000 });
      return page.locator('#run-summary').innerText();
    });
  },
  // 6 · Comparar las cuatro versiones.
  async comparar(page) {
    await abrir(page, '#simulador');
    await prepararSimulador(page, { tipo: 'complejo', lock: true });
    await page.evaluate(() => { location.hash = 'comparar'; });
    await page.waitForTimeout(300);
    return record(page, 'comparar', 13, async () => {
      await page.waitForTimeout(500);
      await click(page, '#compare-run');
      await page.locator('.comparison-table').waitFor();
      await page.waitForTimeout(800);
      await page.evaluate(() => window.scrollBy({ top: 260, behavior: 'smooth' }));
      await page.waitForTimeout(700);
      await moveTo(page, '.comparison-table tbody tr:nth-child(1)', { wait: 1200 });
      await moveTo(page, '.comparison-table tbody tr:nth-child(4)', { wait: 900 });
      return page.locator('#comparison-output').innerText();
    });
  },
};

const pedidos = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SEGMENTOS);
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
const page = await context.newPage();
for (const nombre of pedidos) {
  const r = await SEGMENTOS[nombre](page);
  if (r) fs.writeFileSync(path.join(OUT, nombre, 'resultado.txt'), r);
}
await browser.close();
