# Guion del video · CineSpot

Duración total: **1:53.4** (máximo permitido 2:00). Voz A = Josias · Voz B = Jorge.

**Cómo grabar (una sola toma):** pongan `CineSpot_borrador.mp4` en pantalla, sin sonido; los subtítulos indican quién habla y cuándo. Empiecen a grabar, denle play y lean siguiendo los subtítulos. No hablen antes de la primera línea: el montaje sincroniza quitando el silencio del inicio. Guarden el audio como `voces/completo.m4a` (o .mp3 / .wav).

Si se equivocan, repitan la toma completa: dura menos de 2 minutos.


## Escena 1 · Presentación  
`0:00.0 – 0:13.0` · tiempo disponible ≈ 12 s · lectura estimada ≈ 13 s

- **A (Josias):** Hola, somos Josias Pérez y Jorge Colamarco. Este es CineSpot, un simulador de reservas de asientos de cine.
- **B (Jorge):** El reto: si varias personas reservan a la vez, un asiento no puede venderse dos veces.

## Escena 2 · La interfaz y las cuatro versiones  
`0:12.7 – 0:31.3` · tiempo disponible ≈ 18 s · lectura estimada ≈ 16 s

- **B (Jorge):** Cada persona es un hilo de Python. En el simulador elegimos el recurso compartido, un entero o un diccionario de asientos, y si lo protegemos con Lock.
- **A (Josias):** Esas dos opciones forman las cuatro versiones, que también están en el menú por consola.

## Escena 3 · Recurso compartido y sección crítica  
`0:30.9 – 0:50.9` · tiempo disponible ≈ 19 s · lectura estimada ≈ 17 s

- **A (Josias):** El recurso compartido es el mapa de asientos de la función, que todos los hilos leen y modifican.
- **B (Jorge):** La sección crítica está en reservar_asiento: comprobar que el asiento esté libre, procesar el pago y registrar la reserva. Esos pasos deben ocurrir como una sola operación.

## Escena 4 · Sin Lock: el problema  
`0:50.6 – 1:10.5` · tiempo disponible ≈ 19 s · lectura estimada ≈ 19 s

- **B (Jorge):** Primero, sin Lock: Mateo, Lucía y Bruno piden el asiento A1.
- **A (Josias):** Los tres leen «libre» antes de que alguien escriba, y los tres reciben confirmación. En la ejecución real pasa lo mismo: A1 se confirmó a tres personas y solo quedó registrada la última. Es una condición de carrera.

## Escena 5 · Con Lock: la solución  
`1:10.2 – 1:29.6` · tiempo disponible ≈ 19 s · lectura estimada ≈ 12 s

- **A (Josias):** Ahora, con threading.Lock.
- **B (Jorge):** Solo un hilo entra a la sección crítica a la vez. El primero confirma A1; los demás esperan su turno y encuentran el asiento ocupado: una confirmada, dos rechazadas.

## Escena 6 · Comparación de las cuatro versiones  
`1:29.2 – 1:41.7` · tiempo disponible ≈ 12 s · lectura estimada ≈ 7 s

- **B (Jorge):** Con las mismas solicitudes, las cuatro versiones lo confirman: sin Lock hay duplicados en ambos tipos; con Lock, ninguno.

## Escena 7 · Cierre  
`1:41.4 – 1:53.4` · tiempo disponible ≈ 11 s · lectura estimada ≈ 12 s

- **A (Josias):** El beneficio principal: con un Lock breve alrededor de comprobar y reservar, cada asiento tiene un solo dueño,
- **B (Jorge):** y la disponibilidad es confiable aunque las reservas lleguen al mismo tiempo. ¡Gracias!
