// Caras dibujadas en un canvas: ojos, cejas, boca y detalles según la expresión.
import * as THREE from 'three';

export const EXPRESIONES = ['neutral', 'feliz', 'sonrisa', 'sorpresa', 'triste', 'llorar', 'enojado',
  'confiado', 'preocupado', 'guino', 'dormido', 'emocionado', 'asustado'];

const cache = new Map();

/** Devuelve una textura (cacheada) con la cara pedida. `parpadeo` cierra los ojos. */
export function texturaCara(expr = 'neutral', { tinta = '#1d1612', parpadeo = false, rubor = false } = {}) {
  const clave = `${expr}|${tinta}|${parpadeo}|${rubor}`;
  if (cache.has(clave)) return cache.get(clave);
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.fillStyle = tinta; g.strokeStyle = tinta;
  dibujar(g, expr, parpadeo, rubor);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(clave, tex);
  return tex;
}

function ojo(g, x, y, { rx = 26, ry = 40, brillo = true, cerrado = false, forma = 'normal' } = {}) {
  if (cerrado || forma === 'cerrado') {
    g.lineWidth = 14; g.beginPath(); g.moveTo(x - rx, y + 4); g.quadraticCurveTo(x, y + 18, x + rx, y + 4); g.stroke();
    return;
  }
  if (forma === 'feliz') { // ojo en arco "^"
    g.lineWidth = 15; g.beginPath(); g.moveTo(x - rx, y + 10); g.quadraticCurveTo(x, y - 30, x + rx, y + 10); g.stroke();
    return;
  }
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
  if (brillo) {
    const tinta = g.fillStyle; g.fillStyle = '#ffffff';
    g.beginPath(); g.ellipse(x - rx * 0.3, y - ry * 0.4, rx * 0.32, ry * 0.25, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = tinta;
  }
}
function ceja(g, x, y, ang, largo = 70, grosor = 14) {
  g.lineWidth = grosor; g.beginPath();
  g.moveTo(x - (Math.cos(ang) * largo) / 2, y - (Math.sin(ang) * largo) / 2);
  g.lineTo(x + (Math.cos(ang) * largo) / 2, y + (Math.sin(ang) * largo) / 2); g.stroke();
}
function boca(g, tipo) {
  const cx = 256, cy = 345;
  g.lineWidth = 15;
  switch (tipo) {
    case 'sonrisa': g.beginPath(); g.moveTo(cx - 75, cy - 15); g.quadraticCurveTo(cx, cy + 60, cx + 75, cy - 15); g.stroke(); break;
    case 'grande': { // boca abierta feliz con dientes y lengua
      g.beginPath(); g.moveTo(cx - 95, cy - 25); g.quadraticCurveTo(cx, cy + 115, cx + 95, cy - 25); g.closePath(); g.fill();
      g.save(); g.clip();
      g.fillStyle = '#ffffff'; g.fillRect(cx - 100, cy - 30, 200, 26);
      g.fillStyle = '#e0605a'; g.beginPath(); g.ellipse(cx, cy + 60, 50, 30, 0, 0, Math.PI * 2); g.fill();
      g.restore(); break;
    }
    case 'o': g.beginPath(); g.ellipse(cx, cy + 10, 32, 42, 0, 0, Math.PI * 2); g.fill(); break;
    case 'oGrande': g.beginPath(); g.ellipse(cx, cy + 15, 48, 62, 0, 0, Math.PI * 2); g.fill(); break;
    case 'triste': g.beginPath(); g.moveTo(cx - 60, cy + 30); g.quadraticCurveTo(cx, cy - 25, cx + 60, cy + 30); g.stroke(); break;
    case 'recta': g.beginPath(); g.moveTo(cx - 50, cy + 10); g.lineTo(cx + 50, cy + 10); g.stroke(); break;
    case 'ladeada': g.beginPath(); g.moveTo(cx - 55, cy + 14); g.quadraticCurveTo(cx + 20, cy + 22, cx + 70, cy - 12); g.stroke(); break;
    case 'dientes': { // apretando los dientes (enojo / esfuerzo)
      g.beginPath(); g.roundRect(cx - 75, cy - 10, 150, 50, 14); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(cx - 64, cy - 1, 128, 32, 8); g.fill();
      g.strokeStyle = g.fillStyle = '#1d1612'; g.lineWidth = 6;
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(cx + i * 22, cy - 1); g.lineTo(cx + i * 22, cy + 31); g.stroke(); }
      g.beginPath(); g.moveTo(cx - 64, cy + 15); g.lineTo(cx + 64, cy + 15); g.stroke(); break;
    }
    case 'ondulada': g.beginPath(); g.moveTo(cx - 60, cy + 15);
      for (let i = 0; i <= 4; i++) g.quadraticCurveTo(cx - 60 + i * 30 - 15, cy + (i % 2 ? 0 : 30), cx - 60 + i * 30, cy + 15);
      g.stroke(); break;
  }
}

function dibujar(g, expr, parpadeo, rubor) {
  const L = 180, R = 332, Y = 215;
  const cerr = parpadeo;
  const lagrimas = () => {
    g.save(); g.fillStyle = '#5ab4ff';
    for (const x of [L, R]) { g.beginPath(); g.roundRect(x - 16, Y + 40, 32, 150, 16); g.fill(); }
    g.restore();
  };
  if (rubor || ['feliz', 'sonrisa', 'emocionado'].includes(expr)) {
    g.save(); g.fillStyle = 'rgba(255,110,110,0.35)';
    g.beginPath(); g.ellipse(L - 45, 300, 38, 22, 0, 0, Math.PI * 2); g.ellipse(R + 45, 300, 38, 22, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  switch (expr) {
    case 'feliz': ojo(g, L, Y, { cerrado: cerr }); ojo(g, R, Y, { cerrado: cerr }); boca(g, 'sonrisa'); break;
    case 'sonrisa': ojo(g, L, Y, { forma: 'feliz' }); ojo(g, R, Y, { forma: 'feliz' }); boca(g, 'grande'); break;
    case 'emocionado': ojo(g, L, Y, { ry: 46, rx: 30, cerrado: cerr }); ojo(g, R, Y, { ry: 46, rx: 30, cerrado: cerr }); boca(g, 'grande');
      ceja(g, L, Y - 75, -0.15); ceja(g, R, Y - 75, 0.15); break;
    case 'sorpresa': ojo(g, L, Y, { rx: 30, ry: 46 }); ojo(g, R, Y, { rx: 30, ry: 46 }); boca(g, 'o');
      ceja(g, L, Y - 85, -0.1); ceja(g, R, Y - 85, 0.1); break;
    case 'asustado': ojo(g, L, Y, { rx: 30, ry: 50 }); ojo(g, R, Y, { rx: 30, ry: 50 }); boca(g, 'ondulada');
      ceja(g, L, Y - 80, 0.35); ceja(g, R, Y - 80, -0.35); break;
    case 'triste': ojo(g, L, Y + 8, { ry: 34, cerrado: cerr }); ojo(g, R, Y + 8, { ry: 34, cerrado: cerr }); boca(g, 'triste');
      ceja(g, L, Y - 62, 0.35); ceja(g, R, Y - 62, -0.35); break;
    case 'llorar': ojo(g, L, Y + 8, { forma: 'cerrado' }); ojo(g, R, Y + 8, { forma: 'cerrado' }); lagrimas(); boca(g, 'oGrande');
      ceja(g, L, Y - 55, 0.4); ceja(g, R, Y - 55, -0.4); break;
    case 'enojado': ojo(g, L, Y + 10, { ry: 30, cerrado: cerr }); ojo(g, R, Y + 10, { ry: 30, cerrado: cerr }); boca(g, 'dientes');
      ceja(g, L + 5, Y - 48, 0.45, 80, 18); ceja(g, R - 5, Y - 48, -0.45, 80, 18); break;
    case 'confiado': ojo(g, L, Y + 6, { ry: 26, cerrado: cerr }); ojo(g, R, Y, { ry: 36, cerrado: cerr }); boca(g, 'ladeada');
      ceja(g, L, Y - 45, 0.05); ceja(g, R, Y - 75, -0.25); break;
    case 'preocupado': ojo(g, L, Y, { ry: 38, cerrado: cerr }); ojo(g, R, Y, { ry: 38, cerrado: cerr }); boca(g, 'ondulada');
      ceja(g, L, Y - 72, 0.3); ceja(g, R, Y - 72, -0.3); break;
    case 'guino': ojo(g, L, Y, { forma: 'cerrado' }); ojo(g, R, Y); boca(g, 'sonrisa'); break;
    case 'dormido': ojo(g, L, Y, { forma: 'cerrado' }); ojo(g, R, Y, { forma: 'cerrado' }); boca(g, 'o'); break;
    default: ojo(g, L, Y, { cerrado: cerr }); ojo(g, R, Y, { cerrado: cerr }); boca(g, 'recta');
  }
}
