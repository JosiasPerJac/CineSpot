// Escenarios de bloques: cielo, luz, pueblo, cine, sala, utilería y pantallas con imágenes.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mate, texturaTexto, sombrear } from './personaje.js';
import { azar } from './util.js';

const R = (w, h, d, r = 0.08) => new RoundedBoxGeometry(w, h, d, 2, r);
export function bloque(grupo, w, h, d, color, x, y, z, { r = 0.06, sombra = true, extra } = {}) {
  const m = new THREE.Mesh(r ? R(w, h, d, r) : new THREE.BoxGeometry(w, h, d), typeof color === 'string' ? mate(color, extra) : color);
  m.position.set(x, y, z); m.castShadow = sombra; m.receiveShadow = true; grupo.add(m); return m;
}
export const brillo = (color, intensidad = 1.6) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensidad, roughness: 0.4 });

export const HORAS = {
  dia: { cieloArriba: '#3f8fe8', cieloAbajo: '#bfe3ff', sol: '#fff4dc', solI: 2.6, hemiArriba: '#dff0ff', hemiAbajo: '#86a862', hemiI: 1.7, niebla: '#d8ecff', exp: 1.12 },
  tarde: { cieloArriba: '#5d6fd6', cieloAbajo: '#ffc58f', sol: '#ffd2a0', solI: 2.2, hemiArriba: '#ffe2c4', hemiAbajo: '#6d7a55', hemiI: 1.45, niebla: '#ffd6ac', exp: 1.08 },
  noche: { cieloArriba: '#120c35', cieloAbajo: '#4b2a7a', sol: '#9db4ff', solI: 0.55, hemiArriba: '#8a80f0', hemiAbajo: '#35305a', hemiI: 1.25, niebla: '#2b1f55', exp: 1.2 },
  interior: { cieloArriba: '#1b1414', cieloAbajo: '#2a1d1a', sol: '#ffe1c0', solI: 1.4, hemiArriba: '#ffe8d0', hemiAbajo: '#4a3530', hemiI: 1.25, niebla: '#1b1414', exp: 1.15 },
};

/** Cielo con degradado, sol direccional con sombras y luz hemisférica. */
export class Ambiente {
  constructor(escena) {
    this.escena = escena;
    this.cieloMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { arriba: { value: new THREE.Color() }, abajo: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'uniform vec3 arriba; uniform vec3 abajo; varying vec3 vP; void main(){ float h = clamp(vP.y*1.4+0.15,0.,1.); gl_FragColor = vec4(mix(abajo, arriba, pow(h,0.8)),1.); }',
    });
    this.cielo = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), this.cieloMat);
    escena.add(this.cielo);
    // estrellas para la noche
    const r = azar(7), pts = [];
    for (let i = 0; i < 700; i++) { const a = r() * Math.PI * 2, e = 0.12 + r() * 1.3; pts.push(Math.cos(a) * Math.cos(e) * 800, Math.sin(e) * 800, Math.sin(a) * Math.cos(e) * 800); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.estrellas = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, fog: false }));
    escena.add(this.estrellas);
    this.hemi = new THREE.HemisphereLight(); escena.add(this.hemi);
    this.sol = new THREE.DirectionalLight(); this.sol.castShadow = true;
    this.sol.shadow.mapSize.set(2048, 2048); this.sol.shadow.bias = -0.0004; this.sol.shadow.normalBias = 0.04;
    this.sol.shadow.radius = 4;
    escena.add(this.sol); escena.add(this.sol.target);
    escena.fog = new THREE.Fog('#ffffff', 90, 420);
  }
  /** Ajusta la hora y centra la caja de sombras alrededor de `centro`. */
  aplicar(hora = 'dia', centro = new THREE.Vector3(), radio = 40) {
    const h = HORAS[hora] || HORAS.dia;
    this.cieloMat.uniforms.arriba.value.set(h.cieloArriba); this.cieloMat.uniforms.abajo.value.set(h.cieloAbajo);
    this.hemi.color.set(h.hemiArriba); this.hemi.groundColor.set(h.hemiAbajo); this.hemi.intensity = h.hemiI;
    this.sol.color.set(h.sol); this.sol.intensity = h.solI;
    this.sol.position.set(centro.x + 40, centro.y + 70, centro.z + 30); this.sol.target.position.copy(centro);
    const s = this.sol.shadow.camera; s.left = s.bottom = -radio; s.right = s.top = radio; s.near = 1; s.far = 220; s.updateProjectionMatrix();
    this.escena.fog.color.set(h.niebla);
    this.escena.fog.near = hora === 'interior' ? 60 : 160; this.escena.fog.far = hora === 'interior' ? 180 : 650;
    this.estrellas.visible = hora === 'noche';
    this.cielo.visible = true;
    return h.exp;
  }
}

/* ------------------------------------------------------------------ utilería */

export function arbol(x, z, { alto = 1, tipo = 'redondo', color = '#4caf50', semilla = 1 } = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  bloque(g, 0.8, 3 * alto, 0.8, '#7a5233', 0, 1.5 * alto, 0);
  if (tipo === 'pino') {
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(2.4 - i * 0.6, 2.4, 6), mate(sombrear(color, -0.08 + i * 0.04), { flatShading: true }));
      m.position.y = 3 * alto + i * 1.3; m.castShadow = true; g.add(m);
    }
  } else {
    const r = azar(semilla);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5 + r() * 0.6, 0), mate(sombrear(color, (r() - 0.5) * 0.1), { flatShading: true }));
      m.position.set((r() - 0.5) * 1.8, 3.4 * alto + r() * 1.2, (r() - 0.5) * 1.8); m.castShadow = true; g.add(m);
    }
  }
  return g;
}
export function palmera(x, z, alto = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  for (let i = 0; i < 6; i++) bloque(g, 0.7, 1.1, 0.7, i % 2 ? '#9a6b3f' : '#86593a', Math.sin(i * 0.35) * 0.3 * i * 0.3, 0.55 + i * 1.05 * alto, 0);
  for (let i = 0; i < 6; i++) {
    const h = new THREE.Mesh(R(0.5, 0.15, 3.4, 0.05), mate('#3fa34d')); h.castShadow = true;
    h.position.set(0.5, 6.6 * alto, 0); h.rotation.set(0.45, (i * Math.PI) / 3, 0); h.translateZ(1.5); g.add(h);
  }
  return g;
}
export function nube(x, y, z, s = 1, semilla = 3) {
  const g = new THREE.Group(); g.position.set(x, y, z); const r = azar(semilla);
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(R(3 + r() * 3, 1.6 + r() * 1.2, 3 + r() * 2, 0.7), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.25 }));
    m.position.set((r() - 0.5) * 7, r() * 1.2, (r() - 0.5) * 3); g.add(m);
  }
  g.scale.setScalar(s); return g;
}
export function casa(x, z, { pared = '#f2d7a6', techo = '#d0533b', rot = 0, ancho = 9, fondo = 8, alto = 5, puerta = '#3c6fd1' } = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot;
  bloque(g, ancho, alto, fondo, pared, 0, alto / 2, 0, { r: 0.1 });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(ancho, fondo) * 0.78, 3.4, 4), mate(techo, { flatShading: true }));
  roof.position.y = alto + 1.7; roof.rotation.y = Math.PI / 4; roof.scale.set(ancho / Math.max(ancho, fondo), 1, fondo / Math.max(ancho, fondo)); roof.castShadow = true; g.add(roof);
  bloque(g, 1.8, 3, 0.3, puerta, 0, 1.5, fondo / 2 + 0.05);
  for (const wx of [-ancho * 0.3, ancho * 0.3]) {
    bloque(g, 1.8, 1.6, 0.2, '#ffffff', wx, alto * 0.58, fondo / 2 + 0.05, { sombra: false });
    bloque(g, 1.5, 1.3, 0.1, new THREE.MeshStandardMaterial({ color: '#8fd0ff', roughness: 0.15, emissive: '#3b6f99', emissiveIntensity: 0.25 }), wx, alto * 0.58, fondo / 2 + 0.16, { sombra: false });
  }
  return g;
}
export function farola(x, z, { noche = false } = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  bloque(g, 0.35, 6, 0.35, '#2b2b33', 0, 3, 0);
  bloque(g, 0.9, 0.5, 0.9, '#2b2b33', 0, 6.1, 0);
  const l = bloque(g, 0.7, 0.4, 0.7, brillo('#ffe9a8', noche ? 3 : 0.6), 0, 5.75, 0, { sombra: false });
  if (noche) { const p = new THREE.PointLight('#ffd98a', 30, 14, 2); p.position.set(0, 5.4, 0); g.add(p); }
  return g;
}
export function lucesColgantes(a, b, { n = 14, caida = 1.2, colores = ['#ffcf6b', '#ff7a8a', '#7ad7ff', '#b4ff8a'] } = {}) {
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = new THREE.Vector3().lerpVectors(a, b, t); p.y -= Math.sin(t * Math.PI) * caida; pts.push(p);
    if (i > 0 && i < n) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), brillo(colores[i % colores.length], 3)); m.position.copy(p); m.position.y -= 0.25; g.add(m); }
  }
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#222' })));
  return g;
}
export function montanas(radio = 260, n = 14, color = '#5fae5a', semilla = 9) {
  const g = new THREE.Group(), r = azar(semilla);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.3, h = 40 + r() * 50;
    const m = new THREE.Mesh(new THREE.ConeGeometry(40 + r() * 30, h, 5), mate(sombrear(color, (r() - 0.5) * 0.12), { flatShading: true }));
    m.position.set(Math.cos(a) * radio, h / 2 - 2, Math.sin(a) * radio); m.rotation.y = r() * 3; g.add(m);
  }
  return g;
}

/** Letrero con texto (canvas) sobre un bloque. */
export function letrero(texto, { ancho = 8, alto = 2, fondo = '#1d1612', color = '#ffd23f', borde = '#c39a57', fuente = 'Anton', luz = 0.0, focos = false } = {}) {
  const g = new THREE.Group();
  const tex = texturaTexto((c, w, h) => {
    c.fillStyle = fondo; c.fillRect(0, 0, w, h);
    c.strokeStyle = borde; c.lineWidth = h * 0.08; c.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12);
    c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle';
    let fs = h * 0.62; c.font = `400 ${fs}px ${fuente}, Impact, sans-serif`;
    while (c.measureText(texto).width > w * 0.86 && fs > 10) { fs -= 4; c.font = `400 ${fs}px ${fuente}, Impact, sans-serif`; }
    c.fillText(texto, w / 2, h / 2 + fs * 0.04);
  }, 1024, Math.round(1024 * alto / ancho));
  const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: luz, roughness: 0.5 });
  const cara = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), mat); cara.position.z = 0.26; g.add(cara);
  bloque(g, ancho + 0.3, alto + 0.3, 0.5, '#2a1d18', 0, 0, 0);
  if (focos) {
    for (let i = 0; i < Math.round(ancho * 1.6); i++) for (const y of [alto / 2 + 0.25, -alto / 2 - 0.25]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), brillo('#ffe08a', 2.5));
      b.position.set(-ancho / 2 + (i + 0.5) * (ancho / Math.round(ancho * 1.6)), y, 0.3); g.add(b);
    }
  }
  return g;
}

/** Pantalla que muestra una imagen (o una secuencia de cuadros) dentro del mundo 3D. */
export class Pantalla {
  constructor(ancho = 16, alto = 9, { marco = '#1a1a1a', brilloPantalla = 1.0, resolucion = 1920 } = {}) {
    this.grupo = new THREE.Group();
    this.canvas = document.createElement('canvas'); this.canvas.width = resolucion; this.canvas.height = Math.round(resolucion * alto / ancho);
    this.ctx = this.canvas.getContext('2d'); this.ctx.fillStyle = '#0d0d10'; this.ctx.fillRect(0, 0, resolucion, this.canvas.height);
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    const mat = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false });
    mat.color.setScalar(brilloPantalla);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), mat); p.position.z = 0.16; this.grupo.add(p);
    bloque(this.grupo, ancho + 0.5, alto + 0.5, 0.3, marco, 0, 0, 0);
    this.actual = null;
  }
  /** Dibuja la imagen ya cargada (HTMLImageElement). */
  mostrar(img) {
    if (!img || img === this.actual) return;
    this.actual = img;
    const { width: w, height: h } = this.canvas, k = Math.max(w / img.width, h / img.height);
    this.ctx.fillStyle = '#000'; this.ctx.fillRect(0, 0, w, h);
    this.ctx.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
    this.tex.needsUpdate = true;
  }
}

/** Butaca de cine con etiqueta (A1, B2…). */
export function butaca(etiqueta, { color = '#c8282e' } = {}) {
  const g = new THREE.Group();
  bloque(g, 2.2, 0.6, 2.0, color, 0, 1.3, 0.1, { r: 0.18 });
  bloque(g, 2.2, 2.4, 0.5, color, 0, 2.3, -0.85, { r: 0.2 });
  bloque(g, 0.3, 1.2, 2.0, '#5a1a1a', -1.2, 1.4, 0.0); bloque(g, 0.3, 1.2, 2.0, '#5a1a1a', 1.2, 1.4, 0.0);
  bloque(g, 0.5, 1.0, 0.5, '#2a2a2a', 0, 0.5, 0);
  if (etiqueta) {
    const tex = texturaTexto((c, w, h) => { c.fillStyle = '#ffffff'; c.font = `800 ${h * 0.6}px "DM Sans", Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(etiqueta, w / 2, h / 2 + 4); }, 256, 128);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.55), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    p.position.set(0, 2.9, -1.11); p.rotation.y = Math.PI; g.add(p);
    g.userData.etiqueta = p;
  }
  return g;
}

/** Candado 3D (abierto/cerrado se controla con `abrir(p)`, p de 0 a 1). */
export function candado({ color = '#f2b51d', escala = 1 } = {}) {
  const g = new THREE.Group();
  const oro = new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.3 });
  const cuerpo = new THREE.Mesh(R(2.4, 2.0, 1.0, 0.25), oro); cuerpo.castShadow = true; g.add(cuerpo);
  const ojo = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 16), mate('#3a2a10')); ojo.rotation.x = Math.PI / 2; ojo.position.set(0, 0.1, 0.51); g.add(ojo);
  const ranura = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.2), mate('#3a2a10')); ranura.position.set(0, -0.25, 0.51); g.add(ranura);
  const arco = new THREE.Group(); arco.position.set(-0.7, 1.0, 0);
  const metal = new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 0.8, roughness: 0.25 });
  const toro = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.2, 10, 24, Math.PI), metal); toro.position.set(0.7, 0.6, 0); arco.add(toro);
  for (const x of [0, 1.4]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.7, 12), metal); c.position.set(x, 0.3, 0); arco.add(c); }
  g.add(arco); g.scale.setScalar(escala);
  g.userData.abrir = p => { arco.position.y = 1.0 + p * 0.55; arco.rotation.y = p * 1.2; };
  return g;
}

/** Moneda (cilindro dorado con "$"). */
export function moneda(simbolo = '$') {
  const tex = texturaTexto((c, w, h) => { c.fillStyle = '#ffcb2f'; c.fillRect(0, 0, w, h); c.fillStyle = '#c98a00'; c.font = `900 ${h * 0.62}px "DM Sans"`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(simbolo, w / 2, h / 2 + 6); }, 128, 128);
  const lado = new THREE.MeshStandardMaterial({ color: '#e7a90f', metalness: 0.6, roughness: 0.3 });
  const caraM = new THREE.MeshStandardMaterial({ map: tex, metalness: 0.4, roughness: 0.35, emissive: '#5a3c00', emissiveIntensity: 0.3 });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.16, 28), [lado, caraM, caraM]);
  m.rotation.x = Math.PI / 2;
  const g = new THREE.Group(); g.add(m); return g;
}

/* ------------------------------------------------------------- escenarios */

/** Pueblo de día/noche con calle, casas, árboles, montañas y nubes. Devuelve {grupo, puntos}. */
export function pueblo({ semilla = 4, noche = false, cine = true } = {}) {
  const g = new THREE.Group(), r = azar(semilla);
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), mate('#5cbf4f')); suelo.rotation.x = -Math.PI / 2; suelo.receiveShadow = true; g.add(suelo);
  const calle = new THREE.Mesh(new THREE.PlaneGeometry(14, 400), mate('#4a4e5a')); calle.rotation.x = -Math.PI / 2; calle.position.set(0, 0.02, 0); calle.receiveShadow = true; g.add(calle);
  for (let z = -195; z < 200; z += 8) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 3.5), mate('#ffd23f')); l.rotation.x = -Math.PI / 2; l.position.set(0, 0.04, z); g.add(l); }
  for (const x of [-9, 9]) { const a = new THREE.Mesh(new THREE.BoxGeometry(4, 0.4, 400), mate('#d9d4c7')); a.position.set(x, 0.2, 0); a.receiveShadow = true; g.add(a); }
  const colores = [['#f2d7a6', '#d0533b'], ['#cfe6f7', '#3b6fb6'], ['#f7d1e0', '#9b4a8c'], ['#e9f1c6', '#4f8a3c'], ['#fbe2b5', '#e0892b']];
  for (let i = 0; i < 9; i++) for (const lado of [-1, 1]) {
    const z = -90 + i * 22 + r() * 4; if (cine && lado === 1 && Math.abs(z - 0) < 22) continue;
    const [p, t] = colores[Math.floor(r() * colores.length)];
    g.add(casa(lado * (22 + r() * 3), z, { pared: p, techo: t, rot: lado > 0 ? -Math.PI / 2 : Math.PI / 2, ancho: 9 + r() * 3, alto: 4.5 + r() * 2 }));
    g.add(arbol(lado * (14 + r() * 2), z + 9, { semilla: i * 7 + lado, alto: 0.9 + r() * 0.4, tipo: r() > 0.7 ? 'pino' : 'redondo' }));
    if (i % 2 === 0) g.add(farola(lado * 11.5, z + 3, { noche }));
  }
  for (let i = 0; i < 30; i++) { const a = r() * Math.PI * 2, d = 60 + r() * 120; g.add(arbol(Math.cos(a) * d, Math.sin(a) * d, { semilla: i + 50, alto: 1 + r(), tipo: r() > 0.5 ? 'pino' : 'redondo' })); }
  g.add(montanas(300, 16, noche ? '#3b6b5a' : '#5fae5a'));
  if (!noche) for (let i = 0; i < 9; i++) g.add(nube(-150 + r() * 300, 45 + r() * 25, -150 + r() * 300, 1 + r() * 0.8, i + 2));
  const puntos = {};
  if (cine) { const c = edificioCine({ noche }); c.grupo.position.set(30, 0, 0); c.grupo.rotation.y = -Math.PI / 2; g.add(c.grupo);
    puntos.cine = new THREE.Vector3(30, 0, 0); puntos.puertaCine = new THREE.Vector3(18.5, 0, 0); }
  if (noche) {
    for (let i = 0; i < 6; i++) g.add(lucesColgantes(new THREE.Vector3(-11, 7, -40 + i * 14), new THREE.Vector3(11, 7, -40 + i * 14)));
  }
  return { grupo: g, puntos };
}

/** Fachada del cine con marquesina y taquilla. */
export function edificioCine({ noche = false, nombre = 'CINESPOT' } = {}) {
  const g = new THREE.Group();
  bloque(g, 26, 14, 16, '#7a2a2a', 0, 7, -2, { r: 0.2 });
  bloque(g, 27, 1.2, 17, '#c39a57', 0, 14.4, -2);
  const m = letrero(nombre, { ancho: 18, alto: 3.6, fondo: '#25160f', color: '#ffd23f', luz: noche ? 1.4 : 0.5, focos: true });
  m.position.set(0, 11.2, 6.4); g.add(m);
  bloque(g, 20, 0.6, 3.5, '#c39a57', 0, 8.6, 7.2);
  for (const x of [-5, 5]) bloque(g, 4.2, 6.4, 0.4, '#2b1a14', x, 3.2, 6.05);
  for (const x of [-5, 5]) bloque(g, 3.6, 5.8, 0.2, new THREE.MeshStandardMaterial({ color: '#f6c26b', emissive: '#f6a83b', emissiveIntensity: noche ? 1.2 : 0.35 }), x, 3.2, 6.2, { sombra: false });
  const alfombra = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), mate('#b3202a')); alfombra.rotation.x = -Math.PI / 2; alfombra.position.set(0, 0.06, 11); alfombra.receiveShadow = true; g.add(alfombra);
  for (const x of [-9, 9]) { bloque(g, 0.4, 2.2, 0.4, '#c39a57', x, 1.1, 14); }
  for (const x of [-12.5, 12.5]) { const p = letrero('ESTRENO', { ancho: 3, alto: 4.2, fondo: '#2a1f4a', color: '#ffffff', luz: noche ? 0.8 : 0.2 }); p.position.set(x, 4, 6.3); g.add(p); }
  return { grupo: g };
}

/** Interior de la sala: pantalla gigante, filas de butacas A–D x 1–3, telones y apliques. */
export function salaCine({ filas = 'ABCD', columnas = 3 } = {}) {
  const g = new THREE.Group();
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(60, 70), mate('#3a1f24')); piso.rotation.x = -Math.PI / 2; piso.receiveShadow = true; g.add(piso);
  bloque(g, 60, 26, 1, '#2a1a1d', 0, 13, -22, { r: 0 }); // pared frontal
  bloque(g, 1, 26, 70, '#33202a', -26, 13, 10, { r: 0 }); bloque(g, 1, 26, 70, '#33202a', 26, 13, 10, { r: 0 });
  bloque(g, 60, 1, 70, '#1d1216', 0, 26, 10, { r: 0, sombra: false });
  const pantalla = new Pantalla(32, 18, { marco: '#111' }); pantalla.grupo.position.set(0, 13.2, -21.2); g.add(pantalla.grupo);
  for (const lado of [-1, 1]) for (let i = 0; i < 6; i++) bloque(g, 1.1, 20, 1.2, i % 2 ? '#a51e27' : '#c4262f', lado * (17.5 + i * 1.05), 10, -20.5, { r: 0.3 });
  for (const lado of [-1, 1]) for (let i = 0; i < 4; i++) {
    const a = bloque(g, 1.2, 1.6, 0.6, brillo('#ffc874', 2.2), lado * 25.3, 9, -8 + i * 10, { sombra: false });
    const p = new THREE.PointLight('#ffb866', 22, 16, 2); p.position.set(lado * 24, 9, -8 + i * 10); g.add(p);
  }
  const butacas = {};
  [...filas].forEach((f, i) => {
    for (let c = 1; c <= columnas; c++) {
      const b = butaca(`${f}${c}`); const x = (c - (columnas + 1) / 2) * 3.4, z = -6 + i * 4.2;
      b.position.set(x, i * 0.6, z); b.rotation.y = Math.PI; g.add(b);
      if (i > 0) bloque(g, 14, i * 0.6, 4.2, '#2c181c', 0, i * 0.3, z, { r: 0 });
      butacas[`${f}${c}`] = b;
    }
  });
  return { grupo: g, pantalla, butacas };
}

/** Sala de "servidores": suelo cuadriculado neón, racks y una puerta con candado (la sección crítica). */
export function zonaCritica({ color = '#33e0ff' } = {}) {
  const g = new THREE.Group();
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: '#12141c', roughness: 0.35, metalness: 0.2 }));
  piso.rotation.x = -Math.PI / 2; piso.receiveShadow = true; g.add(piso);
  const rej = new THREE.GridHelper(80, 32, color, color); rej.position.y = 0.02; rej.material.transparent = true; rej.material.opacity = 0.35; g.add(rej);
  for (const lado of [-1, 1]) for (let i = 0; i < 5; i++) {
    const rack = new THREE.Group(); rack.position.set(lado * 16, 0, -20 + i * 7);
    bloque(rack, 3, 9, 4, '#1f2330', 0, 4.5, 0);
    for (let k = 0; k < 7; k++) bloque(rack, 0.3, 0.3, 0.1, brillo(k % 3 ? '#39ff9a' : color, 2.5), -lado * 1.55, 1.5 + k * 1.0, -1 + (k % 2), { sombra: false });
    g.add(rack);
  }
  // marco de la puerta de la sección crítica
  const puerta = new THREE.Group(); puerta.position.set(0, 0, -6);
  bloque(puerta, 1.2, 11, 1.2, '#2a2f40', -5, 5.5, 0); bloque(puerta, 1.2, 11, 1.2, '#2a2f40', 5, 5.5, 0); bloque(puerta, 11.2, 1.2, 1.2, '#2a2f40', 0, 11, 0);
  const luz = bloque(puerta, 10, 0.3, 0.3, brillo(color, 3), 0, 10.3, 0.6, { sombra: false });
  const hoja = bloque(puerta, 8.6, 9.8, 0.4, new THREE.MeshStandardMaterial({ color: '#3b4260', roughness: 0.4, metalness: 0.4, transparent: true, opacity: 0.9 }), 0, 4.9, 0);
  const cand = candado({ escala: 0.9 }); cand.position.set(0, 5.5, 0.9); puerta.add(cand);
  const cartel = letrero('SECCIÓN CRÍTICA', { ancho: 9, alto: 1.4, fondo: '#0d1020', color, borde: color, luz: 1.2 }); cartel.position.set(0, 12.6, 0.2); puerta.add(cartel);
  g.add(puerta);
  return { grupo: g, puerta, hoja, candado: cand, luz };
}
