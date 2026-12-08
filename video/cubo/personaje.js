// Personajes de bloques: cuerpo articulado, pelo, ropa, gafete y animaciones por tiempo.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { texturaCara } from './cara.js';
import { ruido, clamp, lerp, rad } from './util.js';

const geoCache = new Map();
function caja(w, h, d, r = 0.12) {
  const k = `${w}|${h}|${d}|${r}`;
  if (!geoCache.has(k)) geoCache.set(k, new RoundedBoxGeometry(w, h, d, 3, r));
  return geoCache.get(k);
}
const matCache = new Map();
export function mate(color, extra = {}) {
  const k = color + JSON.stringify(extra);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0, ...extra }));
  return matCache.get(k);
}
function malla(geo, mat, sombra = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = sombra; m.receiveShadow = true;
  return m;
}
function texturaTexto(dibujo, w = 256, h = 256) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  dibujo(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/**
 * Opciones: piel, camisa, mangas (color de brazos; por defecto la piel o la camisa si `mangaLarga`),
 * pantalon, zapatos, pelo {estilo, color}, estampado ('estrella' | texto), gafete (texto), sudadera (bool),
 * accesorio ('lentes' | 'gorro' | null), escala.
 */
export class Personaje {
  constructor(o = {}) {
    this.o = { piel: '#f5c99b', camisa: '#e8612c', pantalon: '#2d3e74', zapatos: '#2a2420', mangaLarga: true,
      pelo: { estilo: 'corto', color: '#5a3520' }, ...o };
    this.semilla = [...(o.nombre || 'x')].reduce((a, c) => a + c.charCodeAt(0), 0);
    this.raiz = new THREE.Group();
    this.cuerpo = new THREE.Group(); // se mueve con saltos/rebotes
    this.raiz.add(this.cuerpo);
    this.construir();
    this.raiz.scale.setScalar(this.o.escala || 1);
  }

  construir() {
    const o = this.o, c = this.cuerpo;
    const piel = mate(o.piel), camisa = mate(o.camisa), pant = mate(o.pantalon), zap = mate(o.zapatos);
    const manga = o.mangaLarga ? camisa : piel;
    // Piernas (pivote en la cadera, y = 2)
    this.piernas = [-0.5, 0.5].map(x => {
      const p = new THREE.Group(); p.position.set(x, 2, 0);
      const m = malla(caja(0.98, 1.75, 0.98, 0.1), pant); m.position.y = -0.875 + 0.0; p.add(m);
      const z = malla(caja(1.0, 0.3, 1.04, 0.08), zap); z.position.set(0, -1.85, 0.02); p.add(z);
      c.add(p); return p;
    });
    // Torso
    this.torso = new THREE.Group(); this.torso.position.y = 2; c.add(this.torso);
    const t = malla(caja(2, 2, 1, 0.14), camisa); t.position.y = 1; this.torso.add(t);
    if (o.sudadera) { // bolsillo y cordones de sudadera
      const b = malla(caja(1.3, 0.55, 0.06, 0.04), mate(sombrear(o.camisa, -0.12)), false); b.position.set(0, 0.45, 0.52); this.torso.add(b);
      for (const x of (o.gafete ? [-0.62, -0.3] : [-0.25, 0.25])) { const cd = malla(caja(0.07, 0.6, 0.05, 0.02), mate('#f3efe6'), false); cd.position.set(x, 1.5, 0.53); this.torso.add(cd); }
    }
    if (o.estampado) {
      const tex = texturaTexto((g, w, h) => {
        g.fillStyle = o.colorEstampado || '#ffd23f';
        if (o.estampado === 'estrella') estrella(g, w / 2, h / 2, w * 0.38, w * 0.16);
        else { g.font = `900 ${Math.round(h * 0.42)}px "DM Sans", Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.estampado, w / 2, h / 2); }
      });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.8 }));
      p.position.set(0, 1.05, 0.505); this.torso.add(p);
    }
    if (o.gafete) { // tarjeta de nombre en el pecho
      const tex = texturaTexto((g, w, h) => {
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
        g.fillStyle = o.colorGafete || '#d8322a'; g.fillRect(0, 0, w, h * 0.3);
        g.fillStyle = '#ffffff'; g.font = `800 ${h * 0.2}px "DM Sans", Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('HOLA', w / 2, h * 0.16);
        g.fillStyle = '#1d1612'; g.font = `900 ${h * 0.4}px "DM Sans", Arial`; g.fillText(o.gafete, w / 2, h * 0.66);
      }, 256, 160);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.45), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
      p.position.set(0.45, 1.4, 0.51); p.rotation.z = -0.06; this.torso.add(p);
    }
    // Brazos (pivote en el hombro)
    this.brazos = [-1.5, 1.5].map(x => {
      const p = new THREE.Group(); p.position.set(x, 3.85, 0);
      const m = malla(caja(0.96, 1.6, 0.96, 0.12), manga); m.position.y = -0.7; p.add(m);
      const mano = malla(caja(0.92, 0.42, 0.92, 0.12), piel); mano.position.y = -1.7; p.add(mano);
      if (o.sudadera && o.mangaLarga) { const pu = malla(caja(1.0, 0.16, 1.0, 0.05), mate(sombrear(o.camisa, -0.15)), false); pu.position.y = -1.45; p.add(pu); }
      this.torso.parent.add(p); return p;
    });
    // Cabeza
    this.cabeza = new THREE.Group(); this.cabeza.position.set(0, 4.02, 0); c.add(this.cabeza);
    const cab = malla(caja(1.36, 1.3, 1.3, 0.28), piel); cab.position.y = 0.68; this.cabeza.add(cab);
    this.caraMat = new THREE.MeshBasicMaterial({ transparent: true, map: texturaCara('neutral'), depthWrite: false });
    const cara = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), this.caraMat);
    cara.position.set(0, 0.66, 0.652); this.cabeza.add(cara);
    this.pelo(o.pelo);
    if (o.accesorio === 'lentes') {
      const marco = mate('#151515');
      for (const x of [-0.3, 0.3]) { const l = malla(caja(0.42, 0.3, 0.06, 0.05), marco, false); l.position.set(x, 0.78, 0.68); this.cabeza.add(l);
        const vid = malla(caja(0.32, 0.2, 0.02, 0.04), mate('#9fd3ff', { roughness: 0.1, metalness: 0.2 }), false); vid.position.set(x, 0.78, 0.71); this.cabeza.add(vid); }
      const pu = malla(caja(0.2, 0.06, 0.06, 0.02), marco, false); pu.position.set(0, 0.8, 0.68); this.cabeza.add(pu);
    }
  }

  pelo(p) {
    if (!p || p.estilo === 'calvo') return;
    const m = mate(p.color), h = this.cabeza;
    const add = (w, hh, d, x, y, z, r = 0.12) => { const b = malla(caja(w, hh, d, r), m); b.position.set(x, y, z); h.add(b); return b; };
    switch (p.estilo) {
      case 'corto': add(1.46, 0.42, 1.42, 0, 1.38, -0.02); add(1.46, 0.9, 0.3, 0, 0.98, -0.6); add(1.46, 0.22, 0.4, 0, 1.18, 0.55, 0.08); break;
      case 'rizos': { add(1.44, 0.36, 1.4, 0, 1.36, -0.02);
        const r = (x, y, z, s) => { const b = malla(caja(s, s, s, s * 0.45), m); b.position.set(x, y, z); h.add(b); };
        for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) r(-0.55 + i * 0.37, 1.55 + (j % 2) * 0.06, -0.5 + j * 0.45, 0.46);
        r(-0.7, 1.15, 0.45, 0.4); r(0.7, 1.15, 0.45, 0.4); add(1.46, 0.9, 0.32, 0, 0.98, -0.6); break; }
      case 'puntas': { add(1.44, 0.34, 1.4, 0, 1.36, -0.02);
        const cono = new THREE.ConeGeometry(0.28, 0.75, 4);
        for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
          const s = malla(cono, m); s.position.set(-0.56 + i * 0.28, 1.72, -0.45 + j * 0.42); s.rotation.set(-0.35 + j * 0.15, 0.78, (i - 2) * 0.12); h.add(s);
        } add(1.46, 0.85, 0.3, 0, 1.0, -0.6); break; }
      case 'coleta': add(1.46, 0.42, 1.42, 0, 1.38, -0.02); add(1.46, 1.1, 0.3, 0, 0.9, -0.6);
        add(0.7, 0.7, 0.7, 0, 1.45, -0.85, 0.3); add(0.5, 1.3, 0.5, 0, 0.55, -1.0, 0.22); // moño y coleta
        add(0.72, 0.3, 0.3, -0.36, 1.2, 0.58, 0.1); add(0.5, 0.22, 0.3, 0.42, 1.25, 0.58, 0.1); // flequillo partido
        add(0.24, 0.9, 0.8, -0.72, 0.95, 0.15); add(0.24, 0.9, 0.8, 0.72, 0.95, 0.15);
        if (p.mono) { const mo = add(0.5, 0.3, 0.3, 0.55, 1.6, 0.3, 0.1); mo.material = mate(p.mono); } break;
      case 'largo': add(1.48, 0.42, 1.44, 0, 1.38, -0.02); add(1.5, 1.7, 0.34, 0, 0.62, -0.6);
        add(0.26, 1.4, 1.2, -0.74, 0.74, -0.08); add(0.26, 1.4, 1.2, 0.74, 0.74, -0.08); add(1.46, 0.24, 0.4, 0, 1.18, 0.55, 0.08); break;
      case 'gorra': { const g = mate(p.color); const cg = malla(caja(1.48, 0.5, 1.44, 0.16), g); cg.position.set(0, 1.42, 0); h.add(cg);
        const v = malla(caja(1.4, 0.1, 0.7, 0.05), g); v.position.set(0, 1.2, 0.9); h.add(v);
        if (p.letra) { const tex = texturaTexto((gg, w, hh) => { gg.fillStyle = '#fff'; gg.font = `900 ${hh * 0.7}px "DM Sans"`; gg.textAlign = 'center'; gg.textBaseline = 'middle'; gg.fillText(p.letra, w / 2, hh / 2 + 6); });
          const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshStandardMaterial({ map: tex, transparent: true })); pl.position.set(0, 1.45, 0.73); h.add(pl); }
        break; }
    }
  }

  setCara(expr, t = 0) {
    // parpadeo cada ~3.5 s, distinto por personaje
    const ciclo = (t + (this.semilla % 17) * 0.21) % 3.6;
    const parpadeo = ciclo < 0.11 && !['sonrisa', 'llorar', 'guino', 'dormido'].includes(expr);
    this.caraMat.map = texturaCara(expr, { parpadeo });
  }

  /**
   * Aplica una animación en el tiempo t (segundos desde el inicio de la toma).
   * anim: 'quieto' | 'caminar' | 'correr' | 'saludar' | 'celebrar' | 'senalar' | 'hablar' | 'pensar' |
   *       'sentado' | 'saltar' | 'triste' | 'sorpresa' | 'bailar' | 'esperar' | 'teclear' | 'negar' | 'empujar'
   */
  animar(anim = 'quieto', t = 0, intensidad = 1) {
    const [pl, pr] = this.piernas, [bl, br] = this.brazos;
    const s = this.semilla;
    // pose base
    for (const p of [pl, pr, bl, br]) p.rotation.set(0, 0, 0);
    this.cabeza.rotation.set(0, 0, 0); this.torso.rotation.set(0, 0, 0);
    this.cuerpo.position.set(0, 0, 0); this.cuerpo.rotation.set(0, 0, 0);
    const resp = Math.sin(t * 2.2 + s) * 0.03;
    bl.rotation.z = -0.06 - resp; br.rotation.z = 0.06 + resp;
    this.cabeza.rotation.y = ruido(t * 0.4, s) * 0.12; this.cabeza.rotation.x = ruido(t * 0.3, s + 3) * 0.05;
    const I = intensidad;
    switch (anim) {
      case 'caminar': case 'correr': {
        const v = anim === 'correr' ? 11 : 6.5, a = (anim === 'correr' ? 0.95 : 0.6) * I;
        const f = Math.sin(t * v + s);
        pl.rotation.x = f * a; pr.rotation.x = -f * a; bl.rotation.x = -f * a * 0.9; br.rotation.x = f * a * 0.9;
        this.cuerpo.position.y = Math.abs(Math.cos(t * v + s)) * (anim === 'correr' ? 0.28 : 0.12);
        if (anim === 'correr') this.cuerpo.rotation.x = 0.12;
        break; }
      case 'saludar': br.rotation.z = 2.6; br.rotation.x = -0.2 + Math.sin(t * 9) * 0.05; br.rotation.y = Math.sin(t * 9) * 0.35;
        this.cabeza.rotation.z = Math.sin(t * 3) * 0.06; break;
      case 'celebrar': { const b = Math.abs(Math.sin(t * 7 + s));
        bl.rotation.z = -2.7 + Math.sin(t * 7) * 0.2; br.rotation.z = 2.7 - Math.sin(t * 7) * 0.2;
        this.cuerpo.position.y = b * 0.6 * I; this.cabeza.rotation.x = -0.15; break; }
      case 'senalar': br.rotation.x = -1.5; br.rotation.y = -0.1; this.cabeza.rotation.y = -0.1; break;
      case 'hablar': br.rotation.x = -0.5 + Math.sin(t * 4 + s) * 0.25; br.rotation.z = 0.25;
        bl.rotation.x = -0.25 + Math.sin(t * 3.3 + s) * 0.15;
        this.cabeza.rotation.x = Math.sin(t * 6 + s) * 0.06; this.cabeza.rotation.y += Math.sin(t * 1.7) * 0.1; break;
      case 'pensar': br.rotation.x = -2.1; br.rotation.z = 0.55; this.cabeza.rotation.z = 0.12; this.cabeza.rotation.x = -0.12;
        bl.rotation.x = -0.6; bl.rotation.z = -0.5; break;
      case 'sentado': pl.rotation.x = pr.rotation.x = -1.5; this.cuerpo.position.y = -0.85; this.cuerpo.position.z = -0.1;
        bl.rotation.x = br.rotation.x = -0.6; break;
      case 'saltar': { const p = (t * 1.6 + 0.1) % 1, h = Math.sin(p * Math.PI);
        this.cuerpo.position.y = h * 2.2 * I; bl.rotation.z = -1.2 - h; br.rotation.z = 1.2 + h;
        pl.rotation.x = -h * 0.6; pr.rotation.x = h * 0.3; break; }
      case 'triste': this.cabeza.rotation.x = 0.35; bl.rotation.z = 0.05; br.rotation.z = -0.05; this.torso.rotation.x = 0.08;
        bl.rotation.x = br.rotation.x = 0.1; break;
      case 'sorpresa': { const p = clamp(t / 0.25);
        bl.rotation.z = -lerp(0.1, 1.9, p); br.rotation.z = lerp(0.1, 1.9, p); bl.rotation.x = br.rotation.x = -0.4 * p;
        this.cuerpo.position.y = Math.sin(p * Math.PI) * 0.5; this.cuerpo.rotation.x = -0.12 * p; this.cabeza.rotation.x = -0.1 * p; break; }
      case 'bailar': { const b = Math.sin(t * 8 + s);
        bl.rotation.z = -1.4 - b * 0.8; br.rotation.z = 1.4 - b * 0.8; this.cuerpo.rotation.z = b * 0.12;
        this.cuerpo.position.y = Math.abs(b) * 0.35; pl.rotation.z = -Math.max(0, b) * 0.3; pr.rotation.z = Math.max(0, -b) * 0.3; break; }
      case 'esperar': // golpeteando el pie, brazos cruzados
        bl.rotation.x = br.rotation.x = -1.2; bl.rotation.z = 0.9; br.rotation.z = -0.9; bl.rotation.y = 0.4; br.rotation.y = -0.4;
        pr.rotation.x = -Math.max(0, Math.sin(t * 9 + s)) * 0.25; this.cabeza.rotation.z = 0.06; break;
      case 'teclear': bl.rotation.x = br.rotation.x = -1.25; bl.rotation.z = 0.35 + Math.sin(t * 18) * 0.05; br.rotation.z = -0.35 + Math.sin(t * 17 + 1) * 0.05;
        this.cabeza.rotation.x = 0.18; break;
      case 'negar': this.cabeza.rotation.y = Math.sin(t * 11) * 0.45; bl.rotation.z = -0.5; br.rotation.z = 0.5;
        bl.rotation.x = br.rotation.x = -0.6; break;
      case 'empujar': { const e = Math.sin(t * 10) * 0.08; bl.rotation.x = br.rotation.x = -1.55 + e; this.cuerpo.rotation.x = 0.22;
        pl.rotation.x = 0.4; pr.rotation.x = -0.35; break; }
      case 'quieto': default: break;
    }
  }
}

function estrella(g, x, y, R, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r : R; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fill();
}
export function sombrear(hex, k) {
  const c = new THREE.Color(hex); const h = {}; c.getHSL(h);
  c.setHSL(h.h, h.s, clamp(h.l + k)); return '#' + c.getHexString();
}
export { texturaTexto, caja, malla, rad };
