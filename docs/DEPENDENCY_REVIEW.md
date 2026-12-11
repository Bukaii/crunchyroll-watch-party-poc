# Revisión de dependencias funcionales y cambios posibles

Fecha: 11 de diciembre de 2026  
Repositorio: Bukaii/crunchyroll-watch-party-poc  
Alcance: revisión estática de los flujos actuales. No se modificó código funcional.

## Objetivo

Distinguir los mecanismos que cumplen funciones diferentes para evitar eliminar capacidades por tratar todos los hallazgos como una sola «captura de sesión». Esta matriz no autoriza retirar funciones. Cualquier cambio que altere autenticación, playback, licencia, recursos o progreso requiere pruebas de regresión y aprobación explícita.

## Matriz de dependencias

| Mecanismo | Para qué se usa | Qué se rompe o degrada si se desactiva | Evaluación |
| --- | --- | --- | --- |
| Captura temporal de Bearer | Proporciona la autorización que el background necesita para solicitudes de catálogo, playback, progreso y recursos autenticados. | No se pueden realizar esas solicitudes hasta obtener autorización por otro mecanismo compatible. | Mantener; reducir exposición y duración. |
| Captura temporal de Basic | Alimenta el flujo de renovación directa `etp_rt_cookie`. | Se pierde la renovación directa. El flujo puede seguir intentando la renovación mediante pestaña oficial cuando corresponda. | No retirar sin comparar resultados reales de ambos métodos. |
| Renovación directa | Intenta obtener un Bearer nuevo mediante Basic y cookies adjuntadas por el navegador. | Se depende más del mecanismo de pestaña; pueden aumentar latencia y fallos si ese mecanismo tampoco obtiene un Bearer. | Mantener por ahora; reforzar limpieza, límites y observabilidad sin registrar secretos. |
| Renovación mediante pestaña oficial | Abre una pestaña en segundo plano para que Crunchyroll emita una solicitud cuyo Bearer pueda observar la extensión. | Se pierde la alternativa cuando la renovación directa falla o no está disponible. | Mantener como fallback hasta probar escenarios reales. |
| Asociación de playback a sala | Vincula el código de sala con el `sessionKey` de playback almacenado en la extensión. | La extensión no puede resolver solicitudes de sala contra la sesión de playback correcta. | Mantener; verificar expiración, episodio y sala. |
| Registro `REGISTER_SESSION` | Permite al backend seleccionar participantes que pueden actuar como proveedores. | El relay no encontraría proveedores elegibles. | Mantener el concepto, pero sustituir la marca declarativa por autorización verificable. |
| Relay de challenges/respuestas de licencia | Un participante obtiene la respuesta de licencia con su propia sesión y la devuelve al reproductor solicitante. | El reproductor solicitante pierde ese mecanismo de obtención de licencia compartida; no se debe asumir que su propia sesión cubre todos los casos. | Función central de Watch Party; preservar y reforzar autorización/correlación. |
| Relay de manifiestos/segmentos | Permite que un proveedor descargue recursos usando su sesión y entregue los bytes al participante solicitante. | Puede fallar la reproducción compartida cuando el solicitante no puede obtener directamente esos recursos. | Función central de Watch Party; preservar validación de destino, tamaño y tipo. |
| Caché multimedia local | Reutiliza temporalmente manifiestos/segmentos en el propio navegador fuera del relay de sala. | Se pierde la reutilización local y puede aumentar el tráfico/tiempo de carga. No elimina por sí misma el relay de sala. | Independiente; conservar límites actuales y aislamiento. |
| Sincronización de progreso | Envía posición y finalización a la cuenta propia de Crunchyroll. | El progreso puede dejar de reflejarse en la cuenta o quedar pendiente sin sincronizar. | Mantener; no confundir con sincronización entre participantes. |
| Relay diagnóstico local | Permite pruebas locales con endpoints y rutas controlados. | Se pierde esa herramienta de diagnóstico, no el flujo normal de la extensión instalable. | Mantener fuera de los paquetes; revisar CORS/origen y evitar tokens reales. |

## Riesgos y observaciones confirmadas

### 1. `REGISTER_SESSION` no acredita una extensión

El backend acepta cualquier `sessionToken` con longitud mínima de 16 caracteres, calcula SHA-256 y establece `extensionVerified = true`. No valida UUID, firma, prueba de posesión ni vínculo con una sesión de playback activa. El origen WebSocket permitido identifica el origen web, no acredita que el emisor sea una extensión instalada.

**Mejora compatible:** implementar un desafío de un solo uso con prueba de posesión ligada a una sesión temporal emitida por el background, sin enviar Bearer/Basic al servidor. El diseño debe contemplar que el reproductor web recibe actualmente el `sessionKey`; no basta con renombrar el campo ni volver a hashearlo. Añadir expiración, revocación y límites de intentos. Mantener el protocolo antiguo solo durante una migración controlada, si las pruebas lo requieren.

### 2. El código de sala no sustituye autorización

El código de seis caracteres permite unirse a una sala, pero no demuestra por sí solo que un miembro esté autorizado para responder solicitudes de otro. Las respuestas se correlacionan con solicitudes pendientes y participantes concretos, lo cual es un control útil; la identidad del proveedor sigue dependiendo del registro declarativo.

**Mejora compatible:** asociar cada solicitud pendiente al solicitante, proveedor, sala, tipo y vencimiento; rechazar respuestas fuera de ese contexto; añadir límites por conexión y sala. No ampliar permisos de extensión para resolver un problema del protocolo WebSocket.

### 3. Credenciales temporales siguen siendo credenciales sensibles

`storage.session` reduce persistencia, pero no impide el acceso por código privilegiado de la extensión ni elimina el impacto de un perfil comprometido.

**Mejora compatible:** centralizar limpieza al pausar, borrar datos, cerrar sesión lógica, detectar errores y reiniciar; evitar copias innecesarias; limitar lecturas a funciones concretas; nunca incluir valores en mensajes al reproductor o logs. Verificar cada ruta de limpieza mediante pruebas.

### 4. Paridad Firefox/Chrome requiere comparación funcional

Firefox usa `device_type: "Firefox on Windows"` fijo en el flujo de renovación directa, mientras Chrome calcula el tipo según plataforma. Esto puede producir metadatos incorrectos en Firefox fuera de Windows. No se concluye que cause un fallo de autenticación.

**Mejora compatible:** derivar el tipo de dispositivo de forma coherente en ambos navegadores y añadir pruebas unitarias para las plataformas soportadas antes de cambiarlo.

### 5. Límites del relay deben verificarse en ambos extremos

El backend limita tamaños Base64 y el WebSocket impone un límite de frame. La extensión aplica validaciones de URL, host, método, encabezados y tamaño a recursos. El backend, además, recibe objetos de encabezados y metadatos del cliente; no debe confiar en que el proveedor haya validado algo que el servidor no comprueba.

**Mejora compatible:** validar en servidor estructura, cantidad y longitud de encabezados, tipos de recurso y esquema/host de URL; mantener la validación independiente en la extensión. Añadir pruebas negativas además de las pruebas de ida y vuelta existentes.

## Orden recomendado de trabajo

1. **Prioridad alta — autorización del proveedor:** diseñar y probar una prueba de posesión para sustituir `extensionVerified` declarativo. No cambiar el flujo hasta tener tests de registro válido, token falso, repetición, expiración y reconexión.
2. **Prioridad alta — límites del backend:** validar campos y tamaños de `RESOURCE_CHALLENGE`, `RESOURCE_RESPONSE`, `LICENSE_CHALLENGE` y `LICENSE_RESPONSE`; probar rechazo de entradas malformadas y aislamiento entre salas.
3. **Prioridad media — ciclo de vida de credenciales:** comprobar limpieza en pausa, borrado, fallos y actualización; añadir pruebas para cada camino.
4. **Prioridad media — paridad de renovación:** corregir metadatos de dispositivo solo tras comprobar cómo se comporta el endpoint en ambos navegadores.
5. **Prioridad media — permisos y destinos:** justificar cada host/permisos del manifiesto con una operación concreta; no retirarlos sin demostrar que no hay dependencias.

## Qué no cambiar en esta etapa

- No eliminar captura de Bearer ni Basic.
- No eliminar renovación directa ni fallback mediante pestaña.
- No eliminar relay de licencia ni relay de recursos.
- No cambiar el uso de la sesión propia de cada participante.
- No eliminar la caché local ni mezclarla con el relay de sala.
- No ampliar permisos ni destinos de red.
- No afirmar compatibilidad real Firefox/Chrome basándose únicamente en pruebas simuladas.

## Evidencia y límites

La revisión se basa en el código actual de `extension/firefox/background.js`, `extension/chrome/background.js`, `web/player.js`, `diagnostics/watchparty-room-backend/watchparty-ws-server.cjs` y las pruebas CJS disponibles. No se ejecutaron navegadores reales ni se validó el comportamiento de endpoints de Crunchyroll. La prueba automatizada del relay demuestra el contrato del backend bajo las condiciones del test, no la autenticidad de una extensión ni la reproducción DRM de extremo a extremo.
