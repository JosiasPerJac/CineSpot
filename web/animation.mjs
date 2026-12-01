export const DURATION = 16;
export const PEOPLE = Object.freeze([
  { id: 'mateo', name: 'Mateo', color: '#f9e9c9' },
  { id: 'lucia', name: 'Lucía', color: '#d78768' },
  { id: 'bruno', name: 'Bruno', color: '#a6ba92' },
]);
export const CONNECTIONS = Object.freeze(PEOPLE.map(p => Object.freeze({ person: p.id, target: 'A1', color: p.color })));

export function animationState(seconds) {
  const t = Number.isFinite(seconds) ? Math.max(0, seconds) % DURATION : 0;
  let phase, seat = 'free', lock = t >= 8.2, results;
  let title, narration;
  if (t < 1) {
    phase = 'arrival'; results = ['arriving', 'arriving', 'arriving'];
    title = 'Tres solicitudes para A1'; narration = 'Mateo, Lucía y Bruno quieren reservar el mismo asiento.';
  } else if (t < 4) {
    phase = 'read'; results = ['reading', 'reading', 'reading'];
    title = 'Consulta simultánea'; narration = 'Los tres leen «libre» antes de que alguien reserve.';
  } else if (t < 7.3) {
    phase = 'duplicate'; seat = 'duplicate'; results = ['confirmed', 'confirmed', 'confirmed'];
    title = '3 confirmaciones para A1'; narration = 'El último registro sobrescribe las reservas anteriores.';
  } else if (t < 8.2) {
    phase = 'reset'; results = ['arriving', 'arriving', 'arriving'];
    title = 'Volvemos al inicio'; narration = 'Reiniciamos la sala para repetir las mismas solicitudes con bloqueo.';
  } else if (t < 9.5) {
    phase = 'lock-wait'; results = ['reading', 'waiting', 'waiting'];
    title = 'Una solicitud a la vez'; narration = 'Mateo comprueba A1; Lucía y Bruno esperan fuera de la sección crítica.';
  } else if (t < 10.7) {
    phase = 'lock-first'; seat = 'reserved'; results = ['confirmed', 'occupied', 'waiting'];
    title = 'A1 ya tiene una reserva'; narration = 'Lucía comprueba A1 después de la reserva de Mateo y lo encuentra ocupado.';
  } else {
    phase = 'locked'; seat = 'reserved'; results = ['confirmed', 'occupied', 'occupied'];
    title = '1 confirmada · 2 rechazadas'; narration = 'Con el bloqueo, cada solicitud ve el estado que dejó la anterior.';
  }
  const labels = {
    arriving: ['Solicita A1', 'A1'], reading: ['Ve A1 libre', 'A1 libre'],
    waiting: ['Espera el bloqueo', 'En espera'], confirmed: ['Reserva confirmada', 'A1'],
    occupied: ['Asiento ocupado', 'A1'],
  };
  return { t, phase, seat, lock, title, narration,
    people: PEOPLE.map((p, i) => ({ ...p, result: results[i], status: labels[results[i]][0], card: labels[results[i]][1] })) };
}
