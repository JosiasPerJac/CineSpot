// CineSpot · video animado de presentación (1080p horizontal, ~1:55).
// La narración y sus tiempos salen de voces/completo.wav y voces/tiempos.json (armar_narracion.py).
import * as THREE from 'three';

const OFF = 0.6; // la voz empieza 0.6 s después del primer cuadro
const T = await (await fetch('/video/voces/tiempos.json')).json();
const L = n => { const l = T.lineas.find(x => x.n === n); return { d: l.desde + OFF, h: l.hasta + OFF, l }; };
const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9.]/g, '');
/** Momento (en el video) en que empieza la palabra `w` de la línea n (k = número de aparición). */
function W(n, w, k = 1) {
  const ps = L(n).l.palabras; let c = 0;
  for (const p of ps) if (norm(p.w).replace(/\.$/, '') === norm(w)) { if (++c === k) return p.t0 + OFF; }
  throw new Error(`No encontré «${w}» (${k}) en la línea ${n}`);
}

// --- secuencias de las grabaciones reales de la interfaz
async function secuencia(seg) {
  const txt = await (await fetch(`/video/build/segmentos/${seg}/lista.txt`)).text();
  const out = []; let t = 0;
  for (const [, f, d] of txt.matchAll(/file '([^']+)'\nduration ([\d.]+)/g)) { out.push({ src: `/video/build/segmentos/${seg}/${f}`, t }); t += Number(d); }
  return out;
}
const UI = {
  interfaz: await secuencia('interfaz'), sinLock: await secuencia('sim_sin_lock'),
  conLock: await secuencia('sim_con_lock'), comparar: await secuencia('comparar'),
};
const DEMO = '/video/build/segmentos/demo_sin_lock/f00150.jpg';
const CONSOLA = '/video/build/escenas/consola/f00179.jpg';

// --- subtítulos: palabras reales de la narración, en grupos cortos por línea
const palabras = [];
let grupo = 0;
for (const l of T.lineas) {
  let n = 0;
  l.palabras.forEach((p, i) => {
    const w = p.w.replace(/\*/g, '');
    palabras.push({ w, t0: p.t0 + OFF, t1: (l.palabras[i + 1]?.t0 ?? p.t1 + 0.25) + OFF, destacar: /\*/.test(p.w), grupo });
    n++;
    const restantes = l.palabras.length - i - 1;
    if ((n >= 3 || (/[.,:;!?»]$/.test(w) && n >= 2)) && restantes !== 1) { grupo++; n = 0; }
  });
  grupo++;
}
// el último grupo de cada línea se queda hasta el final de la línea
for (let i = 0; i < palabras.length - 1; i++) if (palabras[i + 1].grupo !== palabras[i].grupo) palabras[i].t1 = Math.min(palabras[i].t1, palabras[i + 1].t0);

// --- utilidades de escena
const A1 = [-3.4, 0, -6], A2 = [0, 0, -6], A3 = [3.4, 0, -6];
const sentadoEn = (b, dz = 0.25) => [b[0], 0.62, b[2] + dz];     // posición para sentarse en una butaca de la fila A
const frenteA = (b, dx = 0, dz = -2.8) => [b[0] + dx, 0, b[2] + dz]; // de pie entre la pantalla y la fila A
function estadoCritica(mundo, tl, { candado = 'cerrado', abrir = 0, hoja = 0, luz = '#33e0ff' } = {}) {
  const c = mundo.candado;
  const visible = candado !== 'oculto';
  c.visible = visible;
  const esc = typeof candado === 'number' ? candado : 1;
  c.scale.setScalar(0.9 * esc);
  c.userData.abrir(typeof abrir === 'function' ? abrir(tl) : abrir);
  const h = typeof hoja === 'function' ? hoja(tl) : hoja;
  mundo.hoja.position.y = 4.9 + h * 9.5;
  mundo.luz.material.color.set(luz); mundo.luz.material.emissive.set(luz);
}
const rampa = (a, b) => tl => Math.min(1, Math.max(0, (tl - a) / (b - a)));
const pop = (a, d = 0.3) => tl => { const x = Math.min(1, Math.max(0, (tl - a) / d)); return x === 0 ? 0.001 : 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2); };

/** Mundo de datos: el entero (un asiento) y el diccionario (toda la sala) como objetos neón. */
function mundoDatos(M) {
  const base = M.zonaCritica({ color: '#7c6bff' });
  base.puerta.visible = false;
  const g = base.grupo;
  const ent = new THREE.Group(); ent.position.set(-9, 0, -4); g.add(ent);
  M.bloque(ent, 4, 3, 4, '#1f2330', 0, 1.5, 0);
  const cero = M.letrero('0', { ancho: 5, alto: 5, fondo: '#0d1a12', color: '#7cff6b', borde: '#7cff6b', luz: 1.1, fuente: 'Anton' }); cero.position.set(0, 5.8, 0); ent.add(cero);
  const uno = M.letrero('1', { ancho: 5, alto: 5, fondo: '#2a0d10', color: '#ff5a4a', borde: '#ff5a4a', luz: 1.1, fuente: 'Anton' }); uno.position.set(0, 5.8, 0); ent.add(uno); uno.visible = false;
  const tEnt = M.letrero('ENTERO', { ancho: 6, alto: 1.4, fondo: '#0d1020', color: '#ffffff', borde: '#7c6bff', luz: 0.45 }); tEnt.position.set(0, 9.4, 0); ent.add(tEnt);
  const dic = new THREE.Group(); dic.position.set(9, 0, -4); g.add(dic);
  const tDic = M.letrero('DICCIONARIO', { ancho: 10, alto: 1.4, fondo: '#0d1020', color: '#ffffff', borde: '#7c6bff', luz: 0.45 }); tDic.position.set(0, 11.6, 0); dic.add(tDic);
  const fichas = {};
  [...'ABCD'].forEach((f, i) => [1, 2, 3].forEach((c, j) => {
    const id = `${f}${c}`;
    const libre = M.letrero(`${id} · libre`, { ancho: 3.1, alto: 1.7, fondo: '#0d2216', color: '#9dffb0', borde: '#3fbf5f', luz: 0.9 });
    const ocup = M.letrero(`${id} · Mateo`, { ancho: 3.1, alto: 1.7, fondo: '#2a1010', color: '#ffb0a0', borde: '#e0473a', luz: 0.9 }); ocup.visible = false;
    for (const x of [libre, ocup]) { x.position.set((j - 1) * 3.5, 9.4 - i * 2.1, 0); dic.add(x); }
    fichas[id] = { libre, ocup };
  }));
  return { ...base, entero: { cero, uno }, fichas, puntos: { entero: new THREE.Vector3(-9, 0, -4), dicc: new THREE.Vector3(9, 0, -4) } };
}

/** Pueblo con un kiosco de reservas frente al cine. */
function puebloConKiosco(M, noche = false) {
  const m = M.pueblo({ semilla: 4, noche });
  const k = new THREE.Group(); k.position.set(14.5, 0, 0); k.rotation.y = -Math.PI / 2; m.grupo.add(k);
  M.bloque(k, 3, 3.6, 1.6, '#2b2f40', 0, 1.8, 0);
  const pant = M.letrero('A1 · LIBRE', { ancho: 2.6, alto: 1.1, fondo: '#0d2216', color: '#9dffb0', borde: '#3fbf5f', luz: 1 }); pant.position.set(0, 3.0, 0.82); k.add(pant);
  const boton = M.letrero('RESERVAR', { ancho: 2.6, alto: 0.9, fondo: '#d8322a', color: '#ffffff', borde: '#ffd23f', luz: 0.6, fuente: '"DM Sans"' }); boton.position.set(0, 1.85, 0.82); k.add(boton);
  m.puntos.kiosco = new THREE.Vector3(14.5, 0, 0);
  return m;
}

function salaConFoco(M) {
  const s = M.salaCine();
  const foco = new THREE.SpotLight('#fff1c9', 260, 40, 0.32, 0.5, 1.6); foco.position.set(-3.4, 22, -4); foco.target.position.set(...A1); foco.castShadow = false;
  s.grupo.add(foco); s.grupo.add(foco.target); s.foco = foco;
  s.puntos = { A1: new THREE.Vector3(...A1) };
  return s;
}

// --- cortes sincronizados con la voz
const c = {
  s1: 0, s2: W(1, 'un') - 0.12, s3: W(1, 'y') - 0.08, s4: L(2).d - 0.15, s5: L(3).d - 0.1, s6: W(3, 'esto') - 0.1, s7: W(3, 'un') - 0.1,
  s8: L(4).d - 0.12, s9: W(4, 'todos') - 0.1, s10: L(5).d - 0.12, s11: W(5, 'consola') - 0.45, s12: L(6).d - 0.12, s13: W(6, 'complejo') - 0.25,
  s14: L(7).d - 0.12, s15: W(7, 'con') - 0.3, s16: L(8).d - 0.12, s17: W(8, 'todos') - 0.1, s18: L(9).d - 0.12, s19: W(9, 'comprobar') - 0.1,
  s20: W(9, 'procesar') - 0.1, s21: W(9, 'marcarla') - 0.25, s22: W(9, 'esos') - 0.12, s23: L(10).d - 0.12, s24: W(10, 'mateo') - 0.1,
  s25: W(10, 'leen') - 0.12, s26: L(11).d - 0.12, s27: W(11, 'reciben') - 0.35, s28: W(11, 'queda') - 0.45, s29: L(12).d - 0.12,
  s30: W(12, 'solo') - 0.3, s31: W(12, 'esto') - 0.1, s32: L(13).d - 0.12, s33: W(13, 'el') - 0.1, s34: L(14).d - 0.12, s35: W(14, 'lucia') - 0.1,
  s36: W(14, 'y', 2) - 0.12, s37: L(15).d - 0.12, s38: W(15, 'cero') - 0.12, s39: L(16).d - 0.12, s40: W(16, 'sin') - 0.12, s41: W(16, 'con', 2) - 0.12,
  s42: L(17).d - 0.12, s43: W(17, 'hace') - 0.12, s44: L(18).d - 0.12, s45: W(18, 'nos') - 0.1,
};
const FIN = L(18).h + 3.2;
const tomas = [];
const orden = Object.keys(c);
function toma(id, spec) {
  const i = orden.indexOf(id);
  const desde = c[id], hasta = i + 1 < orden.length ? c[orden[i + 1]] : FIN;
  const rel = x => x - desde; // tiempo de la toma a partir de un tiempo del video
  tomas.push({ desde, hasta, ...(typeof spec === 'function' ? spec({ rel, dur: hasta - desde }) : spec) });
}

/* =============================== 1 · Gancho =============================== */
toma('s1', ({ dur }) => ({ mundo: 'pueblo', hora: 'dia', centro: 'kiosco', radioSombra: 70,
  camara: { de: [[0, [-34, 42, 48]], [dur, [-16, 20, 24]]], a: [[0, [10, 0, -2]], [dur, [15, 3, 0]]], fov: 46, sacudida: 0.1, punch: false },
  actores: {
    mateo: { pos: [[0, [3, 0, 26]], [dur, [4, 0, 12]]], anim: 'correr' },
    lucia: { pos: [[0, [-3, 0, -24]], [dur, [-1, 0, -10]]], anim: 'correr' },
    bruno: { pos: [[0, [-6, 0, 30]], [dur, [-3, 0, 16]]], anim: 'correr' },
  },
  rotulos: [{ texto: 'FUNCIÓN F01', estilo: 'etiqueta', desde: 0.4, hasta: dur, pos: [0.04, 0.1] }] }));
toma('s2', ({ dur }) => ({ mundo: 'pueblo', hora: 'dia', transicion: 'flash',
  camara: { plano: 'bajo', objetivo: 'lucia', angulo: 0, dist: 11, alto: -2.2, sacudida: 0.7 },
  actores: {
    mateo: { pos: [[0, [-3.2, 0, -10]], [dur, [-3.2, 0, -3]]], anim: 'correr', cara: 'emocionado' },
    lucia: { pos: [[0, [0, 0, -9]], [dur, [0, 0, -2]]], anim: 'correr', cara: 'confiado', fase: 0.3 },
    bruno: { pos: [[0, [3.2, 0, -10.5]], [dur, [3.2, 0, -3.5]]], anim: 'correr', cara: 'feliz', fase: 0.6 },
  },
  rotulos: [{ texto: '1 ASIENTO', estilo: 'sello', desde: 0.15, hasta: dur, pos: [0.5, 0.2], fondo: '#d8322a' }] }));
toma('s3', ({ rel, dur }) => ({ mundo: 'pueblo', hora: 'dia', centro: 'kiosco',
  camara: { de: [[0, [24, 7, -3.5]], [dur, [22.5, 6.6, -1.8]]], a: [12.4, 3.9, 0], fov: 46, sacudida: 0.35 },
  actores: {
    mateo: { pos: [12.6, 0, -3.3], rot: 55, anim: [[0, 'caminar'], [rel(W(1, 'presionan')), 'empujar']], cara: [[0, 'confiado'], [rel(W(1, 'mismo')), 'sorpresa']] },
    lucia: { pos: [11.9, 0, 0], rot: 90, anim: [[0, 'caminar'], [rel(W(1, 'presionan')), 'empujar']], cara: [[0, 'feliz'], [rel(W(1, 'mismo')), 'sorpresa']] },
    bruno: { pos: [12.6, 0, 3.3], rot: 125, anim: [[0, 'caminar'], [rel(W(1, 'presionan')), 'empujar']], cara: [[0, 'emocionado'], [rel(W(1, 'mismo')), 'sorpresa']] },
  },
  fx: [
    { tipo: 'popup', t: rel(W(1, 'reservar')), en: [13.4, 5.4, -3.4], texto: '¡CLIC!', escala: 1.1 },
    { tipo: 'popup', t: rel(W(1, 'reservar')) + 0.04, en: [13.0, 6.0, 0], texto: '¡CLIC!', escala: 1.1, color: '#7cd7ff' },
    { tipo: 'popup', t: rel(W(1, 'reservar')) + 0.08, en: [13.4, 5.4, 3.4], texto: '¡CLIC!', escala: 1.1, color: '#8dff4a' },
    { tipo: 'chispas', t: rel(W(1, 'mismo')), en: [14, 3, 0], n: 20 },
  ],
  rotulos: [{ texto: '00:00:00.000', estilo: 'etiqueta', desde: rel(W(1, 'mismo')), hasta: dur, pos: [0.04, 0.1], acento: '#d8322a' }] }));

/* ============================ 2 · Presentación ============================ */
toma('s4', ({ rel, dur }) => ({ mundo: 'sala', hora: 'interior', centro: A1, transicion: 'flash',
  camara: { de: [[0, [-12, 5, 8]], [dur, [-7, 4, -0.5]]], a: [[0, [-3.4, 2.5, -6]], [dur, [-3.4, 2.4, -6]]], fov: 42, sacudida: 0.2 },
  fx: [{ tipo: 'icono', t: 0.3, en: A1, icono: 'pregunta', altura: 5.6, escala: 2.2 }, { tipo: 'chispas', t: rel(W(2, 'a1')), en: A1, altura: 3 }],
  rotulos: [{ texto: 'BUTACA A1', estilo: 'etiqueta', desde: 0.3, hasta: dur, pos: [0.04, 0.1] }] }));
toma('s5', ({ rel, dur }) => ({ mundo: 'pueblo', hora: 'dia', centro: [14, 0, 0],
  camara: { de: [[0, [3.5, 4.6, 0]], [dur, [5.5, 4.5, 0]]], a: [14, 4.1, 0], fov: 40 },
  actores: {
    josias: { pos: [13.5, 0, -2.2], rot: -100, anim: [[0, 'saludar'], [1.6, 'hablar']], cara: 'sonrisa' },
    jorge: { pos: [13.5, 0, 2.2], rot: -80, anim: [[0, 'quieto'], [rel(W(3, 'jorge')) - 0.1, 'saludar']], cara: [[0, 'feliz'], [rel(W(3, 'jorge')), 'sonrisa']] },
  },
  rotulos: [
    { texto: 'Josias Pérez', estilo: 'etiqueta', desde: rel(W(3, 'josias')), hasta: dur, pos: [0.08, 0.2], acento: '#3b6fd1' },
    { texto: 'Jorge Colamarco', estilo: 'etiqueta', desde: rel(W(3, 'jorge')), hasta: dur, pos: [0.6, 0.2], acento: '#d8322a' },
  ] }));
toma('s6', ({ rel, dur }) => ({ mundo: 'pueblo', hora: 'dia', centro: [22, 0, 0], transicion: 'flash',
  camara: { de: [[0, [5, 6, -9]], [dur, [13.5, 9.5, -3]]], a: [[0, [23.6, 9, 0]], [dur, [23.6, 11, 0]]], fov: 44, sacudida: 0.15 },
  fx: [{ tipo: 'chispas', t: rel(W(3, 'cinespot')), en: [22.5, 11.2, 0], n: 24 }, { tipo: 'confeti', t: rel(W(3, 'cinespot')) - 0.2, en: [19, 0, 0], ancho: 16, fondo: 16 }],
  sonidos: [{ t: rel(W(3, 'cinespot')), tipo: 'brillo' }] }));
toma('s7', ({ dur }) => ({ mundo: 'sala', hora: 'interior', centro: [0, 0, -4],
  pantallas: [{ imagen: DEMO }],
  camara: { de: [[0, [0, 6.5, 13]], [dur, [0, 7.5, 7]]], a: [[0, [0, 10, -20]], [dur, [0, 11, -20]]], fov: 50, sacudida: 0.1 },
  actores: {
    mateo: { pos: [-3.4, 0.62 + 1.2, 2.65], rot: 180, anim: 'sentado' },
    lucia: { pos: [0, 0.62 + 1.2, 2.65], rot: 180, anim: 'sentado' },
    bruno: { pos: [3.4, 0.62 + 1.2, 2.65], rot: 180, anim: 'sentado' },
  },
  rotulos: [{ texto: 'Python · threading', estilo: 'etiqueta', desde: 0.3, hasta: dur, pos: [0.04, 0.1], acento: '#3fae7a' }] }));
toma('s8', ({ rel, dur }) => ({ mundo: 'pueblo', hora: 'tarde', centro: [13, 0, 0], transicion: 'barrido',
  camara: { de: [[0, [4.5, 4.4, -1.5]], [dur, [5.5, 4.4, 1]]], a: [13, 3.8, 0], fov: 46 },
  actores: {
    mateo: { pos: [13, 0, -3.4], rot: -105, anim: 'quieto', cara: 'feliz' },
    lucia: { pos: [13.4, 0, 0], rot: -90, anim: 'quieto', cara: 'confiado' },
    bruno: { pos: [13, 0, 3.4], rot: -75, anim: 'quieto', cara: 'feliz' },
  },
  fx: [
    { tipo: 'popup', t: rel(W(4, 'hilo')) - 0.15, en: 'mateo', texto: 'HILO 1', color: '#ffb066', dur: 2.2, sube: 0.6, escala: 1.6 },
    { tipo: 'popup', t: rel(W(4, 'hilo')), en: 'lucia', texto: 'HILO 2', color: '#7cd7ff', dur: 2.2, sube: 0.6, escala: 1.6 },
    { tipo: 'popup', t: rel(W(4, 'hilo')) + 0.15, en: 'bruno', texto: 'HILO 3', color: '#8dff4a', dur: 2.2, sube: 0.6, escala: 1.6 },
  ] }));
toma('s9', ({ dur }) => ({ mundo: 'sala', hora: 'interior', centro: [0, 0, 0],
  camara: { de: [[0, [-14, 21, 26]], [dur, [-6, 20, 24]]], a: [0, 0, -2], fov: 50, sacudida: 0.1 },
  actores: {
    mateo: { pos: [[0, [-8, 0, 16]], [dur, [-8, 0, -1]]], anim: 'caminar' },
    lucia: { pos: [[0, [8, 0, 16]], [dur, [8, 0, -1]]], anim: 'caminar' },
    bruno: { pos: [[0, [0, 0, 22]], [dur, [0, 0, 8]]], anim: 'caminar' },
  },
  rotulos: [{ texto: 'MISMO TIEMPO · MISMA SALA', estilo: 'etiqueta', desde: 0.3, hasta: dur, pos: [0.04, 0.1], acento: '#7c6bff' }] }));

/* ========================= 3 · Interfaz y versiones ======================== */
toma('s10', ({ dur }) => ({ mundo: 'sala', hora: 'interior', centro: [0, 0, -10], transicion: 'flash', bloom: 0.25,
  pantallas: [{ secuencia: { cuadros: UI.interfaz, desde: 2.3, velocidad: 9.2 / dur } }],
  camara: { de: [[0, [0, 13.2, 5]], [dur, [0, 13.2, 3]]], a: [0, 13.2, -21.2], fov: 42, sacudida: 0.06, punch: false },
  rotulos: [{ texto: 'INTERFAZ WEB', estilo: 'etiqueta', desde: 0.2, hasta: dur, pos: [0.04, 0.1], acento: '#3b6fd1' }] }));
toma('s11', ({ rel, dur }) => ({ mundo: 'sala', hora: 'interior', centro: [0, 0, -10], bloom: 0.25,
  pantallas: [{ imagen: CONSOLA }],
  camara: { de: [[0, [0, 13.2, 6]], [dur, [0, 13.2, 3.5]]], a: [0, 13.2, -21.2], fov: 42, sacudida: 0.06, punch: false },
  rotulos: [
    { texto: 'CONSOLA', estilo: 'etiqueta', desde: 0.1, hasta: dur, pos: [0.04, 0.1], acento: '#c39a57' },
    { texto: '4 VERSIONES', estilo: 'sello', desde: rel(W(5, 'cuatro')), hasta: dur, pos: [0.5, 0.5], fondo: '#7c6bff' },
  ] }));
toma('s12', ({ rel, dur }) => ({ mundo: 'datos', hora: 'noche', centro: [-9, 0, -4], transicion: 'barrido', colorBarrido: '#7c6bff', bloom: 0.55,
  camara: { de: [[0, [-3, 7, 13]], [dur, [-5, 6.5, 10]]], a: [-9, 5.6, -4], fov: 46 },
  actualizar: ({ tl, mundo }) => { const uno = tl > rel(W(6, 'libre')) + 0.6; mundo.entero.cero.visible = !uno; mundo.entero.uno.visible = uno; },
  actores: { bruno: { pos: [-13.5, 0, 0.5], mira: [-9, 0, -4], anim: 'senalar', cara: 'confiado' } },
  fx: [{ tipo: 'popup', t: rel(W(6, 'libre')) - 0.1, en: [-9, 9.4, -2], texto: '0 = libre · 1 = reservado', escala: 1.1, dur: 2.5, sube: 0.4, color: '#ffffff' }],
  rotulos: [{ texto: 'BÁSICO', estilo: 'sello', desde: rel(W(6, 'basico')), hasta: dur, pos: [0.72, 0.2], fondo: '#2f8f4e', tam: 90 }] }));
toma('s13', ({ rel, dur }) => ({ mundo: 'datos', hora: 'noche', centro: [9, 0, -4], bloom: 0.55,
  camara: { de: [[0, [3, 6.5, 14]], [dur, [7, 7, 12]]], a: [9, 6.8, -4], fov: 46 },
  actores: { lucia: { pos: [3.5, 0, 2], mira: [9, 0, -4], anim: 'senalar', cara: 'feliz' } },
  rotulos: [{ texto: 'COMPLEJO', estilo: 'sello', desde: rel(W(6, 'complejo')), hasta: dur, pos: [0.25, 0.18], fondo: '#7c6bff', tam: 90 }] }));
toma('s14', ({ dur }) => ({ mundo: 'critica', hora: 'noche', centro: [0, 0, -6], transicion: 'flash', bloom: 0.55,
  actualizar: ({ tl, mundo }) => estadoCritica(mundo, tl, { candado: 'oculto', hoja: 1, luz: '#ff4a3d' }),
  camara: { de: [[0, [0, 6.5, 14]], [dur, [0, 6.5, 11]]], a: [0, 6, -6], fov: 46 },
  rotulos: [{ texto: 'SIN LOCK', estilo: 'sello', desde: 0.15, hasta: dur, pos: [0.5, 0.2], fondo: '#d8322a' }] }));
toma('s15', ({ dur }) => ({ mundo: 'critica', hora: 'noche', centro: [0, 0, -6], bloom: 0.55,
  actualizar: ({ tl, mundo }) => estadoCritica(mundo, tl, { candado: pop(0.05)(tl), abrir: 1 - rampa(0.35, 0.6)(tl), hoja: 0 }),
  camara: { de: [[0, [3, 6, 9]], [dur, [1.5, 5.8, 7]]], a: [0, 5.5, -5.2], fov: 44 },
  rotulos: [{ texto: 'CON LOCK', estilo: 'sello', desde: 0.15, hasta: dur, pos: [0.5, 0.2], fondo: '#2f8f4e' }],
  sonidos: [{ t: 0.5, tipo: 'candado' }] }));

/* ===================== 4 · Recurso compartido y sección crítica ===================== */
toma('s16', ({ dur }) => ({ mundo: 'sala', hora: 'interior', centro: [0, 0, -2], transicion: 'barrido',
  camara: { de: [[0, [0, 22, 18]], [dur, [1.5, 20, 14]]], a: [0, 0, -3], fov: 50, sacudida: 0.05 },
  rotulos: [{ texto: 'RECURSO COMPARTIDO', estilo: 'titulo', desde: 0.2, hasta: dur, pos: [0.5, 0.17], tam: 120, sub: 'el mapa de asientos' }] }));
toma('s17', ({ rel, dur }) => ({ mundo: 'datos', hora: 'noche', centro: [9, 0, -4], bloom: 0.55,
  actualizar: ({ tl, mundo }) => { const o = tl > rel(W(8, 'modifican')); mundo.fichas.A1.libre.visible = !o; mundo.fichas.A1.ocup.visible = o; },
  camara: { de: [[0, [9, 6, 21]], [dur, [8.5, 6.5, 18]]], a: [9, 6.8, -4], fov: 50 },
  actores: {
    mateo: { pos: [5.5, 0, 2], mira: [5.5, 0, -4], anim: [[0, 'senalar'], [rel(W(8, 'modifican')), 'teclear']], cara: 'confiado' },
    lucia: { pos: [9, 0, 3], mira: [9, 0, -4], anim: 'senalar', cara: 'feliz' },
    bruno: { pos: [12.5, 0, 2], mira: [12.5, 0, -4], anim: 'pensar', cara: 'preocupado' },
  },
  fx: [
    { tipo: 'popup', t: rel(W(8, 'leen')), en: [3, 9, -2], texto: 'LEEN', color: '#7cd7ff', escala: 1.4, sube: 0.5 },
    { tipo: 'popup', t: rel(W(8, 'modifican')), en: [15.5, 9, -2], texto: 'MODIFICAN', color: '#ffb066', escala: 1.4, sube: 0.5 },
  ] }));
toma('s18', ({ dur }) => ({ mundo: 'critica', hora: 'noche', centro: [0, 0, -6], transicion: 'flash', bloom: 0.7,
  actualizar: ({ tl, mundo }) => estadoCritica(mundo, tl, { abrir: 0 }),
  camara: { de: [[0, [0, 5, 18]], [dur, [0, 10, 8]]], a: [[0, [0, 6, -6]], [dur, [0, 11.5, -6]]], fov: 44, sacudida: 0.15 },
  rotulos: [{ texto: 'SECCIÓN CRÍTICA', estilo: 'titulo', desde: 0.2, hasta: dur, pos: [0.5, 0.2], tam: 130, color: '#33e0ff' }] }));
toma('s19', ({ rel, dur }) => ({ mundo: 'sala', hora: 'interior', centro: A1,
  camara: { plano: 'medio', objetivo: 'mateo', angulo: -35, dist: 9, mov: 'orbitar', cantidad: 0.2 },
  actores: { mateo: { pos: frenteA(A1, 0.5), mira: A1, anim: 'pensar', cara: [[0, 'preocupado'], [rel(W(9, 'libre')), 'feliz']] } },
  fx: [{ tipo: 'icono', t: 0.2, en: A1, icono: 'pregunta', altura: 5, escala: 1.6, dur: rel(W(9, 'libre')) - 0.2 }, { tipo: 'icono', t: rel(W(9, 'libre')), en: A1, icono: 'ok', altura: 5, escala: 1.8 }],
  rotulos: [{ texto: '1 · COMPROBAR', estilo: 'etiqueta', desde: 0.1, hasta: dur, pos: [0.04, 0.1], acento: '#7cd7ff', tam: 56 }] }));
toma('s20', ({ dur }) => ({ mundo: 'sala', hora: 'interior', centro: A1,
  camara: { plano: 'medio', objetivo: 'mateo', angulo: 25, dist: 8.5, mov: 'acercar', cantidad: 0.25 },
  actores: { mateo: { pos: frenteA(A1, 0.5), mira: 'camara', anim: 'celebrar', intensidad: 0.4, cara: 'emocionado' } },
  fx: [{ tipo: 'monedas', t: 0.1, en: 'mateo', n: 8, altura: 6 }, { tipo: 'popup', t: 0.25, en: 'mateo', texto: '-$5', color: '#ffe14a' }],
  rotulos: [{ texto: '2 · PAGAR', estilo: 'etiqueta', desde: 0.05, hasta: dur, pos: [0.04, 0.1], acento: '#ffe14a', tam: 56 }] }));
toma('s21', ({ dur }) => ({ mundo: 'sala', hora: 'interior', centro: A1,
  camara: { de: [[0, [-3.4, 4.6, -16]], [dur, [-3.4, 4.4, -13.5]]], a: [-3.4, 3.2, -6], fov: 40 },
  actores: { mateo: { pos: sentadoEn(A1), rot: 180, anim: 'sentado', cara: 'sonrisa' } },
  fx: [{ tipo: 'popup', t: 0.25, en: A1, altura: 6.8, texto: 'OCUPADA', color: '#ff8a6a', escala: 1.5 }],
  rotulos: [{ texto: '3 · REGISTRAR', estilo: 'etiqueta', desde: 0.05, hasta: dur, pos: [0.04, 0.1], acento: '#ff8a6a', tam: 56 }] }));
toma('s22', ({ dur }) => ({ mundo: 'critica', hora: 'noche', centro: [0, 0, -6], transicion: 'flash', bloom: 0.6,
  actualizar: ({ tl, mundo }) => estadoCritica(mundo, tl, { abrir: 0 }),
  camara: { de: [[0, [-6, 5.5, 12]], [dur, [6, 5.5, 12]]], a: [0, 6, -6], fov: 44 },
  fx: [{ tipo: 'chispas', t: 0.3, en: [0, 5.5, -5], n: 20 }],
  rotulos: [{ texto: '¡LOS 3 JUNTOS!', estilo: 'titulo', desde: 0.15, hasta: dur, pos: [0.5, 0.2], tam: 140, sub: 'comprobar + pagar + registrar' }] }));

/* ============================== 5 · Sin Lock ============================== */
toma('s23', ({ dur }) => ({ mundo: 'critica', hora: 'noche', centro: [0, 0, -6], transicion: 'flash', bloom: 0.6,
  actualizar: ({ tl, mundo }) => estadoCritica(mundo, tl, { candado: 'oculto', hoja: 1, luz: '#ff4a3d' }),
  camara: { de: [[0, [0, 4, 15]], [dur, [0, 5, 10]]], a: [0, 5.5, -6], fov: 46, sacudida: 0.3 },
  rotulos: [{ texto: 'SIN LOCK', estilo: 'sello', desde: 0.1, hasta: dur, pos: [0.5, 0.2], fondo: '#d8322a' }],
  sonidos: [{ t: 0.15, tipo: 'error' }] }));
toma('s24', ({ dur }) => ({ mundo: 'critica', hora: 'noche', centro: [0, 0, -4], bloom: 0.6,
  actualizar: ({ tl, mundo }) => estadoCritica(mundo, tl, { candado: 'oculto', hoja: 1, luz: '#ff4a3d' }),
  camara: { de: [[0, [0, 3.4, -17]], [dur, [0, 3.6, -14.5]]], a: [0, 3.8, 0], fov: 50, sacudida: 0.4 },
  actores: {
    mateo: { pos: [[0, [-2.6, 0, 6]], [dur, [-2.6, 0, -10]]], anim: 'correr', cara: 'emocionado' },
    lucia: { pos: [[0, [0, 0, 7.5]], [dur, [0, 0, -8.5]]], anim: 'correr', cara: 'confiado', fase: 0.4 },
    bruno: { pos: [[0, [2.6, 0, 6.5]], [dur, [2.6, 0, -9.5]]], anim: 'correr', cara: 'emocionado', fase: 0.8 },
  } }));
toma('s25', ({ rel, dur }) => ({ mundo: 'sala', hora: 'interior', centro: A1, transicion: 'flash',
  camara: { de: [[0, [-3.4, 8, 0.8]], [dur, [-3.4, 7.4, -0.8]]], a: [-3.4, 3.4, -8.4], fov: 52 },
  actores: {
    mateo: { pos: [-6.4, 0, -8.1], mira: A1, anim: 'senalar', cara: 'feliz' },
    lucia: { pos: [-3.4, 0, -9.4], mira: A1, anim: 'senalar', cara: 'feliz' },
    bruno: { pos: [-0.4, 0, -8.1], mira: A1, anim: 'senalar', cara: 'feliz' },
  },
  fx: [
    { tipo: 'popup', t: rel(W(10, 'libre')) - 0.05, en: 'mateo', texto: 'A1 LIBRE', color: '#9dffb0', escala: 0.8, dur: 1.8, sube: 0.3, altura: 6.4 },
    { tipo: 'popup', t: rel(W(10, 'libre')) - 0.05, en: 'lucia', texto: 'A1 LIBRE', color: '#9dffb0', escala: 0.8, dur: 1.8, sube: 0.3, altura: 7.5 },
    { tipo: 'popup', t: rel(W(10, 'libre')) - 0.05, en: 'bruno', texto: 'A1 LIBRE', color: '#9dffb0', escala: 0.8, dur: 1.8, sube: 0.3, altura: 6.4 },
  ] }));
toma('s26', ({ dur }) => ({ mundo: 'sala', hora: 'interior', centro: A1,
  camara: { de: [[0, [-3.4, 5, -18.5]], [dur, [-3.4, 4.8, -16.5]]], a: [-3.4, 3.8, -8], fov: 44 },
  actores: {
    mateo: { pos: frenteA(A1, -2.4, -2.3), mira: 'camara', anim: 'celebrar', intensidad: 0.3, cara: 'emocionado' },
    lucia: { pos: frenteA(A1, 0, -3.1), mira: 'camara', anim: 'celebrar', intensidad: 0.3, cara: 'emocionado', fase: 0.2 },
    bruno: { pos: frenteA(A1, 2.4, -2.3), mira: 'camara', anim: 'celebrar', intensidad: 0.3, cara: 'emocionado', fase: 0.4 },
  },
  fx: [{ tipo: 'monedas', t: 0.05, en: 'mateo', n: 5 }, { tipo: 'monedas', t: 0.15, en: 'lucia', n: 5 }, { tipo: 'monedas', t: 0.25, en: 'bruno', n: 5 }] }));
toma('s27', ({ dur }) => ({ mundo: 'sala', hora: 'interior', centro: A1,
  camara: { de: [[0, [-9, 4.5, -15]], [dur, [-8, 4.5, -13]]], a: [-3.4, 4, -8.3], fov: 46 },
  actores: {
    mateo: { pos: frenteA(A1, -2.4, -2.3), rot: 180, anim: 'celebrar', cara: 'sonrisa' },
    lucia: { pos: frenteA(A1, 0, -3.1), rot: 180, anim: 'celebrar', cara: 'sonrisa', fase: 0.3 },
    bruno: { pos: frenteA(A1, 2.4, -2.3), rot: 180, anim: 'celebrar', cara: 'sonrisa', fase: 0.6 },
  },
  fx: [
    { tipo: 'icono', t: 0.05, en: 'mateo', icono: 'ok', altura: 7.4, escala: 1.5 },
    { tipo: 'icono', t: 0.12, en: 'lucia', icono: 'ok', altura: 7.4, escala: 1.5 },
    { tipo: 'icono', t: 0.19, en: 'bruno', icono: 'ok', altura: 7.4, escala: 1.5 },
  ],
  rotulos: [{ texto: '3 CONFIRMADAS', estilo: 'etiqueta', desde: 0.1, hasta: dur, pos: [0.04, 0.1], acento: '#3fbf5f' }],
  sonidos: [{ t: 0.05, tipo: 'ok' }] }));
toma('s28', ({ rel, dur }) => ({ mundo: 'sala', hora: 'interior', centro: A1, transicion: 'flash',
  camara: { de: [[0, [-3.4, 4.2, -13]], [dur, [-3.4, 4, -11.5]]], a: [-3.4, 3, -6], fov: 44, sacudida: 0.9 },
  actores: {
    mateo: { pos: [-4.3, 0.62, -5.75], rot: 195, anim: 'sentado', cara: 'enojado' },
    lucia: { pos: [-3.4, 0.9, -5.55], rot: 180, anim: 'sentado', cara: 'sorpresa' },
    bruno: { pos: [-2.5, 0.62, -5.75], rot: 165, anim: 'sentado', cara: 'enojado' },
  },
  rotulos: [{ texto: 'A1 × 3', estilo: 'sello', desde: rel(W(11, 'tres', 3)) - 0.1, hasta: dur, pos: [0.5, 0.2], fondo: '#d8322a', tam: 150 }],
  fx: [{ tipo: 'icono', t: rel(W(11, 'vendida')), en: A1, icono: 'alerta', altura: 7.6, escala: 2 }],
  sonidos: [{ t: rel(W(11, 'tres', 3)), tipo: 'error' }] }));

toma('s29', ({ dur }) => ({ mundo: 'sala', hora: 'interior', centro: [0, 0, -10], transicion: 'flash', bloom: 0.25,
  pantallas: [{ secuencia: { cuadros: UI.sinLock, desde: 2.6, velocidad: 8.5 / dur } }],
  camara: { de: [[0, [0, 13.2, 5]], [dur, [0, 13.2, 2.5]]], a: [0, 13.2, -21.2], fov: 42, sacudida: 0.05, punch: false },
  rotulos: [{ texto: 'EJECUCIÓN REAL · DICCIONARIO SIN LOCK', estilo: 'etiqueta', desde: 0.1, hasta: dur, pos: [0.04, 0.1], acento: '#d8322a' }] }));
toma('s30', ({ rel, dur }) => ({ mundo: 'sala', hora: 'interior', centro: A1,
  camara: { de: [[0, [-3.4, 5.5, -18]], [dur, [-3.4, 5, -16]]], a: [-3.4, 3.5, -7], fov: 44 },
  actores: {
    lucia: { pos: sentadoEn(A1), rot: 180, anim: 'sentado', cara: 'confiado' },
    mateo: { pos: frenteA(A1, -2.6, -2.6), mira: A1, anim: 'triste', cara: 'triste' },
    bruno: { pos: frenteA(A1, 2.6, -2.6), mira: A1, anim: 'negar', cara: 'preocupado' },
  },
  fx: [{ tipo: 'popup', t: rel(W(12, 'ultimo')) - 0.2, en: A1, altura: 7, texto: 'A1 = LUCÍA', color: '#ff9ecb', escala: 1.5, dur: 2, sube: 0.4 }] }));
toma('s31', ({ dur }) => ({ mundo: 'critica', hora: 'noche', centro: [0, 0, 2], transicion: 'flash', bloom: 0.6,
  actualizar: ({ tl, mundo }) => estadoCritica(mundo, tl, { candado: 'oculto', hoja: 1, luz: '#ff4a3d' }),
  camara: { plano: 'medio', objetivo: 'lucia', angulo: 0, dist: 11, mov: 'acercar', sacudida: 1 },
  actores: {
    mateo: { pos: [-3, 0, 3], mira: [0, 0, 2.6], anim: 'negar', cara: 'enojado' },
    lucia: { pos: [0, 0, 1.5], rot: 0, anim: 'sorpresa', cara: 'asustado' },
    bruno: { pos: [3, 0, 3], mira: [0, 0, 2.6], anim: 'empujar', cara: 'enojado' },
  },
  fx: [{ tipo: 'icono', t: 0.1, en: 'lucia', icono: 'alerta', altura: 7.6, escala: 1.8 }],
  rotulos: [{ texto: 'CONDICIÓN DE CARRERA', estilo: 'titulo', desde: 0.1, hasta: dur, pos: [0.5, 0.18], tam: 130, color: '#ff5a4a' }],
  sonidos: [{ t: 0.1, tipo: 'error' }] }));

/* =============================== 6 · Con Lock =============================== */
toma('s32', ({ dur }) => ({ mundo: 'critica', hora: 'noche', centro: [0, 0, -6], transicion: 'flash', bloom: 0.6,
  actualizar: ({ tl, mundo }) => estadoCritica(mundo, tl, { candado: pop(0.1)(tl), abrir: 1 - rampa(0.5, 0.75)(tl), hoja: 0 }),
  camara: { de: [[0, [0, 5.5, 9]], [dur, [0, 5.5, 6]]], a: [0, 5.5, -5.1], fov: 42 },
  fx: [{ tipo: 'chispas', t: 0.7, en: [0, 5.5, -4.8], n: 18 }],
  rotulos: [{ texto: 'CON LOCK', estilo: 'sello', desde: 0.1, hasta: dur, pos: [0.5, 0.2], fondo: '#2f8f4e' }],
  sonidos: [{ t: 0.7, tipo: 'candado' }] }));
toma('s33', ({ dur }) => ({ mundo: 'critica', hora: 'noche', centro: [0, 0, -3], bloom: 0.55,
  actualizar: ({ tl, mundo }) => estadoCritica(mundo, tl, {
    abrir: tl < 0.5 ? rampa(0.1, 0.4)(tl) : 1 - rampa(dur - 1.2, dur - 0.9)(tl),
    hoja: tl < dur * 0.5 ? rampa(0.2, 0.6)(tl) : 1 - rampa(dur - 1.0, dur - 0.5)(tl) }),
  camara: { de: [[0, [9, 6, 14]], [dur, [7, 5.5, 11]]], a: [[0, [0, 4, -2]], [dur, [0, 4.5, -6]]], fov: 50 },
  actores: {
    mateo: { pos: [[0, [0, 0, 2]], [0.35, [0, 0, 2]], [dur * 0.65, [0, 0, -13]]], anim: 'caminar', cara: 'feliz' },
    lucia: { pos: [-3.2, 0, 4.5], rot: 160, anim: 'esperar', cara: 'preocupado' },
    bruno: { pos: [3.2, 0, 5.2], rot: 200, anim: 'esperar', cara: 'triste' },
  },
  fx: [{ tipo: 'icono', t: 0.4, en: 'lucia', icono: 'reloj', altura: 7.6, escala: 1.5 }, { tipo: 'icono', t: 0.55, en: 'bruno', icono: 'reloj', altura: 7.6, escala: 1.5 },
    { tipo: 'popup', t: 0.2, en: 'mateo', texto: 'HILO 1 ADENTRO', color: '#ffb066', escala: 1.2, dur: 1.6, sube: 0.3 }],
  rotulos: [{ texto: 'UN HILO A LA VEZ', estilo: 'etiqueta', desde: 0.2, hasta: dur, pos: [0.04, 0.1], acento: '#2f8f4e' }] }));
toma('s34', ({ dur }) => ({ mundo: 'sala', hora: 'interior', centro: A1, transicion: 'flash',
  camara: { de: [[0, [-3.4, 4.6, -14]], [dur, [-3.4, 4.3, -12]]], a: [-3.4, 3.2, -6], fov: 42 },
  actores: { mateo: { pos: sentadoEn(A1), rot: 180, anim: 'sentado', cara: 'sonrisa' } },
  fx: [{ tipo: 'icono', t: 0.15, en: A1, icono: 'ok', altura: 6.9, escala: 1.8 }, { tipo: 'chispas', t: 0.2, en: A1, altura: 4 }],
  rotulos: [{ texto: 'A1 · MATEO', estilo: 'etiqueta', desde: 0.1, hasta: dur, pos: [0.04, 0.1], acento: '#3fbf5f' }],
  sonidos: [{ t: 0.15, tipo: 'ok' }] }));
toma('s35', ({ dur }) => ({ mundo: 'critica', hora: 'noche', centro: [0, 0, 2], bloom: 0.55,
  actualizar: ({ tl, mundo }) => estadoCritica(mundo, tl, { abrir: 0 }),
  camara: { plano: 'bajo', objetivo: [0, 0, 4.5], angulo: 180, dist: 8, alto: -1.5, mov: 'lateral', cantidad: 0.6 },
  actores: {
    lucia: { pos: [-2.4, 0, 4.5], rot: 180, anim: 'esperar', cara: 'preocupado' },
    bruno: { pos: [2.4, 0, 4.8], rot: 180, anim: 'esperar', cara: 'triste' },
  },
  fx: [{ tipo: 'icono', t: 0.15, en: 'lucia', icono: 'reloj', altura: 7.6, escala: 1.5 }, { tipo: 'icono', t: 0.3, en: 'bruno', icono: 'reloj', altura: 7.6, escala: 1.5 }],
  rotulos: [{ texto: 'EN ESPERA', estilo: 'etiqueta', desde: 0.1, hasta: dur, pos: [0.04, 0.1], acento: '#8a6cff' }] }));
toma('s36', ({ rel, dur }) => ({ mundo: 'sala', hora: 'interior', centro: A1,
  camara: { de: [[0, [-2, 5.2, -18]], [dur, [-2.5, 5, -16.5]]], a: [-5.5, 3.2, -7.5], fov: 48 },
  actores: {
    mateo: { pos: sentadoEn(A1), rot: 180, anim: 'sentado', cara: 'feliz' },
    lucia: { pos: [[0, [-12, 0, -11]], [rel(W(14, 'ocupado')) - 0.2, [-5.8, 0, -9.2]]], anim: [[0, 'caminar'], [rel(W(14, 'ocupado')) - 0.2, 'sorpresa']], cara: [[0, 'feliz'], [rel(W(14, 'ocupado')), 'triste']] },
    bruno: { pos: [[0, [-13.5, 0, -8.5]], [rel(W(14, 'ocupado')) - 0.2, [-7, 0, -7.4]]], anim: [[0, 'caminar'], [rel(W(14, 'ocupado')) - 0.2, 'triste']], cara: [[0, 'feliz'], [rel(W(14, 'ocupado')), 'sorpresa']] },
  },
  fx: [{ tipo: 'icono', t: rel(W(14, 'ocupado')), en: 'lucia', icono: 'no', altura: 7.6, escala: 1.5 },
    { tipo: 'icono', t: rel(W(14, 'ocupado')) + 0.1, en: 'bruno', icono: 'no', altura: 7.6, escala: 1.5 },
    { tipo: 'popup', t: rel(W(14, 'ocupado')), en: A1, altura: 7.2, texto: 'OCUPADO', color: '#ff8a6a', escala: 1.5 }] }));
toma('s37', ({ dur }) => ({ mundo: 'sala', hora: 'interior', centro: [0, 0, -10], transicion: 'flash', bloom: 0.25,
  pantallas: [{ secuencia: { cuadros: UI.conLock, desde: 3.2, velocidad: 7.8 / dur } }],
  camara: { de: [[0, [0, 13.2, 5]], [dur, [0, 13.2, 2.5]]], a: [0, 13.2, -21.2], fov: 42, sacudida: 0.05, punch: false },
  rotulos: [{ texto: 'EJECUCIÓN REAL · DICCIONARIO CON LOCK', estilo: 'etiqueta', desde: 0.1, hasta: dur, pos: [0.04, 0.1], acento: '#2f8f4e' }] }));
toma('s38', ({ dur }) => ({ mundo: 'sala', hora: 'interior', centro: [0, 0, -2],
  camara: { de: [[0, [0, 6.5, 11]], [dur, [0, 6, 8]]], a: [0, 4, -3], fov: 50 },
  actores: {
    mateo: { pos: [-4, 0, -2], rot: 0, anim: 'celebrar', cara: 'sonrisa' },
    lucia: { pos: [0, 0, -1.4], rot: 0, anim: 'bailar', cara: 'sonrisa' },
    bruno: { pos: [4, 0, -2], rot: 0, anim: 'celebrar', cara: 'emocionado', fase: 0.3 },
  },
  fx: [{ tipo: 'confeti', t: 0, en: [0, 0, -2] }],
  rotulos: [{ texto: '0 DUPLICADOS', estilo: 'sello', desde: 0.05, hasta: dur, pos: [0.5, 0.2], fondo: '#2f8f4e', tam: 140 }],
  sonidos: [{ t: 0.05, tipo: 'fiesta' }] }));

/* ============================ 7 · Comparación ============================ */
toma('s39', ({ dur }) => ({ mundo: 'sala', hora: 'interior', centro: [0, 0, -10], transicion: 'flash', bloom: 0.25,
  pantallas: [{ secuencia: { cuadros: UI.comparar, desde: 0.6, velocidad: 4.2 / dur } }],
  camara: { de: [[0, [0, 13.2, 5]], [dur, [0, 13.2, 3.2]]], a: [0, 13.2, -21.2], fov: 42, sacudida: 0.05, punch: false },
  rotulos: [{ texto: 'COMPARAR LAS 4 VERSIONES', estilo: 'etiqueta', desde: 0.1, hasta: dur, pos: [0.04, 0.1], acento: '#7c6bff' }] }));
toma('s40', ({ dur }) => ({ mundo: 'sala', hora: 'interior', centro: [0, 0, -10], bloom: 0.25,
  pantallas: [{ secuencia: { cuadros: UI.comparar, desde: 4.8, velocidad: 5.5 / dur } }],
  camara: { de: [[0, [0, 12.2, 1.5]], [dur, [0, 11.2, -1]]], a: [[0, [0, 12.2, -21.2]], [dur, [0, 11.2, -21.2]]], fov: 42, sacudida: 0.05, punch: false },
  rotulos: [{ texto: 'SIN LOCK → DUPLICADOS', estilo: 'etiqueta', desde: 0.1, hasta: dur, pos: [0.04, 0.1], acento: '#d8322a', tam: 56 }] }));
toma('s41', ({ dur }) => ({ mundo: 'sala', hora: 'interior', centro: [0, 0, -10], bloom: 0.25,
  pantallas: [{ imagen: UI.comparar[UI.comparar.length - 1].src }],
  camara: { de: [[0, [0, 11, -1]], [dur, [0, 10.6, -2]]], a: [0, 10.6, -21.2], fov: 42, sacudida: 0.05, punch: false },
  rotulos: [{ texto: 'CON LOCK → NINGUNO', estilo: 'etiqueta', desde: 0.05, hasta: dur, pos: [0.04, 0.1], acento: '#3fbf5f', tam: 56 }],
  sonidos: [{ t: 0.1, tipo: 'ok' }] }));

/* =============================== 8 · Cierre =============================== */
toma('s42', ({ dur }) => ({ mundo: 'critica', hora: 'noche', centro: [0, 0, -6], transicion: 'flash', bloom: 0.8,
  actualizar: ({ tl, mundo }) => { estadoCritica(mundo, tl, { abrir: 0 }); mundo.candado.rotation.y = Math.sin(tl * 1.2) * 0.25; },
  camara: { de: [[0, [-2.5, 6.2, -1]], [dur, [2.5, 5.8, -1.6]]], a: [0, 5.5, -5.1], fov: 40 },
  fx: [{ tipo: 'chispas', t: 0.2, en: [0, 5.5, -6.5], n: 14 }],
  rotulos: [{ texto: 'EL BENEFICIO', estilo: 'titulo', desde: 0.1, hasta: dur, pos: [0.5, 0.18], tam: 130, color: '#ffd23f' }],
  sonidos: [{ t: 0.2, tipo: 'brillo' }] }));
toma('s43', ({ dur }) => ({ mundo: 'sala', hora: 'interior', centro: A2,
  camara: { de: [[0, [0, 6, -19]], [dur, [0, 5.6, -17]]], a: [0, 3.6, -6], fov: 50 },
  actores: {
    mateo: { pos: sentadoEn(A1), rot: 180, anim: 'sentado', cara: 'sonrisa' },
    lucia: { pos: sentadoEn(A2), rot: 180, anim: 'sentado', cara: 'feliz' },
    bruno: { pos: sentadoEn(A3), rot: 180, anim: 'sentado', cara: 'sonrisa' },
  },
  fx: [
    { tipo: 'popup', t: 0.2, en: A1, altura: 6.3, texto: 'A1 · Mateo', color: '#ffb066', escala: 0.95, dur: 3, sube: 0.2 },
    { tipo: 'popup', t: 0.35, en: A2, altura: 6.3, texto: 'A2 · Lucía', color: '#ff9ecb', escala: 0.95, dur: 3, sube: 0.2 },
    { tipo: 'popup', t: 0.5, en: A3, altura: 6.3, texto: 'A3 · Bruno', color: '#8dff4a', escala: 0.95, dur: 3, sube: 0.2 },
  ],
  rotulos: [{ texto: 'UN SOLO DUEÑO', estilo: 'sello', desde: 0.3, hasta: dur, pos: [0.5, 0.13], fondo: '#2f8f4e', tam: 110 }] }));
toma('s44', ({ dur }) => ({ mundo: 'pueblo', hora: 'tarde', centro: [6, 0, 0], transicion: 'barrido',
  camara: { de: [[0, [-12, 9, 22]], [dur, [-4, 8, 14]]], a: [[0, [4, 2.5, 4]], [dur, [12, 3, 0]]], fov: 48, sacudida: 0.3 },
  actores: {
    mateo: { pos: [[0, [-2, 0, 14]], [dur, [7, 0, 2]]], anim: 'correr', cara: 'emocionado' },
    lucia: { pos: [[0, [-4, 0, 11]], [dur, [6, 0, -1]]], anim: 'correr', cara: 'sonrisa', fase: 0.3 },
    bruno: { pos: [[0, [0, 0, 16]], [dur, [8.5, 0, 4]]], anim: 'correr', cara: 'feliz', fase: 0.6 },
    josias: { pos: [[0, [-6, 0, 15]], [dur, [4, 0, 4]]], anim: 'correr', cara: 'sonrisa', fase: 0.2 },
    jorge: { pos: [[0, [-3, 0, 19]], [dur, [5, 0, 6.5]]], anim: 'correr', cara: 'emocionado', fase: 0.5 },
  } }));
toma('s45', ({ rel, dur }) => ({ mundo: 'puebloNoche', hora: 'noche', centro: [16, 0, 0], transicion: 'flash', bloom: 0.6,
  camara: { de: [[0, [1, 5, -2]], [dur, [-3, 8, -1]]], a: [[0, [16, 5, 0]], [dur, [18, 8, 0]]], fov: 50, sacudida: 0.15 },
  actores: {
    mateo: { pos: [14.5, 0, -1.8], rot: -95, anim: 'celebrar', cara: 'sonrisa' },
    lucia: { pos: [14.2, 0, 1.6], rot: -85, anim: 'bailar', cara: 'sonrisa' },
    bruno: { pos: [15.5, 0, 4.6], rot: -80, anim: 'celebrar', cara: 'emocionado', fase: 0.3 },
    josias: { pos: [15.5, 0, -4.8], rot: -100, anim: 'saludar', cara: 'sonrisa' },
    jorge: { pos: [16.5, 0, 7.4], rot: -75, anim: 'saludar', cara: 'feliz' },
  },
  fx: [{ tipo: 'confeti', t: 0.1, en: [15, 0, 0], ancho: 26, fondo: 20, dur: 5 }, { tipo: 'chispas', t: rel(W(18, 'cinespot')), en: [22.5, 11.2, 0], n: 26 }],
  rotulos: [{ texto: 'CINESPOT', estilo: 'titulo', desde: rel(W(18, 'cinespot')), hasta: dur, pos: [0.5, 0.42], tam: 200, sub: 'Josias Pérez · Jorge Colamarco' }],
  sonidos: [{ t: rel(W(18, 'cinespot')), tipo: 'fiesta' }] }));

// en la sala, la pantalla muestra la app cuando la toma no pide otra imagen
for (const tm of tomas) if (tm.mundo === 'sala' && !tm.pantallas) tm.pantallas = [{ imagen: DEMO }];

export default {
  fps: 30,
  duracion: FIN,
  fundidoFinal: 1.2,
  actores: {
    mateo: { piel: '#f1c39a', camisa: '#f08a24', pantalon: '#2d3e74', pelo: { estilo: 'rizos', color: '#3b2416' }, sudadera: true, gafete: 'HILO 1', colorGafete: '#d8322a' },
    lucia: { piel: '#f5cfa6', camisa: '#e84a8a', pantalon: '#2b2f5a', pelo: { estilo: 'coleta', color: '#2a1b14', mono: '#ffd23f' }, estampado: 'estrella', colorEstampado: '#ffd23f', gafete: 'HILO 2', colorGafete: '#3b6fd1' },
    bruno: { piel: '#d9a074', camisa: '#3fae7a', pantalon: '#3a3330', pelo: { estilo: 'corto', color: '#1e140e' }, accesorio: 'lentes', sudadera: true, gafete: 'HILO 3', colorGafete: '#3fa34d' },
    josias: { piel: '#e9b98d', camisa: '#3b6fd1', pantalon: '#22252e', pelo: { estilo: 'puntas', color: '#1a120c' }, gafete: 'JOSIAS', colorGafete: '#1d1612' },
    jorge: { piel: '#f0c49b', camisa: '#d8322a', pantalon: '#2d2f38', pelo: { estilo: 'gorra', color: '#1d1612', letra: 'C' }, sudadera: true, gafete: 'JORGE', colorGafete: '#1d1612' },
  },
  mundos: {
    pueblo: M => puebloConKiosco(M),
    puebloNoche: M => puebloConKiosco(M, true),
    sala: M => salaConFoco(M),
    critica: M => M.zonaCritica(),
    datos: M => mundoDatos(M),
  },
  subtitulos: { palabras, estilo: { modo: 'frase', tam: 100, y: 0.86, color: '#ffffff', activo: '#ffe14a', destacado: '#8dff4a' } },
  audio: { voz: '../voces/completo.wav', vozDesde: OFF, musica: '../voces/musica.wav', volMusica: 0.22 },
  tomas,
};
