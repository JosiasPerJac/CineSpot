// Renderiza una historia de Cubo a MP4 (cuadro a cuadro, determinista) y mezcla voz, música y efectos.
//
//   node cubo/render.mjs historias/prueba.js                     -> build/cubo/prueba.mp4
//   node cubo/render.mjs historias/prueba.js --fotos 1,3.5,8      -> fotos sueltas para revisar
//   node cubo/render.mjs historias/prueba.js --desde 4 --hasta 9 --escala 0.5   -> tramo de prueba rápido
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const AQUI = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const RAIZ = path.resolve(AQUI, '..', '..');           // carpeta del repositorio (sirve /web y /video)
const BUILD = path.resolve(AQUI, '..', 'build', 'cubo');
const FFMPEG = spawnSync('python', ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())']).stdout.toString().trim();

const args = process.argv.slice(2);
const opcion = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const historiaRel = args.find(a => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--')) || 'historias/prueba.js';
const historiaAbs = path.resolve(AQUI, historiaRel);
const nombre = path.basename(historiaAbs, '.js');
const escala = Number(opcion('escala', 1));
fs.mkdirSync(BUILD, { recursive: true });

// --- servidor estático mínimo
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.json': 'application/json', '.woff2': 'font/woff2' };
const servidor = http.createServer((req, res) => {
  const ruta = path.join(RAIZ, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!ruta.startsWith(RAIZ) || !fs.existsSync(ruta) || fs.statSync(ruta).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(ruta)] || 'application/octet-stream' });
  fs.createReadStream(ruta).pipe(res);
});
await new Promise(ok => servidor.listen(0, '127.0.0.1', ok));
const puerto = servidor.address().port;
const urlHistoria = '/' + path.relative(RAIZ, historiaAbs).split(path.sep).join('/');

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: Math.round(1920 * escala), height: Math.round(1080 * escala) } });
page.on('console', m => { if (m.type() === 'error') console.error('[página]', m.text()); });
page.on('pageerror', e => console.error('[página]', e.message));
await page.goto(`http://127.0.0.1:${puerto}/video/cubo/index.html?h=${encodeURIComponent(urlHistoria)}&w=${Math.round(1920 * escala)}&hgt=${Math.round(1080 * escala)}`);
await page.waitForFunction(() => window.cubo?.listo, null, { timeout: 120000 });
const info = await page.evaluate(() => ({ duracion: window.cubo.duracion, fps: window.cubo.fps, gl: (() => { const g = document.getElementById('lienzo').getContext('webgl2'); const d = g.getExtension('WEBGL_debug_renderer_info'); return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : '?'; })() }));
console.log(`Historia: ${nombre} · ${info.duracion.toFixed(1)} s · ${info.fps} fps · GPU: ${info.gl}`);

let fotos = opcion('fotos');
if (args.includes('--tomas')) fotos = (await page.evaluate(() => window.cubo.motor.tomas.map(t => ((t.desde + t.hasta) / 2).toFixed(2)))).join(',');
if (fotos) {
  const dir = path.join(BUILD, 'fotos'); fs.mkdirSync(dir, { recursive: true });
  for (const t of fotos.split(',').map(Number)) {
    await page.evaluate(t => window.cubo.render(t), t);
    const f = path.join(dir, `${nombre}-${String(t).padStart(6, '0')}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 85 }); console.log(f);
  }
  await browser.close(); servidor.close(); process.exit(0);
}

const desde = Number(opcion('desde', 0)), hasta = Number(opcion('hasta', info.duracion));
const n = Math.round((hasta - desde) * info.fps);
const salidaVideo = path.join(BUILD, `${nombre}-video.mp4`);
const ff = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(info.fps), '-c:v', 'mjpeg', '-i', '-',
  '-vf', 'scale=1920:1080:flags=lanczos:in_range=pc:out_range=tv,format=yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', salidaVideo], { stdio: ['pipe', 'inherit', 'inherit'] });
const inicio = Date.now();
for (let i = 0; i < n; i++) {
  const t = desde + i / info.fps;
  await page.evaluate(t => window.cubo.render(t), t);
  const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
  if (!ff.stdin.write(buf)) await new Promise(ok => ff.stdin.once('drain', ok));
  if (i % 60 === 0) { const s = (Date.now() - inicio) / 1000; console.log(`  cuadro ${i}/${n} · ${(i / Math.max(s, 0.01)).toFixed(1)} cuadros/s`); }
}
ff.stdin.end(); await new Promise(ok => ff.on('close', ok));
const sonidos = (await page.evaluate(() => window.cubo.sonidos())).filter(e => e.t >= desde && e.t < hasta).map(e => ({ ...e, t: e.t - desde }));
const audio = await page.evaluate(() => window.cubo.audio);
await browser.close(); servidor.close();

// --- audio: efectos sintetizados + voz + música
const SFX = {
  pop: ['aevalsrc=0.8*sin(2*PI*(500*t+2600*t*t))*exp(-22*t):d=0.16'],
  whoosh: ['anoisesrc=d=0.45:c=pink:a=0.9', 'bandpass=f=900:w=1.2,afade=t=in:d=0.2,afade=t=out:st=0.2:d=0.25,volume=1.6'],
  moneda: ['aevalsrc=0.45*sin(2*PI*1318*t)*exp(-9*t)+0.45*sin(2*PI*1975*t)*exp(-7*(t-0.07))*gte(t\\,0.07):d=0.6'],
  brillo: ['aevalsrc=0.25*(sin(2*PI*2093*t)*exp(-10*t)+sin(2*PI*2637*t)*exp(-10*(t-0.06))*gte(t\\,0.06)+sin(2*PI*3136*t)*exp(-10*(t-0.12))*gte(t\\,0.12)):d=0.6'],
  golpe: ['aevalsrc=0.9*sin(2*PI*(110-70*t)*t)*exp(-7*t):d=0.5'],
  fiesta: ['aevalsrc=0.25*(2*mod(330*t+260*t*t\\,1)-1)*exp(-2.5*t):d=0.9', 'lowpass=f=2500'],
  error: ['aevalsrc=0.22*sgn(sin(2*PI*150*t))*(1-gte(t\\,0.18))+0.22*sgn(sin(2*PI*110*t))*gte(t\\,0.22):d=0.6', 'lowpass=f=1800'],
  ok: ['aevalsrc=0.4*sin(2*PI*880*t)*exp(-8*t)+0.4*sin(2*PI*1318*t)*exp(-8*(t-0.1))*gte(t\\,0.1):d=0.6'],
  candado: ['aevalsrc=0.7*sin(2*PI*2400*t)*exp(-60*t)+0.5*sin(2*PI*900*(t-0.09))*exp(-40*(t-0.09))*gte(t\\,0.09):d=0.3'],
};
const dirSfx = path.join(BUILD, 'sfx'); fs.mkdirSync(dirSfx, { recursive: true });
for (const [k, [src, filtro]] of Object.entries(SFX)) {
  const f = path.join(dirSfx, k + '.wav');
  if (!fs.existsSync(f)) spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', src, ...(filtro ? ['-af', filtro] : []), '-ac', '2', '-ar', '48000', f]);
}
const dur = hasta - desde;
const entradas = ['-i', salidaVideo, '-f', 'lavfi', '-t', dur.toFixed(3), '-i', 'anullsrc=r=48000:cl=stereo'];
const filtros = []; const pistas = ['[1:a]'];
let idx = 2;
for (const e of sonidos) {
  if (!SFX[e.tipo]) continue;
  entradas.push('-i', path.join(dirSfx, e.tipo + '.wav'));
  const ms = Math.max(0, Math.round(e.t * 1000));
  filtros.push(`[${idx}:a]adelay=${ms}|${ms},volume=${e.volumen ?? 0.55}[s${idx}]`); pistas.push(`[s${idx}]`); idx++;
}
const rel = p => path.resolve(AQUI, p);
if (audio.voz && fs.existsSync(rel(audio.voz))) {
  entradas.push('-i', rel(audio.voz)); const ms = Math.round(((audio.vozDesde ?? 0) - desde) * 1000);
  filtros.push(`[${idx}:a]aresample=48000,${ms >= 0 ? `adelay=${ms}|${ms}` : `atrim=start=${-ms / 1000}`},volume=${audio.volVoz ?? 1.0},asplit=2[voz][vozsc]`); pistas.push('[voz]'); idx++;
}
const hayVoz = filtros.some(f => f.includes('[vozsc]'));
if (hayVoz && !(audio.musica && fs.existsSync(rel(audio.musica)))) filtros.push('[vozsc]anullsink');
if (audio.musica && fs.existsSync(rel(audio.musica))) {
  entradas.push('-stream_loop', '-1', '-i', rel(audio.musica));
  const desdeMus = Math.max(0, desde);
  filtros.push(`[${idx}:a]aresample=48000,atrim=${desdeMus.toFixed(3)}:${(desdeMus + dur).toFixed(3)},asetpts=PTS-STARTPTS,volume=${audio.volMusica ?? 0.18},afade=t=out:st=${Math.max(0, dur - 1.5).toFixed(2)}:d=1.5${hayVoz ? '[musb]' : '[mus]'}`);
  // la música baja automáticamente cuando hay voz
  if (hayVoz) filtros.push(`[musb][vozsc]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=350[mus]`);
  pistas.push('[mus]'); idx++;
}
filtros.push(`${pistas.join('')}amix=inputs=${pistas.length}:normalize=0,atrim=0:${dur.toFixed(3)},alimiter=limit=0.95[a]`);
const salida = path.join(BUILD, `${nombre}.mp4`);
const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...entradas, '-filter_complex', filtros.join(';'), '-map', '0:v', '-map', '[a]',
  '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', salida], { stdio: 'inherit' });
if (r.status !== 0) process.exit(r.status);
console.log(`Listo: ${salida} (${((Date.now() - inicio) / 1000).toFixed(0)} s de render)`);
