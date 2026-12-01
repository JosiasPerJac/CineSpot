# CineSpot · Verificación visual y funcional

Fecha: 1 de diciembre de 2026.

**Source visual truth:** `docs/qa/design-reference.png` (1672 × 941 píxeles, estado con bloqueo).

**Implementation screenshot:** `docs/qa/cinespot-desktop.jpg` (1280 × 720 píxeles / CSS viewport 1280 × 720, densidad 1).

**Additional evidence:** `docs/qa/cinespot-mobile.jpg` (390 × 844) y `docs/qa/cinespot-comparison.jpg`.

## Comparación

Se inspeccionaron conjuntamente la referencia completa y la captura de escritorio del estado con bloqueo. La referencia se compara por proporción (escala aproximada 0.766 hacia 1280 px), no como igualdad de píxeles. La región central, sus tres tarjetas/conexiones y el HUD se revisaron en ambas imágenes. También se inspeccionaron los estados de consulta, duplicación y resultado protegido en el navegador.

- **Fuentes y tipografía:** Anton y DM Sans locales conservan el contraste entre titulares condensados y controles legibles. El titular y los retratos se adaptan al alto disponible.
- **Espaciado y composición:** la sala conserva la perspectiva, las butacas orientadas a la pantalla y el HUD ligero. A 1280×720 todos los controles permanecen visibles; se corrigió un exceso inicial de 24 px. A 1366×768 el DOM confirma altura total y borde inferior del HUD de 768 px, sin desbordamiento horizontal. El adaptador de captura recorta su imagen cuando supera el lienzo nativo: esa captura no se utiliza como prueba visual completa.
- **Color:** papel cálido, tinta oscura y marquesina roja/dorada. A1 cambia a ámbar en duplicación y verde en reserva válida; textos e iconos acompañan el color. Las tres rutas conservan identidad: marfil, terracota y verde.
- **Imágenes:** ilustraciones locales con transparencia, misma sala entre estados, un personaje por solicitud y exactamente una ruta desde su tarjeta hacia A1. Las butacas no cambian de orientación. Los iconos son Phosphor originales.
- **Contenido:** Mateo, Lucía y Bruno; demo guiada diferenciada de las ejecuciones reales. Los resultados reales muestran hilo, ID, orden de finalización, resultado y estados antes/después.

## Historia de correcciones

- [P2, corregido] Controles inferiores provocaban scroll a resolución portátil. Se ajustó el alto de escena al alto real del HUD; captura de escritorio completa y verificación DOM posterior.
- [P1, corregido] La etapa intermedia con Lock mostraba a Lucía leyendo libre tras la reserva de Mateo. Prueba de regresión observada fallar y pasar a los 10 segundos; ahora encuentra ocupado.
- [P2, corregido] Cambiar de asiento Z9 a modelo básico dejaba la selección anterior. El valor efectivo y el selector ahora se normalizan a A1; reproducción y verificación en navegador.
- [P2, corregido] Saltar al contenido cambiaba de vista. Ahora enfoca main sin modificar el hash; verificado desde Simulador.

## Interacciones verificadas

- Pausa/reproducción, reinicio, inicio/fin del slider, selección de fases y velocidad.
- Simulación básica con Lock: 1 confirmada, 2 rechazadas; diccionario sin Lock: 3 confirmadas y carrera detectada en la ejecución comprobada.
- Asiento inexistente Z9: 0 confirmadas y 3 solicitudes inválidas.
- Comparación de las cuatro versiones y apertura/cierre de sus detalles.
- Ajustes en diálogo, envío del formulario y devolución del formulario a su pantalla.
- Navegación, salto de teclado, recursos cargados y consola sin errores ni advertencias en las pruebas.
- Vista móvil 390×844: ancho y alto del documento iguales al viewport, sin controles recortados.

## Límites y diferencias aceptadas

- Las ilustraciones se reconstruyeron como recursos independientes para permitir movimiento, estados y líneas reales. No se utiliza la maqueta completa como una imagen de la aplicación.
- Los retratos reutilizan recortes visuales de los mismos personajes; el logo utiliza un icono de butaca de Phosphor. Diferencias menores de detalle frente al dibujo generado, aceptadas para esta implementación.
- La demo es guiada y representa un ejemplo didáctico; los datos de Simulador/Comparar provienen de los hilos reales. No se prometen carreras deterministas ni un ganador fijo en las ejecuciones reales.
- El manejo de movimiento reducido está implementado y revisado en código; no se cambió la preferencia del sistema del usuario. No se afirma una auditoría completa de accesibilidad.

**Implementation checklist:** sin hallazgos P0/P1/P2 pendientes. Suite Python 13/13; animación Node 7/7. No se publica el proyecto ni se modifica el remoto.

**final result: passed**
