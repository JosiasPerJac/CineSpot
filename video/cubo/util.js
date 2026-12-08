// Utilidades matemáticas deterministas: todo depende solo del tiempo t.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const seg = (t, a, b) => clamp((t - a) / (b - a));

export const ease = {
  lineal: x => x,
  entra: x => x * x * x,
  sale: x => 1 - Math.pow(1 - x, 3),
  suave: x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  rebote: x => { // sobrepasa y vuelve (estilo "pop")
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  },
  elastico: x => (x === 0 || x === 1 ? x : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * (2 * Math.PI / 3)) + 1),
};

// Generador pseudoaleatorio reproducible.
export function azar(semilla = 1) {
  let a = semilla >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Ruido suave 1D (para cámara en mano, respiración, etc.).
export function ruido(x, semilla = 0) {
  const h = n => { const s = Math.sin(n * 127.1 + semilla * 311.7) * 43758.5453; return s - Math.floor(s); };
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(h(i), h(i + 1), u) * 2 - 1;
}

/**
 * Interpola fotogramas clave: kf(t, [[0, v0], [1.5, v1], ...], 'suave').
 * Los valores pueden ser números o arreglos. Cada clave puede llevar su propia curva: [t, v, 'rebote'].
 */
export function kf(t, claves, curva = 'suave') {
  if (!Array.isArray(claves) || !Array.isArray(claves[0])) return claves;
  if (t <= claves[0][0]) return claves[0][1];
  for (let i = 1; i < claves.length; i++) {
    if (t <= claves[i][0]) {
      const [t0, v0] = claves[i - 1], [t1, v1, c] = claves[i];
      const p = (ease[c || curva] || ease.suave)((t - t0) / (t1 - t0 || 1));
      return Array.isArray(v0) ? v0.map((v, k) => lerp(v, v1[k], p)) : lerp(v0, v1, p);
    }
  }
  return claves[claves.length - 1][1];
}

export const rad = g => (g * Math.PI) / 180;
