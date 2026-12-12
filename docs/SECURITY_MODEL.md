# Modelo de seguridad — watchparty.

Última revisión: 11 de diciembre de 2026

## Alcance

Este documento describe el modelo de confianza observado en el repositorio. Incluye la página del reproductor, las extensiones Firefox y Chrome, el backend WebSocket de salas y el relay diagnóstico local. No afirma que el diseño sea seguro por el solo hecho de aplicar controles.

## Activos que requieren protección

| Activo | Ejemplos | Sensibilidad |
| --- | --- | --- |
| Credenciales de Crunchyroll | Encabezados Bearer y Basic | Crítica |
| Estado de reproducción | Identificadores de episodio, sesión, tokens de video y URLs firmadas | Alta |
| Material de licencia | Challenge Widevine y respuesta binaria | Alta |
| Recursos multimedia | Manifiestos y segmentos cifrados | Alta |
| Datos de sala | Código, presencia, mensajes y metadatos | Media |
| Progreso de cuenta | Posición y finalización del episodio | Media |

## Componentes y límites de confianza

### Navegador y extensión

La extensión tiene permisos para observar solicitudes web, mantener almacenamiento de sesión, ejecutar alarmas y realizar solicitudes a los hosts de Crunchyroll, licencia y CDN declarados en el manifiesto. El background valida el origen y la ruta de la página que puede enviar mensajes al puente local.

La extensión observa un conjunto reducido de solicitudes de Crunchyroll y conserva temporalmente credenciales de autenticación en almacenamiento de sesión. Firefox y Chrome implementan el mismo flujo funcional general mediante APIs y ciclos de vida distintos.

### Panel lateral y monitor nativo

El panel lateral es una página interna de la extensión y consulta al background mediante mensajes con remitente validado. El monitor se ejecuta únicamente en páginas de episodio con o sin prefijo de idioma, por ejemplo `/watch/ID/slug` o `/es-419/watch/ID/slug` y no comienza a observar el reproductor hasta que el usuario activa el complemento.

El monitor lee el título del documento, el identificador del episodio derivado de la ruta y propiedades estándar del elemento `video` (posición, duración, estado, velocidad, dimensiones y portada declarada). La URL de portada solo se acepta por HTTPS desde dominios de Crunchyroll y se usa en el panel local. No lee `currentSrc`, encabezados, cookies, tokens ni datos de licencia; tampoco inserta elementos, modifica estilos o controla la reproducción. El background valida el origen, la ruta y la pestaña remitente, normaliza los valores y conserva el último estado en `storage.session`. Los metadatos no se envían al servidor WebSocket ni a otros participantes.

### Página del reproductor

La página se comunica con la extensión mediante mensajes locales window.postMessage. El puente limita orígenes, rutas y tipos de mensaje. La página no recibe directamente el encabezado Bearer capturado; solicita operaciones al background mediante mensajes definidos.

El reproductor sí maneja datos de reproducción, desafíos y respuestas necesarios para coordinar Shaka Player y la sala. No debe tratarse como un entorno equivalente al background privilegiado.

### Servidor WebSocket de sala

El servidor recibe conexiones en una ruta fija y rechaza orígenes que no estén en la lista permitida. Mantiene salas, clientes y solicitudes pendientes en memoria.

El servidor retransmite ciertos mensajes de licencia y recursos entre participantes. Por tanto, aunque no almacene esos mensajes en disco en el backend inspeccionado, sí procesa temporalmente su contenido. En producción debe utilizarse wss:// y un operador de servidor de confianza.

El registro REGISTER_SESSION recibe el UUID de la sesión de playback que la extensión devolvió al reproductor y conserva su SHA-256 en memoria. No existe una prueba criptográfica en ese flujo que demuestre que el emisor sea una extensión instalada. La marca extensionVerified debe interpretarse como registro declarativo, no como autenticación fuerte.

### Servicios externos

Crunchyroll recibe solicitudes autenticadas de catálogo, playback, progreso, recursos y licencia. Los CDN autorizados sirven manifiestos y segmentos. Los proveedores de alojamiento y distribución reciben las solicitudes normales de la página y las extensiones.

## Controles observados en el código

- Captura de encabezados limitada a rutas concretas de www.crunchyroll.com, pestañas con tabId válido y extensión activada.
- Validación de formato del encabezado Bearer antes de almacenarlo.
- Uso de storage.session para credenciales temporales y el snapshot efímero del reproductor nativo.\n- Monitor nativo limitado a páginas de episodio, activado solo tras el consentimiento y validado por origen/ruta/pestaña en el background.
- Comprobación de expiración y antigüedad de tokens antes de utilizarlos.
- Validación de remitente, origen y ruta para mensajes del reproductor.
- Validación de hosts y rutas de recursos, métodos HTTP y tipos de encabezado permitidos.
- Límites de tamaño de recursos, frames WebSocket y caché multimedia.
- TTL y purga de caché local.
- Redacción de credenciales y material DRM en registros técnicos, según docs/LOGGING.md.

Estos controles reducen exposición y superficie de ataque, pero no eliminan los riesgos asociados al procesamiento de credenciales ni al relay de datos binarios.

## Reglas de diseño

1. Nunca registrar, imprimir, persistir en archivos o incluir en fixtures credenciales, cookies, tokens, desafíos, respuestas de licencia ni URLs firmadas.
2. No enviar credenciales Bearer o Basic al reproductor, al servidor de sala ni a otros participantes.
3. No adjuntar Bearer a segmentos CDN.
4. Mantener validaciones estrictas de origen, ruta, host, método, tipo de recurso y tamaño.
5. Documentar todo dato que atraviese el WebSocket, incluso si solo se retransmite y no se persiste.
6. No describir Base64 como cifrado ni el almacenamiento de sesión como garantía de confidencialidad.
7. Antes de cambiar autenticación, licencia o relay, mapear dependencias y añadir pruebas de regresión.
8. Distinguir pruebas simuladas de validaciones en Firefox y Chrome reales.

## Referencias

- DATA_FLOW.md
- SECURITY_AUDIT.md
- PRIVACIDAD_EXTENSION.md
- LOGGING.md
