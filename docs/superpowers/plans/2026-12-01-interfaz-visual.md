# CineSpot Visual Interface Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Presentar CineSpot con la interfaz elegida, animación guiada y simulación Python real.

**Architecture:** Python estándar sirve web/ y JSON para el simulador existente. JavaScript controla navegación, formularios, reproducción y conexiones sobre las ilustraciones locales.

**Tech Stack:** Python 3.9+, HTML, CSS, JavaScript y Canvas para conexiones de solicitudes.

**Spec:** docs/superpowers/specs/2026-12-01-interfaz-visual-design.md

## Global Constraints
- Preservar la consola y las clases de concurrencia.
- Un diseño y tres conexiones estables; recursos sin dependencia de internet.
- Interfaz en español, tres protagonistas con nombres, sin pasos de publicación.

## Review Focus
- Entradas inválidas y límites de hilos/demora: devolver 400.
- Sin bloqueo: informar resultados reales sin prometer duplicación determinista.
- Tipo básico: un único asiento A1; comparación con solicitudes compartidas.
- Teclado, pausa, reinicio y movimiento reducido: controles accesibles.
- Navegación local y resolución portátil: controles visibles y servidor limitado a web/.

### Task 1: Adaptador Python y servidor
**Files:** interfaz_web.py, test_interfaz_web.py
**Interfaces:** validar_configuracion(dict)->dict; ejecutar_simulacion(dict)->dict; comparar_versiones(dict)->dict; crear_servidor(host,port)->ThreadingHTTPServer.
- [x] Escribir y ejecutar pruebas fallidas de validación y reservas.
- [x] Implementar validación, adaptador, servidor y ejecución local.
- [x] Ejecutar pruebas de HTTP, comparación y suite existente.

### Task 2: UI y animación
**Files:** web/index.html, web/styles.css, web/app.js, web/animation.mjs, web/animation.test.mjs, web/assets/.
**Interfaces:** animationState(seconds) produce fase, estados de personas y asiento para una demo de 16 s; API según Task 1.
- [x] Verificar pruebas fallidas de estados de animación, después implementar.
- [x] Añadir recursos locales y composición aprobada, navegación, formularios, tablas y controles.
- [x] Ejecutar Node tests y servidor; probar navegador y corregir diferencias.

### Task 3: Presentación y revisión
**Files:** README.md, Iniciar CineSpot.command, design-qa.md.
- [x] Documentar inicio y comprobar ejecución de extremo a extremo.
- [x] Revisar cambio completo y corregir problemas importantes.
- [x] Dejar aplicación abierta y entregar URL e instrucciones breves.

## Execution notes
- Autorización explícita del usuario para implementar hoy; continuar sin otra ronda de aprobación.
- Reutilizar checkout actual según instrucciones del entorno; no hacer commit, push ni publicar.

## Verification record
- Python: 13/13 pruebas, incluyendo HTTP local y los modelos existentes.
- Node: 7/7 pruebas de estados, reinicio e identidad de las tres conexiones.
- Navegador: demo, pausa/reinicio/búsqueda/velocidad, simulación real protegida y sin protección, asiento inválido, comparación y detalle de hilos, formulario en diálogo, navegación por teclado.
- Revisión: corregida lectura libre después de reserva con Lock; normalización A1 del tipo básico; enlace de salto conserva la vista.
- Diseño: composición completa a 1280×720; límites DOM comprobados a 1366×768; vista móvil 390×844 sin desbordamiento.
- Sin commit ni push; se mantiene el checkout para que el usuario los realice.
