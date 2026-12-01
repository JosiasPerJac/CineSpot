# Interfaz visual de CineSpot

Diseño aprobado en conversación: marquesina Hollywood, papel cálido, tipografía condensada, sala de cine ilustrada con butacas orientadas a la pantalla, Mateo/Lucía/Bruno y una única conexión por persona hacia A1. Mantener la misma composición entre consulta simultánea, duplicación sin bloqueo y resultado con bloqueo.

La demostración guiada repite una escena de 16 segundos, permite pausa, reinicio, búsqueda y velocidad. El estado se comunica mediante texto, símbolos y color. La simulación real utiliza las clases Python existentes; admite los cuatro modelos, configuración y resultados por hilo. Comparación conserva las mismas solicitudes entre versiones. Las ilustraciones, fuentes e iconos son locales para la presentación.

Implementación elegida: servidor HTTP local en Python estándar, HTML/CSS/JavaScript sin instalación de dependencias. Mantener consola y pruebas existentes. El servidor sirve exclusivamente web/, expone configuración, simulación y comparación mediante JSON. Validar entradas y limitar solicitudes a 50 hilos y demora a 2000 ms. No publicar ni añadir autenticación, pagos o persistencia.

Verificación: pruebas Python de validación, resultados y HTTP; pruebas de estados de animación en Node; prueba visual y funcional en navegador a tamaño portátil y móvil. Recursos generados conservan el estilo aprobado; conexiones y mensajes son UI dinámica. Reducir movimiento cuando lo solicita el sistema.
