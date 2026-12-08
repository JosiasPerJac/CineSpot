// Cámara cinematográfica: tipos de plano, movimientos y cámara en mano.
import * as THREE from 'three';
import { kf, ease, ruido, rad, lerp, clamp } from './util.js';

// altura del punto de interés y distancia por tipo de plano (personaje de ~5.6 de alto)
const PLANOS = {
  primerPlano: { y: 4.75, dist: 4.2, alto: 0.15 },
  medio: { y: 3.9, dist: 8, alto: 0.6 },
  americano: { y: 3.4, dist: 11, alto: 1.2 },
  general: { y: 2.8, dist: 18, alto: 3.5 },
  lejano: { y: 2.5, dist: 34, alto: 9 },
  aereo: { y: 0, dist: 55, alto: 45 },
  bajo: { y: 4.2, dist: 7, alto: -2.6 },
  hombro: { y: 4.4, dist: 6, alto: 0.6 },
  detalle: { y: 3.0, dist: 3, alto: 0.4 },
};

/**
 * spec:
 *  { de, a, fov }                      cámara libre (valores o fotogramas clave)
 *  { plano, objetivo, angulo, dist, alto, mov, cantidad, fov, sacudida, punch, desfase }
 *     plano: primerPlano | medio | americano | general | lejano | aereo | bajo | hombro | detalle
 *     objetivo: id de actor o [x,y,z]; angulo en grados alrededor del objetivo (0 = de frente al actor)
 *     mov: acercar | alejar | orbitar | subir | bajar | lateral | seguir | ninguno
 *     hombro: además `sobre` = actor desde cuyo hombro se mira
 */
export function evaluarCamara(spec, tl, dur, ctx, camara) {
  const p = clamp(tl / Math.max(dur, 0.001));
  const pe = ease.suave(p);
  let pos, mira, fov = kf(tl, spec.fov ?? 42);
  if (spec.de) {
    pos = new THREE.Vector3(...kf(tl, spec.de));
    mira = new THREE.Vector3(...kf(tl, spec.a ?? [0, 0, 0]));
  } else {
    const P = PLANOS[spec.plano || 'medio'];
    const obj = ctx.punto(spec.objetivo, tl);
    const yaw = ctx.orientacion(spec.objetivo, tl);
    let ang = rad(kf(tl, spec.angulo ?? 0)) + yaw;
    let dist = kf(tl, spec.dist ?? P.dist), alto = kf(tl, spec.alto ?? P.alto);
    const cant = spec.cantidad ?? 0.35;
    switch (spec.mov) {
      case 'acercar': dist *= lerp(1 + cant, 1 - cant * 0.4, pe); break;
      case 'alejar': dist *= lerp(1 - cant * 0.4, 1 + cant, pe); break;
      case 'orbitar': ang += rad(lerp(-30, 30, pe) * (cant / 0.35)); break;
      case 'subir': alto += lerp(-2, 6, pe) * (cant / 0.35); break;
      case 'bajar': alto += lerp(6, -1, pe) * (cant / 0.35); break;
      case 'lateral': ang += rad(lerp(-12, 12, pe) * (cant / 0.35)); break;
    }
    mira = obj.clone(); mira.y += kf(tl, spec.miraY ?? P.y);
    if (spec.plano === 'hombro' && spec.sobre) {
      const s = ctx.punto(spec.sobre, tl);
      const dir = new THREE.Vector3().subVectors(s, obj).setY(0).normalize();
      const lado = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(1.5);
      pos = s.clone().add(dir.multiplyScalar(2.6)).add(lado); pos.y += 5.2 + alto * 0.2;
    } else {
      pos = new THREE.Vector3(obj.x + Math.sin(ang) * dist, mira.y + alto, obj.z + Math.cos(ang) * dist);
    }
    if (spec.desfase) { const d = spec.desfase; mira.x += d[0] || 0; mira.y += d[1] || 0; mira.z += d[2] || 0; }
  }
  // "punch": pequeño zoom de entrada al iniciar el plano (estilo edición de TikTok)
  if (spec.punch !== false) fov *= 1 + 0.12 * (1 - ease.sale(clamp(tl / 0.35)));
  // cámara en mano
  const sac = spec.sacudida ?? 0.25;
  if (sac > 0) {
    const s = ctx.semilla || 0;
    pos.x += ruido(tl * 1.3, s) * 0.12 * sac * 4; pos.y += ruido(tl * 1.1, s + 5) * 0.08 * sac * 4;
    mira.x += ruido(tl * 0.9, s + 9) * 0.08 * sac * 4; mira.y += ruido(tl * 1.2, s + 13) * 0.06 * sac * 4;
  }
  camara.position.copy(pos);
  camara.fov = fov; camara.updateProjectionMatrix();
  camara.lookAt(mira);
  if (spec.inclinar) camara.rotateZ(rad(kf(tl, spec.inclinar)));
}
