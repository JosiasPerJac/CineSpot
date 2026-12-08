// Motor "Cubo": arma la escena desde una historia y dibuja cualquier instante t de forma determinista.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Personaje } from './personaje.js';
import * as M from './mundo.js';
import { Efectos } from './fx.js';
import { Overlay, palabrasDesdeLineas } from './overlay.js';
import { evaluarCamara } from './camara.js';
import { kf, rad, clamp } from './util.js';

/** Valor discreto en el tiempo: 'feliz' o [[0,'neutral'],[1.2,'sorpresa']]. */
function paso(t, v) {
  if (!Array.isArray(v) || !Array.isArray(v[0])) return v;
  let r = v[0][1]; for (const [k, x] of v) if (t >= k) r = x; return r;
}

export class Motor {
  constructor(historia, { ancho, alto } = {}) {
    this.h = historia;
    this.W = ancho ?? historia.ancho ?? 1920; this.H = alto ?? historia.alto ?? 1080;
    this.fps = historia.fps ?? 30;
    const lienzo = document.getElementById('lienzo'), capa = document.getElementById('capa');
    lienzo.width = capa.width = this.W; lienzo.height = capa.height = this.H;
    this.renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1); this.renderer.setSize(this.W, this.H, false);
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping; this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.escena = new THREE.Scene();
    this.camara = new THREE.PerspectiveCamera(42, this.W / this.H, 0.1, 2000);
    this.ambiente = new M.Ambiente(this.escena);
    // luz de relleno desde la cámara: mantiene las caras legibles en cualquier escena
    this.relleno = new THREE.DirectionalLight('#ffffff', 0.6); this.escena.add(this.relleno); this.escena.add(this.relleno.target);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.escena, this.camara));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(this.W, this.H), 0.3, 0.45, 0.92); this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.overlay = new Overlay(capa, historia.subtitulos?.estilo);
    this.efectos = new Efectos(this.escena);
    this.mundos = {}; this.actores = {}; this.imagenes = new Map();
    this.tomas = [...historia.tomas].sort((a, b) => a.desde - b.desde);
    this.duracion = historia.duracion ?? Math.max(...this.tomas.map(t => t.hasta));
    const sub = historia.subtitulos ?? {};
    this.palabras = sub.palabras ?? (sub.lineas ? palabrasDesdeLineas(sub.lineas) : []);
    this.ctxTiempo = 0;
  }

  async preparar() {
    await document.fonts.ready;
    for (const [id, crear] of Object.entries(this.h.mundos ?? {})) {
      const m = crear(M, THREE); m.grupo.visible = false; this.escena.add(m.grupo); this.mundos[id] = m;
    }
    for (const [id, o] of Object.entries(this.h.actores ?? {})) {
      const p = new Personaje({ nombre: id, ...o }); p.raiz.visible = false; this.escena.add(p.raiz); this.actores[id] = p;
    }
    // imágenes que se mostrarán en pantallas (rutas absolutas desde /video)
    const rutas = new Set();
    for (const tm of this.tomas) for (const p of tm.pantallas ?? []) {
      if (p.imagen) rutas.add(p.imagen);
    }
    await Promise.all([...rutas].map(r => this.cargarImagen(r)));
    if (this.h.preparar) await this.h.preparar(this);
  }
  cargarImagen(ruta) {
    if (this.imagenes.has(ruta)) { const p = this.imagenes.get(ruta); this.imagenes.delete(ruta); this.imagenes.set(ruta, p); return p; }
    const p = new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error('No se pudo cargar ' + ruta)); i.src = ruta; });
    this.imagenes.set(ruta, p);
    if (this.imagenes.size > 80) this.imagenes.delete(this.imagenes.keys().next().value); // caché acotada
    return p;
  }

  tomaEn(t) { let r = this.tomas[0]; for (const tm of this.tomas) if (t >= tm.desde) r = tm; return r; }

  /** Estado de un actor en la toma (posición, giro) a tiempo local tl. */
  estadoActor(toma, id, tl) {
    const s = toma.actores?.[id];
    if (!s) return null;
    const pos = new THREE.Vector3(...kf(tl, s.pos ?? [0, 0, 0]));
    let yaw;
    if (s.rot !== undefined) yaw = rad(kf(tl, s.rot));
    else if (s.mira) {
      const obj = s.mira === 'camara' ? this.camara.position : this.puntoEnToma(toma, s.mira, tl);
      yaw = Math.atan2(obj.x - pos.x, obj.z - pos.z);
    } else if (Array.isArray(s.pos?.[0])) { // orientarse según el movimiento
      const a = new THREE.Vector3(...kf(tl - 0.05, s.pos)), b = new THREE.Vector3(...kf(tl + 0.05, s.pos));
      yaw = b.distanceTo(a) > 1e-4 ? Math.atan2(b.x - a.x, b.z - a.z) : Math.atan2(...(() => { const f = s.pos[s.pos.length - 1][1], i = s.pos[0][1]; return [f[0] - i[0], f[2] - i[2]]; })());
    } else yaw = 0;
    return { pos, yaw, s };
  }
  puntoEnToma(toma, ref, tl) {
    if (Array.isArray(ref)) return new THREE.Vector3(...ref);
    if (typeof ref === 'string' && toma.actores?.[ref]) return new THREE.Vector3(...kf(tl, toma.actores[ref].pos ?? [0, 0, 0]));
    if (typeof ref === 'string') { const m = this.mundos[toma.mundo]; if (m?.puntos?.[ref]) return m.puntos[ref].clone(); }
    return new THREE.Vector3();
  }

  async render(t) {
    const toma = this.tomaEn(t), tl = t - toma.desde, dur = toma.hasta - toma.desde;
    for (const [id, m] of Object.entries(this.mundos)) m.grupo.visible = id === toma.mundo;
    const mundo = this.mundos[toma.mundo];
    // actores
    const yaws = {};
    for (const [id, p] of Object.entries(this.actores)) {
      const e = this.estadoActor(toma, id, tl);
      p.raiz.visible = !!e;
      if (!e) continue;
      p.raiz.position.copy(e.pos); p.raiz.rotation.y = e.yaw; yaws[id] = e.yaw;
      p.raiz.scale.setScalar((e.s.escala ?? 1) * kf(tl, e.s.tam ?? 1));
      p.animar(paso(tl, e.s.anim ?? 'quieto'), tl + (e.s.fase ?? 0), e.s.intensidad ?? 1);
      p.setCara(paso(tl, e.s.cara ?? 'neutral'), t);
    }
    const ctx = {
      semilla: this.tomas.indexOf(toma) * 13,
      punto: (ref, tt) => this.puntoEnToma(toma, ref, tt),
      orientacion: (ref) => (typeof ref === 'string' && yaws[ref] !== undefined ? yaws[ref] : 0),
    };
    // pantallas con imágenes
    for (const p of toma.pantallas ?? []) {
      const pant = p.objeto ? p.objeto(mundo) : mundo?.pantalla;
      if (!pant) continue;
      let ruta = p.imagen;
      if (p.secuencia) { // cuadros: rutas a ritmo fijo (fps) o [{src, t}] con su propio tiempo
        const { cuadros, fps = 30, desde = 0, velocidad = 1 } = p.secuencia, tt = desde + tl * velocidad;
        if (typeof cuadros[0] === 'string') ruta = cuadros[clamp(Math.floor(tt * fps), 0, cuadros.length - 1)];
        else { let r = cuadros[0].src; for (const c of cuadros) { if (c.t <= tt) r = c.src; else break; } ruta = r; }
      }
      if (ruta) pant.mostrar(await this.cargarImagen(ruta));
    }
    if (toma.actualizar) toma.actualizar({ t, tl, dur, mundo, motor: this, actores: this.actores });
    // luz, cámara y efectos
    const centro = this.puntoEnToma(toma, toma.centro ?? Object.keys(toma.actores ?? {})[0] ?? [0, 0, 0], tl);
    const exp = this.ambiente.aplicar(toma.hora ?? 'dia', centro, toma.radioSombra ?? 45);
    this.renderer.toneMappingExposure = (toma.exposicion ?? exp);
    this.bloom.strength = toma.bloom ?? ((toma.hora === 'noche' || toma.hora === 'interior') ? 0.5 : 0.2);
    evaluarCamara(toma.camara ?? { plano: 'general', objetivo: centro.toArray() }, tl, dur, ctx, this.camara);
    this.relleno.position.copy(this.camara.position).add(new THREE.Vector3(0, 3, 0));
    this.relleno.target.position.copy(centro).setY(centro.y + 3);
    this.relleno.intensity = toma.relleno ?? ({ dia: 0.55, tarde: 0.7, noche: 1.3, interior: 1.1 }[toma.hora ?? 'dia'] ?? 0.6);
    this.efectos.actualizar(toma.fx, tl, ctx, this.tomas.indexOf(toma));
    this.composer.render();
    const fin = this.h.fundidoFinal ?? 0.6;
    this.overlay.dibujar(t, {
      palabras: this.palabras, rotulos: [...(this.h.rotulos ?? []), ...((toma.rotulos ?? []).map(r => ({ ...r, desde: r.desde + toma.desde, hasta: r.hasta + toma.desde })))],
      toma, vineta: toma.vineta ?? 0.32,
      transicionSalida: t > this.duracion - fin ? clamp((t - (this.duracion - fin)) / fin) : (t < 0.3 ? 1 - t / 0.3 : 0),
    });
  }

  /** Lista de sonidos sugeridos por los eventos de la historia (para mezclar el audio). */
  eventosSonido() {
    const ev = [];
    for (const tm of this.tomas) {
      if (tm.transicion === 'flash' || tm.transicion === 'barrido') ev.push({ t: tm.desde, tipo: 'whoosh' });
      for (const f of tm.fx ?? []) {
        const tipo = { popup: 'pop', monedas: 'moneda', chispas: 'brillo', confeti: 'fiesta', icono: 'pop' }[f.tipo];
        if (tipo) ev.push({ t: tm.desde + f.t, tipo: f.sonido ?? tipo });
      }
      for (const s of tm.sonidos ?? []) ev.push({ t: tm.desde + s.t, tipo: s.tipo });
      for (const r of tm.rotulos ?? []) if (r.estilo === 'sello') ev.push({ t: tm.desde + r.desde, tipo: 'golpe' });
    }
    for (const r of this.h.rotulos ?? []) if (r.estilo === 'sello') ev.push({ t: r.desde, tipo: 'golpe' });
    return ev.sort((a, b) => a.t - b.t);
  }
}
