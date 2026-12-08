// Capa 2D sobre el render: subtítulos palabra por palabra, rótulos, transiciones y viñeta.
import { clamp, ease, lerp } from './util.js';

/** Reparte palabras en el tiempo de cada línea según su longitud. Palabras entre *asteriscos* se destacan. */
export function palabrasDesdeLineas(lineas) {
  const out = [];
  for (const { texto, desde, hasta } of lineas) {
    const ws = texto.split(/\s+/).filter(Boolean);
    const peso = w => w.replace(/\*/g, '').length + 2.5 + (/[.,;:!?]$/.test(w) ? 3 : 0);
    const total = ws.reduce((a, w) => a + peso(w), 0);
    let t = desde;
    for (const w of ws) {
      const d = ((hasta - desde) * peso(w)) / total;
      out.push({ w: w.replace(/\*/g, ''), t0: t, t1: t + d, destacar: /^\*.*\*[.,;:!?]?$/.test(w) });
      t += d;
    }
  }
  return out;
}

export class Overlay {
  constructor(canvas, estilo = {}) {
    this.c = canvas; this.g = canvas.getContext('2d');
    this.e = { modo: 'palabra', tam: 118, y: 0.8, color: '#ffffff', destacado: '#e8ff3a', borde: '#141414',
      fuente: '"Segoe UI Black", "Arial Black", "DM Sans", Arial', peso: 900, ...estilo };
  }

  dibujar(t, { palabras = [], rotulos = [], toma, transicionSalida, vineta = 0.35 }) {
    const { g, c } = this, W = c.width, H = c.height;
    g.clearRect(0, 0, W, H);
    if (vineta) {
      const gr = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${vineta})`);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    for (const r of rotulos) if (t >= r.desde && t <= r.hasta) this.rotulo(r, t - r.desde, r.hasta - r.desde);
    this.subtitulo(t, palabras);
    // transiciones de entrada de la toma
    if (toma) {
      const tl = t - toma.desde;
      if (toma.transicion === 'flash') { const a = 1 - ease.sale(clamp(tl / 0.28)); if (a > 0) { g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(0, 0, W, H); } }
      if (toma.transicion === 'negro') { const a = 1 - ease.sale(clamp(tl / 0.5)); if (a > 0) { g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(0, 0, W, H); } }
      if (toma.transicion === 'barrido') { const p = ease.suave(clamp(tl / 0.35)); if (p < 1) { g.fillStyle = toma.colorBarrido || '#ffd23f'; g.fillRect(W * p * 1.2 - W * 0.2, 0, W, H); } }
    }
    if (transicionSalida) { const a = transicionSalida; g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(0, 0, W, H); }
  }

  texto(txt, x, y, { tam, color, borde, fuente, peso = 900, alinear = 'center', escala = 1, rot = 0, sombra = true, anchoBorde }) {
    const g = this.g;
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(escala, escala);
    g.font = `${peso} ${tam}px ${fuente}`; g.textAlign = alinear; g.textBaseline = 'middle'; g.lineJoin = 'round';
    if (sombra) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillText(txt, tam * 0.04, tam * 0.08); }
    g.lineWidth = anchoBorde ?? tam * 0.2; g.strokeStyle = borde; g.strokeText(txt, 0, 0);
    g.fillStyle = color; g.fillText(txt, 0, 0);
    g.restore();
  }

  subtitulo(t, palabras) {
    if (!palabras.length) return;
    const i = palabras.findIndex(p => t >= p.t0 && t < p.t1 + 0.12);
    if (i < 0) return;
    const { W = this.c.width, H = this.c.height } = {};
    const e = this.e, y = H * e.y;
    if (e.modo === 'palabra') {
      const p = palabras[i], k = ease.rebote(clamp((t - p.t0) / 0.14));
      this.texto(p.w, W / 2, y, { tam: e.tam, color: p.destacar ? e.destacado : e.color, borde: e.borde, fuente: e.fuente, escala: 0.6 + 0.4 * k });
      return;
    }
    // modo frase: la palabra activa salta y se colorea. Usa p.grupo si existe; si no, grupos de 4.
    let grupo, ws;
    if (palabras[i].grupo !== undefined) { const gid = palabras[i].grupo; grupo = palabras.findIndex(p => p.grupo === gid); ws = palabras.filter(p => p.grupo === gid); }
    else { grupo = Math.floor(i / 4) * 4; ws = palabras.slice(grupo, grupo + 4); }
    const entrada = ease.rebote(clamp((t - ws[0].t0) / 0.16));
    const g = this.g; g.font = `${e.peso} ${e.tam * 0.8}px ${e.fuente}`;
    const esp = e.tam * 0.25, anchos = ws.map(p => g.measureText(p.w).width), total = anchos.reduce((a, b) => a + b, 0) + esp * (ws.length - 1);
    let x = W / 2 - total / 2;
    ws.forEach((p, k) => {
      const activa = grupo + k === i, kk = activa ? ease.rebote(clamp((t - p.t0) / 0.14)) : 1;
      const color = p.destacar ? e.destacado : activa ? (e.activo ?? '#ffffff') : (e.inactivo ?? e.color);
      this.texto(p.w, x + anchos[k] / 2, y, { tam: e.tam * 0.8, color, borde: e.borde, fuente: e.fuente,
        escala: (activa ? 1 + 0.12 * Math.sin(Math.PI * clamp((t - p.t0) / 0.18)) : 1) * (0.75 + 0.25 * entrada), rot: activa ? -0.02 : 0 });
      x += anchos[k] + esp;
    });
  }

  rotulo(r, tl, dur) {
    const W = this.c.width, H = this.c.height;
    const [px, py] = r.pos ?? [0.5, 0.2];
    const sale = 1 - ease.entra(clamp((tl - dur + 0.2) / 0.2));
    if (r.estilo === 'sello') {
      const k = ease.rebote(clamp(tl / 0.22)) * sale;
      const g = this.g; g.save(); g.translate(W * px, H * py); g.rotate(-0.08); g.scale(k * 1.0 + 0.0, k);
      g.font = `400 ${r.tam ?? 120}px Anton, Impact, sans-serif`; const w = g.measureText(r.texto).width + 80, h = (r.tam ?? 120) * 1.3;
      g.fillStyle = r.fondo ?? '#d8322a'; g.strokeStyle = '#ffffff'; g.lineWidth = 10;
      g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 18); g.fill(); g.stroke();
      g.fillStyle = r.color ?? '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(r.texto, 0, 6);
      g.restore();
    } else if (r.estilo === 'etiqueta') {
      const g = this.g, x = lerp(-500, W * px, ease.sale(clamp(tl / 0.35))) , y = H * py;
      g.save(); g.globalAlpha = sale;
      g.font = `800 ${r.tam ?? 44}px "DM Sans", Arial`; const w = g.measureText(r.texto).width + 60, h = (r.tam ?? 44) * 1.6;
      g.fillStyle = r.fondo ?? 'rgba(20,14,12,0.85)'; g.beginPath(); g.roundRect(x, y - h / 2, w, h, 14); g.fill();
      g.fillStyle = r.acento ?? '#ffd23f'; g.fillRect(x, y - h / 2, 10, h);
      g.fillStyle = r.color ?? '#ffffff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(r.texto, x + 32, y + 2);
      g.restore();
    } else { // título grande
      const k = ease.rebote(clamp(tl / 0.3)) * sale;
      this.texto(r.texto, W * px, H * py, { tam: r.tam ?? 150, color: r.color ?? '#ffd23f', borde: r.borde ?? '#1a0f08', fuente: 'Anton, Impact, sans-serif', peso: 400, escala: k, anchoBorde: (r.tam ?? 150) * 0.14 });
      if (r.sub) this.texto(r.sub, W * px, H * py + (r.tam ?? 150) * 0.85, { tam: (r.tam ?? 150) * 0.32, color: '#ffffff', borde: '#1a0f08', fuente: '"DM Sans", Arial', peso: 800, escala: k });
    }
  }
}
