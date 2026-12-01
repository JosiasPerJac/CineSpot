import { animationState, PEOPLE, CONNECTIONS, DURATION } from './animation.mjs';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const iconHTML = name => `<span class="icon" data-icon="${name}" aria-hidden="true"></span>`;
function mountIcons(root = document) {
  $$('[data-icon]', root).forEach(el => el.style.setProperty('--icon', `url('/assets/icons/${el.dataset.icon}.svg')`));
}
function setIcon(element, name) {
  element.dataset.icon = name;
  element.style.setProperty('--icon', `url('/assets/icons/${name}.svg')`);
}

$('#participants').innerHTML = PEOPLE.map(person => `<div class="participant" id="participant-${person.id}"><div class="portrait"><img src="/assets/${person.id}.png" alt="" draggable="false"></div><div><strong>${person.name}</strong><p>Solicita A1</p></div></div>`).join('');
const canvas = $('#connections');
const ctx = canvas.getContext('2d');
const scene = $('#scene');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let seconds = 1.8;
let playing = !reducedMotion.matches;
let speed = 1;
let currentView = 'demostracion';
let lastTimestamp = 0;
let lastPhase = '';
let currentState = animationState(seconds);
let busy = false;
let comparisonResults = [];
let resumeAfterDialog = false;
let toastTimeout;
const form = $('#simulation-form');
const lab = $('.lab-layout');
const settingsDialog = $('#settings-dialog');
const defaultSeats = [...'ABCD'].flatMap(row => [1, 2, 3].map(number => `${row}${number}`));

function toast(message) {
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => $('#toast').hidden = true, 4500);
}
function syncPlayButton() {
  $('#toggle-play').setAttribute('aria-label', playing ? 'Pausar demostración' : 'Reproducir demostración');
  $('#toggle-play').setAttribute('aria-pressed', String(playing));
  setIcon($('#toggle-play .icon'), playing ? 'pause' : 'play');
}
function setTime(value) {
  seconds = Math.max(0, Math.min(DURATION - .01, Number(value) || 0));
  lastPhase = '';
  renderAnimation();
}
function renderAnimation() {
  const state = animationState(seconds);
  currentState = state;
  if (state.phase !== lastPhase) {
    lastPhase = state.phase;
    scene.dataset.seat = state.seat;
    scene.dataset.phase = state.phase;
    $('#mode-caption').classList.toggle('is-locked', state.lock);
    $('.mode-sign').textContent = state.phase === 'reset' ? 'REINICIO' : state.lock ? 'CON BLOQUEO' : 'SIN BLOQUEO';
    $('#scene-subtitle').textContent = state.title;
    $('#narration').textContent = state.narration;
    state.people.forEach(person => {
      const participant = $(`#participant-${person.id}`);
      participant.dataset.result = person.result;
      $('p', participant).textContent = person.status;
      const card = $(`#card-${person.id}`);
      let symbol = '';
      if (person.result === 'confirmed') symbol = iconHTML('check');
      if (person.result === 'occupied') symbol = iconHTML('x');
      if (person.result === 'waiting') symbol = iconHTML('lock-key');
      $('span', card).innerHTML = `${escapeHTML(person.card)}${symbol}`;
      card.dataset.result = person.result;
      mountIcons(card);
    });
    const label = state.seat === 'duplicate' ? 'Duplicada' : state.seat === 'reserved' ? 'Mateo' : 'Libre';
    $('.seat-status-label').textContent = label;
    $('#seat-status').setAttribute('aria-label', `Asiento A1: ${label}`);
    setIcon($('.seat-status-icon'), state.seat === 'duplicate' ? 'warning' : 'check');
    $('#phase-unlocked').classList.toggle('phase-current', !state.lock);
    $('#phase-locked').classList.toggle('phase-locked-current', state.lock);
    $('#seek').classList.toggle('locked-progress', state.lock);
  }
  $('#seek').value = seconds;
  $('#seek').style.setProperty('--progress', `${seconds / DURATION * 100}%`);
  $('#seek').setAttribute('aria-valuetext', `${seconds.toFixed(1)} segundos. ${state.title}`);
  $('#timer').textContent = `00:${String(Math.floor(seconds)).padStart(2, '0')} / 00:16`;
  const entrance = state.phase === 'arrival' ? -scene.clientWidth * .12 * Math.pow(1 - state.t, 2) : 0;
  $$('.character').forEach((character, index) => {
    character.style.setProperty('--arrival-x', `${entrance * (1 + index * .14)}px`);
    character.style.setProperty('--walk-y', `${state.phase === 'arrival' ? Math.sin(state.t * 20 + index) * 2 : 0}px`);
    character.style.opacity = state.phase === 'reset' ? '.3' : '1';
  });
  $$('.request-card').forEach(card => card.style.opacity = ['arrival', 'reset'].includes(state.phase) ? '.15' : '1');
  drawConnections(state);
}

function drawConnections(state) {
  if (!ctx) return;
  const rect = scene.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.round(rect.width * dpr), height = Math.round(rect.height * dpr);
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, rect.width, rect.height);
  const endings = [{ x: .549, y: .404 }, { x: .515, y: .436 }, { x: .504, y: .473 }];
  CONNECTIONS.forEach((connection, index) => {
    const cardRect = $(`#card-${connection.person}`).getBoundingClientRect();
    const start = { x: cardRect.right - rect.left, y: cardRect.top - rect.top + cardRect.height / 2 };
    const end = { x: endings[index].x * rect.width, y: endings[index].y * rect.height };
    const lift = [0, -.055, -.025][index] * rect.height;
    const cp1 = { x: start.x + (end.x - start.x) * .55, y: start.y + lift };
    const cp2 = { x: end.x - rect.width * [.04, .09, .025][index], y: end.y - rect.height * [.13, .10, .035][index] };
    const person = state.people[index];
    ctx.globalAlpha = ['arrival', 'reset'].includes(state.phase) ? .12 : person.result === 'waiting' ? .42 : 1;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(start.x, start.y); ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, end.x, end.y);
    ctx.strokeStyle = '#fff0d4'; ctx.lineWidth = rect.width < 550 ? 2.8 : 4.2; ctx.stroke();
    ctx.strokeStyle = connection.color; ctx.lineWidth = rect.width < 550 ? 1.5 : 2.5; ctx.stroke();
    const angle = Math.atan2(end.y - cp2.y, end.x - cp2.x), size = rect.width < 550 ? 5 : 8;
    ctx.beginPath(); ctx.moveTo(end.x, end.y); ctx.lineTo(end.x - size * Math.cos(angle - .5), end.y - size * Math.sin(angle - .5)); ctx.lineTo(end.x - size * Math.cos(angle + .5), end.y - size * Math.sin(angle + .5)); ctx.closePath(); ctx.fillStyle = connection.color; ctx.fill();
    if (playing && ['read', 'lock-wait', 'lock-first'].includes(state.phase) && person.result === 'reading') {
      const t = (seconds * .6 + index * .09) % 1, u = 1 - t;
      const x = u ** 3 * start.x + 3 * u ** 2 * t * cp1.x + 3 * u * t ** 2 * cp2.x + t ** 3 * end.x;
      const y = u ** 3 * start.y + 3 * u ** 2 * t * cp1.y + 3 * u * t ** 2 * cp2.y + t ** 3 * end.y;
      ctx.beginPath(); ctx.arc(x, y, rect.width < 550 ? 2 : 3, 0, Math.PI * 2); ctx.fillStyle = '#fff8e9'; ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
}
function tick(timestamp) {
  const elapsed = lastTimestamp ? Math.min((timestamp - lastTimestamp) / 1000, .1) : 0;
  lastTimestamp = timestamp;
  if (currentView === 'demostracion') {
    if (playing && !document.hidden) seconds = (seconds + elapsed * speed) % DURATION;
    renderAnimation();
  }
  requestAnimationFrame(tick);
}
$('#toggle-play').addEventListener('click', () => { playing = !playing; syncPlayButton(); });
$('#restart').addEventListener('click', () => setTime(0));
$('#seek').addEventListener('input', event => setTime(event.target.value));
$('#speed').addEventListener('change', event => speed = Number(event.target.value));
$('#phase-unlocked').addEventListener('click', () => setTime(2));
$('#phase-locked').addEventListener('click', () => setTime(8.3));
$('#seat-status').addEventListener('click', () => toast(currentState.seat === 'duplicate' ? 'A1 recibió tres confirmaciones: el último usuario sobrescribe a los anteriores.' : currentState.seat === 'reserved' ? 'A1 quedó reservado para Mateo. Las demás solicitudes encuentran el asiento ocupado.' : 'A1 está disponible. Los tres participantes intentan reservar este mismo asiento.'));
document.addEventListener('keydown', event => {
  if (event.code === 'Space' && currentView === 'demostracion' && !document.querySelector('dialog[open]') && !event.target.closest('input,select,textarea,button,a')) {
    event.preventDefault(); playing = !playing; syncPlayButton();
  }
});
reducedMotion.addEventListener('change', event => { if (event.matches) { playing = false; syncPlayButton(); } });
new ResizeObserver(() => drawConnections(currentState)).observe(scene);
$('#fullscreen').addEventListener('click', async () => {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
  catch { toast('Puedes ampliar la ventana del navegador para presentar la escena.'); }
});

function navigate() {
  currentView = ['simulador', 'comparar'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'demostracion';
  $$('.view').forEach(view => view.hidden = view.id !== currentView);
  $$('nav [data-view]').forEach(link => { if (link.dataset.view === currentView) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current'); });
  document.title = `CineSpot · ${{ demostracion: 'Demostración', simulador: 'Simulador', comparar: 'Comparación' }[currentView]}`;
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (currentView === 'demostracion') { lastPhase = ''; renderAnimation(); }
  updateConfigSummary();
}
window.addEventListener('hashchange', navigate);
$('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  $('#main').focus();
});

function openDialog(dialog) {
  resumeAfterDialog = playing;
  playing = false; syncPlayButton();
  dialog.showModal();
}
$$('dialog').forEach(dialog => {
  dialog.addEventListener('close', () => {
    if (form.parentElement.id === 'settings-summary') lab.insertBefore(form, $('.lab-output'));
    if (resumeAfterDialog) playing = true;
    syncPlayButton();
  });
  dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });
});
$$('[data-close-dialog]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
$$('[data-open-settings]').forEach(button => button.addEventListener('click', () => {
  $('#settings-summary').replaceChildren(form);
  openDialog(settingsDialog);
}));
$('#go-to-settings').addEventListener('click', () => { settingsDialog.close(); location.hash = 'simulador'; $('#thread-count').focus(); });

function readConfig() {
  const tipo = $('#resource-type').value;
  return { hilos: Number($('#thread-count').value), tipo,
    usar_lock: $('#use-lock').checked, asiento: tipo === 'basico' ? 'A1' : $('#requested-seat').value,
    demora_ms: Number($('#delay').value), asientos: defaultSeats };
}
function updateConfigSummary() {
  const config = readConfig();
  $('#thread-output').textContent = config.hilos;
  $('#delay-output').textContent = `${config.demora_ms} ms`;
  $('#compare-config').textContent = `${config.hilos} personas · ${config.asiento === 'aleatorio' ? 'Asientos aleatorios' : `Asiento ${config.tipo === 'basico' ? 'A1' : config.asiento}`} · ${config.demora_ms} ms`;
  $('#requested-seat').disabled = config.tipo === 'basico';
  if (config.tipo === 'basico') $('#requested-seat').value = 'A1';
  $('#seat-help').textContent = config.tipo === 'basico' ? 'El entero representa un único asiento: A1.' : config.asiento === 'aleatorio' ? 'Cada hilo solicitará un asiento de la sala al azar.' : 'Todos intentarán reservar el mismo asiento.';
}
$('#requested-seat').innerHTML = defaultSeats.map(seat => `<option>${seat}</option>`).join('') + '<option value="aleatorio">Aleatorio</option><option value="Z9">Z9 · Probar solicitud inválida</option>';
['input', 'change'].forEach(type => form.addEventListener(type, updateConfigSummary));

async function api(path, config) {
  const response = await fetch(`/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config), signal: AbortSignal.timeout(120000) });
  let data;
  try { data = await response.json(); } catch { throw new Error('No se pudo leer la respuesta del servidor de Python.'); }
  if (!response.ok) throw new Error(data.error || 'No se pudo ejecutar la simulación.');
  return data;
}
function setBusy(value, activeButton) {
  busy = value;
  $$('.run-button,#compare-run').forEach(button => button.disabled = value);
  if (activeButton) {
    if (value) { activeButton.dataset.original = activeButton.innerHTML; activeButton.innerHTML = `${iconHTML('circle-notch')}Ejecutando hilos…`; activeButton.classList.add('is-loading'); }
    else { activeButton.innerHTML = activeButton.dataset.original; activeButton.classList.remove('is-loading'); }
    mountIcons(activeButton);
  }
}
function statusHTML(result) {
  const mapping = { reserva_confirmada: ['confirmed', 'check', 'Confirmada'], asiento_ocupado: ['occupied', 'x', 'Ocupado'], solicitud_invalida: ['invalid', 'warning', 'Inválida'] };
  const [type, icon, label] = mapping[result] || ['invalid', 'info', 'Sin resultado'];
  return `<span class="status ${type}">${iconHTML(icon)}${label}</span>`;
}
function resultsTable(data, details = false) {
  const rows = [...data.resultados].sort((a, b) => a.orden - b.orden);
  return `<table><thead><tr><th>Orden / hilo</th><th>Persona</th><th>Asiento</th><th>Resultado</th>${details ? '<th>Antes</th><th>Después</th>' : ''}</tr></thead><tbody>${rows.map(row => `<tr><td>${row.orden}. ${escapeHTML(row.hilo)}<span class="thread-id">ID ${escapeHTML(row.id_hilo)}</span></td><td>${escapeHTML(row.usuario)}</td><td>${escapeHTML(row.asiento)}</td><td>${statusHTML(row.resultado)}</td>${details ? `<td class="state-cell">${escapeHTML(row.antes)}</td><td class="state-cell">${escapeHTML(row.despues)}</td>` : ''}</tr>`).join('')}</tbody></table>`;
}
function renderMap(data) {
  const seats = data ? data.asientos : defaultSeats.map(id => ({ id, estado: 0 }));
  const raceSeats = Object.keys(data?.carreras || {});
  $('#map-seats').style.gridTemplateColumns = seats.length === 1 ? 'minmax(0, 1fr)' : 'repeat(3,minmax(0,1fr))';
  $('#map-seats').innerHTML = seats.map(seat => {
    const duplicate = raceSeats.includes(seat.id);
    return `<div class="map-seat ${duplicate ? 'is-duplicate' : seat.estado ? 'is-reserved' : ''}"><span>${escapeHTML(seat.id)} ${duplicate ? iconHTML('warning') : seat.estado ? iconHTML('check') : ''}</span><small>${duplicate ? 'Reserva duplicada' : seat.estado ? escapeHTML(seat.usuario || 'Reservado') : 'Disponible'}</small></div>`;
  }).join('');
  mountIcons($('#map-seats'));
}
function renderResult(data) {
  $('#run-caption').textContent = data.version;
  $('#run-time').textContent = `Tiempo observado: ${data.duracion_ms.toLocaleString('es')} ms`;
  renderMap(data);
  const races = Object.entries(data.carreras);
  const summary = $('#run-summary');
  summary.className = `run-summary ${races.length ? 'warning' : 'success'}`;
  let message = `<strong>${data.confirmadas} confirmada${data.confirmadas === 1 ? '' : 's'} · ${data.rechazadas} rechazada${data.rechazadas === 1 ? '' : 's'}.</strong> `;
  if (races.length) message += races.map(([seat, names]) => `${escapeHTML(seat)} se confirmó a ${names.length} personas (${names.map(escapeHTML).join(', ')}).`).join(' ');
  else message += data.confirmadas ? 'Cada asiento se confirmó como máximo a una persona.' : 'Ninguna solicitud pudo reservar un asiento.';
  if (data.tipo === 'basico') message += ' El entero guarda la ocupación, no el usuario.';
  summary.innerHTML = `${iconHTML(races.length ? 'warning' : 'check')}<p>${message}</p>`;
  $('#results-empty').hidden = true;
  $('#results-table').innerHTML = resultsTable(data, true);
  mountIcons(summary); mountIcons($('#results-table'));
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  const config = readConfig();
  if (settingsDialog.open) settingsDialog.close();
  location.hash = 'simulador';
  const button = $('.run-button');
  setBusy(true, button);
  $('#simulation-error').hidden = true;
  $('#run-caption').textContent = 'Los hilos están procesando las solicitudes…';
  $('#run-summary').setAttribute('aria-busy', 'true');
  try { renderResult(await api('simular', config)); }
  catch (error) { $('#simulation-error').textContent = `No se pudo ejecutar. ${error.message}`; $('#simulation-error').hidden = false; $('#run-caption').textContent = 'Revisa la configuración e inténtalo de nuevo.'; }
  finally { setBusy(false, button); $('#run-summary').removeAttribute('aria-busy'); }
});

$('#compare-run').addEventListener('click', async () => {
  if (busy) return;
  const config = readConfig();
  const button = $('#compare-run');
  setBusy(true, button); $('#comparison-error').hidden = true;
  $('#comparison-output').setAttribute('aria-busy', 'true');
  try {
    const data = await api('comparar', config);
    comparisonResults = data.versiones;
    $('#comparison-output').innerHTML = `<div class="table-scroll"><table class="comparison-table"><thead><tr><th>Recurso</th><th>Sincronización</th><th>Confirmadas</th><th>Rechazadas</th><th>Condición de carrera</th><th>Tiempo</th><th></th></tr></thead><tbody>${data.versiones.map((version, index) => {
      const race = Object.keys(version.carreras).length > 0;
      return `<tr><td>${version.tipo === 'basico' ? 'Entero' : 'Diccionario'}<small>${version.tipo === 'basico' ? 'Un solo asiento' : 'Sala completa'}</small></td><td>${version.usar_lock ? 'Con Lock' : 'Sin Lock'}</td><td>${version.confirmadas}</td><td>${version.rechazadas}</td><td><span class="race-indicator ${race ? '' : 'safe'}">${iconHTML(race ? 'warning' : 'check')}${race ? 'Detectada' : 'Sin duplicados'}</span></td><td>${version.duracion_ms.toLocaleString('es')} ms</td><td><button class="version-details" data-version="${index}">Ver hilos</button></td></tr>`;
    }).join('')}</tbody></table></div><p class="comparison-summary">${data.versiones.filter(v => v.usar_lock).every(v => Object.keys(v.carreras).length === 0) ? '<strong>Con Lock, ningún asiento recibió confirmaciones duplicadas.</strong> ' : ''}Los resultados muestran lo ocurrido en esta ejecución. El orden de los hilos y sus tiempos pueden cambiar al repetirla.</p>`;
    mountIcons($('#comparison-output'));
  } catch (error) { $('#comparison-error').textContent = `No se pudo comparar. ${error.message}`; $('#comparison-error').hidden = false; }
  finally { setBusy(false, button); $('#comparison-output').removeAttribute('aria-busy'); }
});
$('#comparison-output').addEventListener('click', event => {
  const button = event.target.closest('[data-version]');
  if (!button) return;
  const data = comparisonResults[Number(button.dataset.version)];
  $('#detail-title').textContent = data.version;
  $('#detail-content').innerHTML = `<p>${data.confirmadas} confirmadas · ${data.rechazadas} rechazadas · ${data.duracion_ms} ms</p>${resultsTable(data, true)}<p class="field-help">Estado final: ${escapeHTML(data.estado_final)}</p>`;
  mountIcons($('#detail-content'));
  openDialog($('#detail-dialog'));
});

mountIcons(); renderMap(); updateConfigSummary(); navigate(); syncPlayButton();
requestAnimationFrame(tick);
