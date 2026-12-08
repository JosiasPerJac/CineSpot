# CineSpot · Guion del video animado

**Duración objetivo:** 1:55 (máximo 2:00) · **Formato:** horizontal 16:9 · **Estilo:** animación de bloques, cortes rápidos, subtítulos palabra por palabra.

**Voces:** 🟠 **JOSIAS** · 🔵 **JORGE**

**Personajes animados:** Mateo (Hilo 1), Lucía (Hilo 2) y Bruno (Hilo 3). Los tres quieren la butaca **A1** de la función F01.

> **Ritmo de lectura:** con energía, como los videos de TikTok, pero sin correr. Donde dice *(pausa)*, dejen medio segundo de silencio. Las palabras en **negrita** van con más fuerza.

---

## 1 · El gancho · 0:00 – 0:09
*Vista aérea del pueblo que baja hasta el cine CINESPOT. Mateo, Lucía y Bruno corren hacia la puerta desde tres lados.*

🔵 **JORGE:** Tres personas. **Un solo asiento.** Y las tres presionan "reservar" en el mismo segundo.

🟠 **JOSIAS:** ¿Quién se queda con la butaca **A1**?

## 2 · Presentación · 0:09 – 0:21
*Primer plano de los tres personajes con sus gafetes "HILO 1, 2, 3". Aparece el título CINESPOT.*

🟠 **JOSIAS:** Hola, somos Josias Pérez y Jorge Colamarco, y esto es **CineSpot**: un simulador de reservas de cine hecho en Python.

🔵 **JORGE:** Cada persona que reserva es un **hilo**, y todos los hilos trabajan al mismo tiempo sobre la misma sala.

## 3 · La interfaz y las cuatro versiones · 0:21 – 0:40
*Dentro de la sala, la pantalla gigante muestra la interfaz web real; corte a la grabación del simulador cambiando de versión y al menú de consola. Rótulos: "ENTERO" / "DICCIONARIO" y "SIN LOCK" / "CON LOCK".*

🟠 **JOSIAS:** Desde la interfaz web, o desde la consola, elegimos entre **cuatro versiones**.

🔵 **JORGE:** El recurso puede ser **básico**, un entero que dice si el asiento está libre, o **complejo**, un diccionario con toda la sala.

🟠 **JOSIAS:** Y cada uno se prueba **sin sincronización** o **con un Lock**.

## 4 · Recurso compartido y sección crítica · 0:40 – 0:56
*La "zona crítica": una puerta neón con el letrero SECCIÓN CRÍTICA. Tres íconos aparecen uno por uno: comprobar, pagar, registrar.*

🔵 **JORGE:** El **recurso compartido** es el mapa de asientos: todos los hilos lo leen y lo modifican.

🟠 **JOSIAS:** La **sección crítica** es reservar: comprobar que la butaca esté libre, procesar el pago y marcarla como ocupada. *(pausa)* Esos tres pasos tienen que ir **juntos**.

## 5 · Sin Lock: el problema · 0:56 – 1:17
*Sello rojo "SIN LOCK". Los tres entran a la vez por la puerta sin candado; los tres ven "A1 libre". Monedas y "+1" para cada uno… y A1 se pone en rojo: "DUPLICADA". Corte a la ejecución real: "3 confirmadas".*

🔵 **JORGE:** Primero, **sin Lock**. Mateo, Lucía y Bruno leen "libre"… *(pausa)* al mismo tiempo.

🟠 **JOSIAS:** Los tres pagan, los tres reciben confirmación… ¡y A1 queda vendida **tres veces**!

🔵 **JORGE:** En la ejecución real pasa igual: tres confirmadas, y solo queda registrado el último. Eso es una **condición de carrera**.

## 6 · Con Lock: la solución · 1:17 – 1:38
*Sello verde "CON LOCK". El candado se cierra detrás de Mateo; Lucía y Bruno esperan con un relojito sobre la cabeza. Mateo sale feliz; los otros entran y ven "OCUPADO". Corte a la ejecución real: "1 confirmada · 2 rechazadas".*

🟠 **JOSIAS:** Ahora, **con threading.Lock**. El candado deja entrar a **un solo hilo** a la sección crítica.

🔵 **JORGE:** Mateo reserva A1. Lucía y Bruno esperan su turno… y cuando entran, el asiento ya está **ocupado**.

🟠 **JOSIAS:** Resultado: una confirmada, dos rechazadas. **Cero duplicados.**

## 7 · Comparación de las cuatro versiones · 1:38 – 1:48
*La pantalla de la sala muestra la tabla real de "Comparar las 4 versiones"; aparecen ✗ rojas en las filas sin Lock y ✓ verdes en las filas con Lock.*

🔵 **JORGE:** Y al comparar las cuatro versiones con las mismas solicitudes: sin Lock hay duplicados en el entero y en el diccionario. Con Lock, **ninguno**.

## 8 · Cierre · 1:48 – 1:57
*Mateo sentado en A1 con palomitas; Lucía y Bruno en B1 y B2, también felices. Confeti y el logo CINESPOT.*

🟠 **JOSIAS:** Ese es el beneficio: un Lock breve alrededor de comprobar y reservar hace que **cada asiento tenga un solo dueño**…

🔵 **JORGE:** …aunque todos lleguen al mismo tiempo. ¡Nos vemos en **CineSpot**!

---

## Hoja de Josias 🟠

Cada línea lleva antes la última frase de Jorge, para saber cuándo entrar.

| # | Entra después de… | Dice |
|---|---|---|
| 1 | "…en el mismo segundo." | ¿Quién se queda con la butaca **A1**? |
| 2 | *(sigue directo)* | Hola, somos Josias Pérez y Jorge Colamarco, y esto es **CineSpot**: un simulador de reservas de cine hecho en Python. |
| 3 | "…sobre la misma sala." | Desde la interfaz web, o desde la consola, elegimos entre **cuatro versiones**. |
| 4 | "…con toda la sala." | Y cada uno se prueba **sin sincronización** o **con un Lock**. |
| 5 | "…lo leen y lo modifican." | La **sección crítica** es reservar: comprobar que la butaca esté libre, procesar el pago y marcarla como ocupada. *(pausa)* Esos tres pasos tienen que ir **juntos**. |
| 6 | "…al mismo tiempo." | Los tres pagan, los tres reciben confirmación… ¡y A1 queda vendida **tres veces**! |
| 7 | "…condición de carrera." | Ahora, **con threading.Lock**. El candado deja entrar a **un solo hilo** a la sección crítica. |
| 8 | "…ya está ocupado." | Resultado: una confirmada, dos rechazadas. **Cero duplicados.** |
| 9 | "…Con Lock, ninguno." | Ese es el beneficio: un Lock breve alrededor de comprobar y reservar hace que **cada asiento tenga un solo dueño**… |

## Hoja de Jorge 🔵

| # | Entra después de… | Dice |
|---|---|---|
| 1 | *(empieza el video)* | Tres personas. **Un solo asiento.** Y las tres presionan "reservar" en el mismo segundo. |
| 2 | "…hecho en Python." | Cada persona que reserva es un **hilo**, y todos los hilos trabajan al mismo tiempo sobre la misma sala. |
| 3 | "…elegimos entre cuatro versiones." | El recurso puede ser **básico**, un entero que dice si el asiento está libre, o **complejo**, un diccionario con toda la sala. |
| 4 | "…o con un Lock." | El **recurso compartido** es el mapa de asientos: todos los hilos lo leen y lo modifican. |
| 5 | "…tienen que ir juntos." | Primero, **sin Lock**. Mateo, Lucía y Bruno leen "libre"… *(pausa)* al mismo tiempo. |
| 6 | "…vendida tres veces!" | En la ejecución real pasa igual: tres confirmadas, y solo queda registrado el último. Eso es una **condición de carrera**. |
| 7 | "…a la sección crítica." | Mateo reserva A1. Lucía y Bruno esperan su turno… y cuando entran, el asiento ya está **ocupado**. |
| 8 | "…Cero duplicados." | Y al comparar las cuatro versiones con las mismas solicitudes: sin Lock hay duplicados en el entero y en el diccionario. Con Lock, **ninguno**. |
| 9 | "…un solo dueño…" | …aunque todos lleguen al mismo tiempo. ¡Nos vemos en **CineSpot**! |

---

## Qué cubre de la rúbrica

| Requisito | Dónde |
|---|---|
| Nombre del proyecto y situación que resuelve | Escenas 1 y 2 |
| Interfaz (web y consola) y acceso a las 4 versiones | Escena 3, con grabaciones reales de la interfaz |
| Caso comparando el problema con la solución con mutex | Escenas 5, 6 y 7, con resultados de ejecuciones reales |
| Recurso compartido y sección crítica | Escena 4 |
| Beneficio principal de la solución | Escena 8 |

## Cómo grabar

Lo más fácil es grabar **los dos juntos, en una sola toma**, leyendo el guion completo de arriba (dura menos de 2 minutos). Guarden el audio como `video/voces/completo.m4a`. Con la voz grabada, ajusto la animación y los subtítulos a sus tiempos reales.
