# Cubo · motor de animación de bloques

Motor propio para videos animados estilo "mundo de bloques" (personajes cúbicos, colores saturados,
cortes rápidos, subtítulos palabra por palabra y efectos de juego). Está hecho con three.js y se
renderiza cuadro a cuadro: cada imagen depende solo del tiempo `t`, así que el resultado es
reproducible y no se salta cuadros.

```powershell
node cubo/render.mjs historias/prueba.js                       # video completo -> build/cubo/prueba.mp4
node cubo/render.mjs historias/prueba.js --fotos 2,5.5,9       # fotos sueltas para revisar
node cubo/render.mjs historias/prueba.js --desde 4 --hasta 9   # solo un tramo
```

(Ejecutar desde `video/`. Usa la GPU si está disponible; ~17 cuadros/s a 1080p.)

## Lo que se tomó de las referencias

| Rasgo | Cómo lo resuelve el motor |
|---|---|
| Corte cada ~1.5–2 s, mucha variedad de planos | Una historia es una lista de **tomas** cortas, cada una con su plano y su mundo |
| "Punch" de zoom al empezar cada plano, cámara en mano | `camara.punch` (activo por defecto) y `camara.sacudida` |
| Personajes cúbicos con caras dibujadas muy expresivas | `Personaje` + 13 expresiones (`cara.js`) con parpadeo automático |
| Subtítulo de una palabra, grande, con borde negro y salto | `subtitulos.estilo.modo = 'palabra'` (o `'frase'`); `*palabra*` se destaca en color |
| Monedas, "+1", chispas, confeti, íconos sobre la cabeza | `fx` de cada toma |
| Flash blanco entre escenas | `transicion: 'flash' | 'barrido' | 'negro'` |
| Día, atardecer, noche con luces | `hora: 'dia' | 'tarde' | 'noche' | 'interior'` |
| Música + voz + efectos de sonido | `audio` de la historia; los efectos se generan solos a partir de los eventos |

Todo es original: no usa nombres, logotipos, personajes ni recursos de ningún juego.

## Formato de una historia (`historias/*.js`)

```js
export default {
  fps: 30,
  actores: { mateo: { piel, camisa, pantalon, zapatos, mangaLarga, sudadera, estampado: 'estrella' | 'TXT',
                      gafete: 'HILO 1', colorGafete, accesorio: 'lentes',
                      pelo: { estilo: 'corto'|'rizos'|'puntas'|'coleta'|'largo'|'gorra'|'calvo', color, mono, letra } } },
  mundos: { pueblo: M => M.pueblo({ noche: false }), sala: M => M.salaCine(), critica: M => M.zonaCritica() },
  subtitulos: { estilo: { modo: 'palabra', tam: 120 }, lineas: [{ texto: 'Hola *mundo*', desde: 0.4, hasta: 2 }] },
  rotulos: [{ texto: 'SIN LOCK', estilo: 'sello' | 'titulo' | 'etiqueta', desde, hasta, pos: [0.5, 0.2] }],
  audio: { voz: '../voces/completo.m4a', vozDesde: 0, musica: '../musica/fondo.mp3', volMusica: 0.18 },
  tomas: [{
    desde: 0, hasta: 2.2, mundo: 'pueblo', hora: 'dia', transicion: 'flash',
    camara: { plano: 'medio', objetivo: 'mateo', angulo: 30, mov: 'orbitar' },   // o { de: [...], a: [...] }
    actores: { mateo: { pos: [[0, [0,0,0]], [2, [0,0,-6]]], anim: 'caminar', cara: [[0, 'feliz'], [1, 'sorpresa']] } },
    fx: [{ tipo: 'monedas', t: 0.8, en: 'mateo' }, { tipo: 'popup', t: 1, en: 'mateo', texto: '+1' }],
    rotulos: [...],            // tiempos relativos a la toma
    pantallas: [{ imagen: '/video/build/...jpg' }] | [{ secuencia: { cuadros: [...], fps: 15 } }],
    actualizar: ({ tl, mundo }) => { /* lógica propia por cuadro: abrir el candado, mover objetos… */ },
  }],
};
```

- **Valores animados**: casi cualquier número o vector acepta fotogramas clave `[[t, valor], [t, valor, 'rebote']]`
  (tiempo relativo a la toma). Curvas: `lineal`, `suave`, `sale`, `entra`, `rebote`, `elastico`.
- **Planos**: `primerPlano`, `medio`, `americano`, `general`, `lejano`, `aereo`, `bajo`, `hombro` (con `sobre`), `detalle`.
  Movimientos: `acercar`, `alejar`, `orbitar`, `subir`, `bajar`, `lateral`.
- **Animaciones**: `quieto`, `caminar`, `correr`, `saludar`, `celebrar`, `senalar`, `hablar`, `pensar`, `sentado`,
  `saltar`, `triste`, `sorpresa`, `bailar`, `esperar`, `teclear`, `negar`, `empujar`.
- **Caras**: `neutral`, `feliz`, `sonrisa`, `sorpresa`, `triste`, `llorar`, `enojado`, `confiado`, `preocupado`,
  `guino`, `dormido`, `emocionado`, `asustado`.
- **Efectos (`fx`)**: `popup` (texto flotante), `monedas`, `chispas`, `confeti`, `icono`
  (`ok`, `no`, `alerta`, `pregunta`, `candado`, `reloj`, `idea`), `texto3d`.
- **Sonidos**: automáticos (whoosh en flash/barrido, pop, moneda, golpe en sellos…) y manuales con
  `sonidos: [{ t, tipo: 'error' | 'ok' | 'candado' | ... }]`.

## Flujo completo del video de CineSpot

```powershell
python armar_narracion.py voces/audio1.ogg voces/audio2.ogg   # voz limpia + tiempos por palabra
python cubo/musica.py 116 voces/musica.wav                    # música original de fondo
node cubo/render.mjs historias/cinespot.js --tomas            # una foto por toma para revisar
node cubo/render.mjs historias/cinespot.js                    # video final -> build/cubo/cinespot.mp4
```

- `armar_narracion.py` busca cada línea de `GUION_ANIMADO.md` en las grabaciones (una por persona o
  varias tomas), usa la última toma buena, quita silencios y aplica `voces/ediciones.json` (frases a
  eliminar) y `voces/textos.json` (texto corregido para los subtítulos).
- `historias/cinespot.js` lee `voces/tiempos.json`: cada corte de cámara y cada efecto está atado a una
  palabra de la narración (`W(línea, 'palabra')`), así que si se regraba la voz todo se vuelve a sincronizar.
- Las pantallas de la sala reproducen las grabaciones reales de la interfaz (`build/segmentos/*`).
- La música baja sola cuando hay voz (sidechain).

## Mundos disponibles (`mundo.js`)

`pueblo` (calle, casas, árboles, montañas, nubes, farolas, cine CINESPOT con marquesina), `salaCine`
(pantalla gigante que puede mostrar capturas reales, telones, butacas A1–D3), `zonaCritica` (sala neón con
racks y una puerta con candado y el letrero "SECCIÓN CRÍTICA"), además de piezas sueltas: `arbol`, `palmera`,
`casa`, `nube`, `farola`, `lucesColgantes`, `letrero`, `Pantalla`, `butaca`, `candado`, `moneda`.
