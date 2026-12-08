// Efectos en el mundo 3D: textos flotantes "+1", monedas, chispas, confeti e íconos sobre la cabeza.
import * as THREE from 'three';
import { moneda } from './mundo.js';
import { azar, clamp, ease, lerp } from './util.js';

const spriteCache = new Map();
function spriteTexto(texto, { color = '#ffe14a', borde = '#3a2400', tam = 160, fuente = '900 1em "DM Sans", Arial' } = {}) {
  const k = `${texto}|${color}|${borde}|${tam}`;
  if (!spriteCache.has(k)) {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    g.font = fuente.replace('1em', `${tam}px`);
    const w = Math.ceil(g.measureText(texto).width + tam * 0.6); c.width = w; c.height = Math.ceil(tam * 1.5);
    g.font = fuente.replace('1em', `${tam}px`); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = tam * 0.16; g.strokeStyle = borde; g.strokeText(texto, w / 2, c.height / 2);
    g.fillStyle = color; g.fillText(texto, w / 2, c.height / 2);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    spriteCache.set(k, { t, aspecto: w / c.height });
  }
  const { t, aspecto } = spriteCache.get(k);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false }));
  s.userData.aspecto = aspecto; s.renderOrder = 999;
  return s;
}
function spriteIcono(tipo) {
  const k = 'icono|' + tipo;
  if (!spriteCache.has(k)) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const col = { ok: '#3fbf5f', no: '#e0473a', alerta: '#ffb420', pregunta: '#4d8dff', candado: '#f2b51d', reloj: '#8a6cff', idea: '#ffd23f' }[tipo] || '#fff';
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(128, 118, 100, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(100, 200); g.lineTo(128, 250); g.lineTo(156, 200); g.fill();
    g.fillStyle = col; g.beginPath(); g.arc(128, 118, 86, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 22; g.lineCap = 'round'; g.lineJoin = 'round';
    if (tipo === 'ok') { g.beginPath(); g.moveTo(85, 120); g.lineTo(115, 152); g.lineTo(172, 90); g.stroke(); }
    else if (tipo === 'no') { g.beginPath(); g.moveTo(92, 82); g.lineTo(164, 154); g.moveTo(164, 82); g.lineTo(92, 154); g.stroke(); }
    else if (tipo === 'candado') { g.lineWidth = 16; g.beginPath(); g.arc(128, 100, 28, Math.PI, 0); g.stroke(); g.fillRect(88, 100, 80, 62); }
    else if (tipo === 'reloj') { g.lineWidth = 12; g.beginPath(); g.arc(128, 118, 52, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(128, 118); g.lineTo(128, 85); g.moveTo(128, 118); g.lineTo(152, 130); g.stroke(); }
    else { g.font = '900 140px "DM Sans", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText({ alerta: '!', pregunta: '?', idea: '★' }[tipo] || tipo, 128, 126); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; spriteCache.set(k, { t, aspecto: 1 });
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteCache.get(k).t, transparent: true, depthTest: false }));
  s.userData.aspecto = 1; s.renderOrder = 998; return s;
}

/** Administra los efectos de una toma. Cada evento: {tipo, t, en, ...} con tiempo local a la toma. */
export class Efectos {
  constructor(escena) { this.escena = escena; this.grupo = new THREE.Group(); escena.add(this.grupo); this.cache = new Map(); }

  actualizar(eventos = [], tl, ctx, clave) {
    for (const [k, obj] of this.cache) obj.visible = false;
    eventos.forEach((ev, i) => {
      const id = `${clave}:${i}`;
      const dt = tl - ev.t;
      const dur = ev.dur ?? ({ popup: 1.3, monedas: 1.4, chispas: 0.8, confeti: 3, icono: 99, texto3d: 99 }[ev.tipo] || 1);
      if (dt < 0 || dt > dur) return;
      let obj = this.cache.get(id);
      if (!obj) { obj = this.crear(ev); this.cache.set(id, obj); this.grupo.add(obj); }
      obj.visible = true;
      const base = ctx.punto(ev.en ?? [0, 0, 0], tl).clone();
      base.y += ev.altura ?? (typeof ev.en === 'string' ? 7 : 0);
      this.animar(ev, obj, dt, dur, base);
    });
  }

  crear(ev) {
    const g = new THREE.Group(), r = azar(ev.semilla ?? Math.round(ev.t * 100) + 1);
    if (ev.tipo === 'popup' || ev.tipo === 'texto3d') { const s = spriteTexto(ev.texto ?? '+1', { color: ev.color, borde: ev.borde }); g.add(s); g.userData.s = s; }
    if (ev.tipo === 'icono') { const s = spriteIcono(ev.icono ?? 'alerta'); g.add(s); g.userData.s = s; }
    if (ev.tipo === 'monedas') for (let i = 0; i < (ev.n ?? 6); i++) { const m = moneda(); m.userData.v = [(r() - 0.5) * 6, 6 + r() * 5, (r() - 0.5) * 6]; m.userData.rot = r() * 10; g.add(m); }
    if (ev.tipo === 'chispas') {
      const mat = new THREE.MeshBasicMaterial({ color: ev.color ?? '#fff6b0' });
      for (let i = 0; i < (ev.n ?? 14); i++) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), mat); const a = r() * Math.PI * 2, e = (r() - 0.3) * 2;
        m.userData.v = [Math.cos(a) * 5, e * 4, Math.sin(a) * 5]; g.add(m); }
    }
    if (ev.tipo === 'confeti') {
      const cols = ['#ff4d6d', '#ffd23f', '#3ad1ff', '#7cff6b', '#b07cff', '#ff9f1c'];
      for (let i = 0; i < (ev.n ?? 160); i++) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.55), new THREE.MeshBasicMaterial({ color: cols[i % cols.length], side: THREE.DoubleSide }));
        m.userData.p = [(r() - 0.5) * (ev.ancho ?? 30), 14 + r() * 10, (r() - 0.5) * (ev.fondo ?? 20)]; m.userData.v = 2.5 + r() * 2.5; m.userData.f = r() * 10; g.add(m);
      }
    }
    return g;
  }

  animar(ev, g, dt, dur, base) {
    const p = dt / dur;
    if (ev.tipo === 'popup') {
      const s = g.userData.s, k = (ev.escala ?? 2.2) * ease.rebote(clamp(dt / 0.25)) * (1 - ease.entra(clamp((dt - dur + 0.25) / 0.25)));
      s.scale.set(k * s.userData.aspecto, k, 1); g.position.copy(base); g.position.y += ease.sale(p) * (ev.sube ?? 2.5);
      if (ev.lado) g.position.x += ev.lado;
    } else if (ev.tipo === 'texto3d' || ev.tipo === 'icono') {
      const s = g.userData.s, k = (ev.escala ?? 2) * ease.rebote(clamp(dt / 0.3));
      s.scale.set(k * s.userData.aspecto, k, 1); g.position.copy(base); g.position.y += Math.sin(dt * 3) * 0.15;
    } else if (ev.tipo === 'monedas') {
      g.position.copy(base);
      g.children.forEach(m => { const [vx, vy, vz] = m.userData.v; m.position.set(vx * dt, vy * dt - 9 * dt * dt, vz * dt); m.rotation.y = m.userData.rot + dt * 12;
        m.scale.setScalar(1 - ease.entra(clamp((dt - dur + 0.3) / 0.3))); });
    } else if (ev.tipo === 'chispas') {
      g.position.copy(base);
      g.children.forEach(m => { const [vx, vy, vz] = m.userData.v; const e = ease.sale(p); m.position.set(vx * e * 0.5, vy * e * 0.5, vz * e * 0.5); m.scale.setScalar(1 - p); m.rotation.y = dt * 8; });
    } else if (ev.tipo === 'confeti') {
      g.position.copy(base);
      g.children.forEach(m => { const [x, y, z] = m.userData.p, f = m.userData.f; m.position.set(x + Math.sin(dt * 2 + f) * 1.2, y - dt * m.userData.v, z + Math.cos(dt * 1.7 + f));
        m.rotation.set(dt * 4 + f, dt * 3 + f, dt * 2); });
    }
  }
}
