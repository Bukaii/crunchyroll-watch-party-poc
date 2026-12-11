# Auditoría estática de seguridad

Fecha: 11 de diciembre de 2026  
Repositorio: Bukaii/crunchyroll-watch-party-poc  
Alcance: código actual de Firefox, Chrome, puente local, reproductor, backend WebSocket, manifiestos, documentación y relay diagnóstico local.

## Resultado ejecutivo

La clasificación externa como Exploit no demuestra por sí sola una vulnerabilidad explotable. Sin embargo, el repositorio sí contiene patrones sensibles que explican por qué un analizador puede clasificarlo como herramienta de captura y relay de credenciales: observación de encabezados de autenticación, almacenamiento temporal de Basic/Bearer, renovación directa, solicitudes autenticadas de licencia y retransmisión de desafíos, respuestas binarias y recursos por WebSocket.

Esta revisión no modifica ni elimina esas funciones. Algunas forman parte del diseño funcional actual. El objetivo es dejar documentado qué hacen, qué datos procesan, qué controles existen y qué puntos deben evaluarse antes de proponer cambios.

No se asigna CVE ni puntuación CVSS. No se ejecutó una prueba de penetración ni se validó el comportamiento en navegadores reales durante esta revisión.

## Hallazgos

### AUD-01 — Captura y almacenamiento temporal de encabezados de autenticación

**Severidad orientativa: Alta**

**Ubicación:** extension/firefox/background.js, extension/chrome/background.js; permisos en ambos manifiestos.

Los listeners webRequest.onBeforeSendHeaders observan solicitudes concretas a Crunchyroll. Cuando el complemento está activado y la solicitud procede de una pestaña, el código guarda encabezados Bearer observados en storage.session. También observa el encabezado Basic enviado al endpoint /auth/v1/token y lo guarda por separado.

**Impacto:** el background mantiene credenciales reutilizables durante la sesión del navegador. Una extensión comprometida, un error de exposición entre contextos o un perfil local comprometido podría aumentar el impacto de esa captura.

**Controles observados:** filtros de URL concretos, comprobación de tabId, activación explícita, validación del formato Bearer y almacenamiento de sesión.

**Pendiente:** revisar si ambos tipos de credencial son imprescindibles, si el Basic puede evitarse, el alcance real de cada permiso y si los valores se eliminan en todos los caminos de pausa, error, actualización y cierre.

### AUD-02 — Renovación directa usando Basic y cookies del navegador

**Severidad orientativa: Alta**

**Ubicación:** attemptAuthDirectly(), refreshAuthDirectly() y getCurrentAuth() en ambos background.js.

El flujo recupera el Basic guardado y realiza un POST a https://www.crunchyroll.com/auth/v1/token con grant_type=etp_rt_cookie, un identificador/tipo de dispositivo y credentials: include. La respuesta se utiliza para guardar un Bearer nuevo. Si falla, existe además una renovación mediante una pestaña oficial de Crunchyroll en segundo plano.

**Impacto:** el código no solo observa credenciales emitidas por el sitio; también reutiliza una credencial Basic para solicitar nuevas credenciales y puede iniciar una navegación de fondo para observar una nueva solicitud autenticada. Este comportamiento es especialmente sensible y probablemente contribuye a la clasificación automatizada.

**Controles observados:** timeout, control de concurrencia, cooldown, manejo de HTTP 429, validación del Bearer obtenido y almacenamiento temporal.

**Pendiente:** confirmar qué funciones dependen de la renovación directa y de la renovación mediante pestaña; comparar el comportamiento real en Firefox y Chrome; documentar la necesidad de cada mecanismo antes de cambiarlo. No se recomienda eliminar ninguno sin prueba de regresión y aprobación del usuario.

### AUD-03 — Relay de desafíos y respuestas binarias de licencia

**Severidad orientativa: Media-alta**

**Ubicación:** web/player.js; fetchRoomLicenseChallenge() y fetchLicense() en ambos backgrounds; LICENSE_CHALLENGE y LICENSE_RESPONSE en diagnostics/watchparty-room-backend/watchparty-ws-server.cjs.

El reproductor envía el challenge codificado en Base64 al servidor de sala. El servidor lo reenvía a otro participante registrado. La extensión de ese participante solicita la licencia a Crunchyroll con su propia sesión y devuelve el cuerpo binario codificado en Base64. El servidor retransmite la respuesta al participante solicitante.

**Impacto:** el servidor WebSocket y el transporte procesan temporalmente material binario de licencia. Base64 no es cifrado. Esto debe estar declarado en la política de privacidad y en la documentación de arquitectura. No equivale a extraer claves DRM: el procesamiento de licencia se realiza mediante el flujo oficial y el CDM del navegador.

**Controles observados:** proveedor distinto del solicitante, registro previo, correlación por requestId, límites de tamaño y expiración de solicitudes pendientes.

**Pendiente:** revisar el modelo de confianza de los participantes, el despliegue obligatorio con WSS, la autorización de sala y la necesidad funcional del relay. No se modifica en esta auditoría.

### AUD-04 — Relay de manifiestos y segmentos cifrados

**Severidad orientativa: Media-alta**

**Ubicación:** relayRoomResourceChallenge() en web/player.js; RESOURCE_CHALLENGE y RESOURCE_RESPONSE en el backend; fetchRoomResource() y fetchPlaybackResource() en ambos backgrounds.

El servidor recibe la URL, tipo de recurso y encabezados de la solicitud, y los reenvía al proveedor. La extensión del proveedor valida destino, ruta y método, limita los encabezados aceptados y descarga el recurso. La respuesta incluye metadatos y bytes codificados en Base64 que vuelven a atravesar el servidor.

**Impacto:** el servidor procesa URLs de recursos, metadatos y bytes de manifiestos/segmentos cifrados. El código usa localCache: false para solicitudes de recursos de sala, por lo que ese flujo no utiliza la caché multimedia local.

**Controles observados:** HTTPS obligatorio para recursos, hosts Crunchyroll/CDN permitidos, ruta ligada al episodio, método GET, encabezados limitados, tamaño máximo de 12 MiB y validación de hosts CDN extraídos del manifiesto.

**Pendiente:** verificar que los límites y validaciones se mantengan idénticos en Firefox y Chrome y documentar el tratamiento del servidor como destinatario técnico de esos bytes.

### AUD-05 — Registro de extensión declarativo, no autenticación fuerte

**Severidad orientativa: Media**

**Ubicación:** REGISTER_SESSION y selección de proveedor en diagnostics/watchparty-room-backend/watchparty-ws-server.cjs.

El backend acepta el UUID sessionKey de playback recibido como sessionToken, calcula su SHA-256 y establece extensionVerified = true. El valor procede del background, pero se entrega al reproductor y este lo presenta al WebSocket. La selección de proveedor confía en esa marca. El handshake WebSocket valida el origen contra una lista permitida, pero el mensaje de registro no demuestra criptográficamente que el emisor sea una extensión instalada.

**Impacto:** un cliente que pueda conectarse desde un origen permitido y obtenga o genere un UUID con formato válido puede intentar registrarse como proveedor sin demostrar que posee una extensión auténtica ni que controla una sesión de playback activa. La lista de orígenes limita el contexto web, pero no reemplaza autenticación del cliente ni autorización de sala. Un proveedor falso puede afectar la disponibilidad y la confianza del relay.

**Controles observados:** allowlist de origen, ruta fija, validación del protocolo WebSocket, código de sala, hash del token en memoria y selección de proveedor distinto del solicitante.

**Pendiente:** diseñar una prueba de posesión o un mecanismo de autorización verificable sin exponer credenciales Crunchyroll. Evaluar también límites de intentos, autorización por sala y expiración/revocación de registros.

### AUD-06 — Relay HTTP diagnóstico local

**Severidad orientativa: Media / contexto de desarrollo**

**Ubicación:** diagnostics/local_relay.py.

El script se describe como relay diagnóstico ligado a loopback, con rutas fijas para playback y licencia, destinos oficiales, sin escritura a disco y sin registrar cuerpos ni encabezados de autorización. Acepta un token en el cuerpo JSON para realizar solicitudes de diagnóstico.

**Impacto:** si se ejecuta, el proceso local recibe un token enviado por el cliente diagnóstico y lo utiliza en solicitudes a Crunchyroll. No forma parte del manifiesto instalable de las extensiones, pero es una superficie sensible mientras está en ejecución.

**Controles observados:** bind a 127.0.0.1, destinos fijos, tamaño máximo de cuerpo, rutas concretas y logging desactivado.

**Pendiente:** mantenerlo claramente separado de la distribución, verificar controles de origen/CORS y evitar introducir tokens reales en capturas, comandos guardados o logs del entorno.

### AUD-07 — Permisos de extensión y alcance de red

**Severidad orientativa: Media**

**Ubicación:** extension/firefox/manifest.json, extension/chrome/manifest.json.

Ambas extensiones declaran webRequest, storage y alarms, además de permisos de host para Crunchyroll, el proxy de licencias, CDN y VRV. El listener de captura aplica filtros de URL concretos, pero los permisos declarados siguen siendo una parte relevante de la superficie de confianza.

**Pendiente:** justificar cada host y permiso con una función y una ruta concretas; comprobar si todos siguen siendo necesarios; mantener coherentes la ficha de tienda, el aviso de activación y la política de privacidad.

### AUD-08 — Afirmaciones de privacidad desactualizadas

**Severidad orientativa: Alta (transparencia)**

**Ubicación:** versión anterior de docs/PRIVACIDAD_EXTENSION.md y texto de aviso compartido.

La documentación anterior afirmaba que los desafíos y respuestas de licencia no se enviaban al servidor de sala y que los bytes multimedia nunca se compartían. El código actual retransmite challenges y respuestas de licencia, además de recursos, mediante el WebSocket.

**Corrección documental:** la política, los documentos de arquitectura, el aviso previo a la activación y los textos de ficha de tienda describen actualmente la retransmisión de challenges, respuestas binarias de licencia y recursos multimedia. La coherencia de esos textos queda sujeta a revisión cada vez que cambie el protocolo o el flujo implementado.

## Controles positivos observados

- El código no entrega directamente el Bearer capturado al reproductor mediante el contrato normal del puente.
- Los logs tienen una política explícita para excluir credenciales y material DRM.
- El backend mantiene salas y solicitudes pendientes en memoria en el código inspeccionado.
- La extensión valida origen/ruta del puente local y limita los tipos de mensajes.
- Los recursos se restringen a HTTPS, hosts y rutas permitidos, GET y un tamaño máximo.
- La caché local de manifiestos/segmentos tiene límites de tiempo, tamaño y cantidad; el flujo de relay de sala desactiva esa caché.

Estos controles no neutralizan los hallazgos anteriores.

## Estado de cambios

En esta revisión solo se modificaron instrucciones y documentación. No se retiró ni alteró código de autenticación, renovación, licencia, relay, caché o recursos.

## Validación pendiente

- Ejecutar el comando obligatorio de AGENTS.md en un checkout local actualizado.
- Ejecutar todas las pruebas CJS de extensión y sala, incluidas auth-refresh.cjs, room-relay.cjs, media-resource-cache.cjs y las pruebas de WebSocket.
- Verificar el flujo real de activación, renovación, playback, licencia, recursos y borrado de datos en Firefox.
- Repetir la validación en Chrome MV3.
- Revisar la ficha de tienda y el aviso mostrado antes de activar para que coincidan con el flujo real.
- Evaluar el hallazgo AUD-05 antes de confiar en extensionVerified como mecanismo de autorización.

## Conclusión

La clasificación externa tiene explicaciones técnicas concretas en el código, pero no demuestra por sí sola robo de credenciales ni una vulnerabilidad explotable. Los hallazgos más importantes son la captura y renovación de credenciales, la retransmisión de material de licencia/recursos y la confianza excesiva en el registro declarativo de extensión.

La siguiente etapa debe decidir, con pruebas de regresión y dependencias identificadas, qué mecanismos son imprescindibles y qué controles pueden reforzarse sin romper las funciones que el usuario necesita.
