# Flujo de datos — watchparty.

Última revisión: 11 de diciembre de 2026

Este documento resume el flujo implementado. Las flechas de sala representan mensajes que atraviesan el servidor WebSocket; no significan que el servidor descifre el video.

## Arquitectura general

```mermaid
flowchart LR
  CR["Crunchyroll y CDN"] <--> EXT_A["Extensión del participante A"]
  EXT_A <--> PLAYER_A["Reproductor A"]
  PLAYER_A <--> WS["Servidor WebSocket de sala"]
  WS <--> PLAYER_B["Reproductor B"]
  PLAYER_B <--> EXT_B["Extensión del participante B"]
  EXT_B <--> CR_B["Crunchyroll y CDN del participante B"]
```

Cada participante utiliza su propia sesión de Crunchyroll. El servidor de sala coordina mensajes y retransmite determinados datos entre participantes.

## Autenticación y reproducción

1. La extensión activada observa solicitudes seleccionadas de Crunchyroll en pestañas del navegador.
2. Puede conservar temporalmente encabezados Bearer y Basic en el almacenamiento de sesión.
3. El background usa las credenciales para solicitar catálogo, playback, progreso, recursos y licencias a los endpoints correspondientes.
4. El reproductor recibe los resultados funcionales necesarios, pero no el encabezado Bearer capturado.
5. La extensión puede renovar la autenticación mediante una pestaña oficial de Crunchyroll y también dispone de un flujo de renovación directa que reutiliza una credencial Basic observada y cookies adjuntadas por el navegador.

## Panel lateral y reproductor nativo

1. En una página de episodio con o sin prefijo de idioma, el content script consulta al background si el complemento está activado.
2. Si el usuario ya dio su consentimiento, el monitor observa el elemento `video` y publica únicamente el título, ID del episodio, portada declarada, posición, duración y estado básico de reproducción.
3. El background valida el remitente y guarda el snapshot en `browser.storage.session` o `chrome.storage.session`, asociado al ID de la pestaña.
4. El panel lateral consulta el snapshot de la pestaña activa y lo presenta. No hay conexión con el backend WebSocket para esta modalidad.

El monitor no lee URLs multimedia, credenciales ni material DRM; no inicia solicitudes a Crunchyroll, no controla el reproductor y no inserta controles ni modifica el DOM. El snapshot se borra al limpiar los datos temporales, desactivar el complemento o abandonar la página.

## Sala y registro de extensión

1. El reproductor conecta con el endpoint WebSocket configurado y se une a una sala mediante un código.
2. El reproductor envía REGISTER_SESSION con el UUID sessionKey de la sesión de playback que recibió de la extensión.
3. El backend calcula un hash SHA-256 del valor y marca esa conexión como extensionVerified.
4. El backend utiliza esa marca para elegir participantes proveedores de ciertas operaciones.

El identificador de sala no es el Bearer de Crunchyroll. Sin embargo, el backend no verifica criptográficamente que el cliente que lo presenta sea una extensión auténtica. La marca es declarativa.

## Relay de licencia

```mermaid
sequenceDiagram
  participant A as Reproductor A
  participant S as Servidor de sala
  participant B as Extensión B
  participant C as Crunchyroll B

  A->>S: LICENSE_CHALLENGE (challengeBase64)
  S->>B: LICENSE_CHALLENGE
  B->>C: Solicitud autenticada de licencia
  C-->>B: Respuesta binaria de licencia
  B-->>S: LICENSE_RESPONSE (bodyBase64)
  S-->>A: LICENSE_RESPONSE
```

El desafío y la respuesta binaria viajan codificados en Base64 dentro de mensajes WebSocket. Base64 no cifra el contenido. El backend los procesa y retransmite; el CDM Widevine del participante que reproduce procesa la licencia. No se deben describir estos datos como claves DRM.

## Relay de recursos

1. El reproductor solicita un recurso a través del WebSocket.
2. El mensaje incluye URL de destino, tipo de recurso y encabezados de solicitud.
3. El backend reenvía el mensaje al participante elegido como proveedor.
4. La extensión del proveedor valida el host y la ruta, y limita los encabezados aceptados (por ejemplo, Range, If-Range y Accept).
5. La extensión obtiene el recurso desde Crunchyroll/CDN y devuelve estado, metadatos y bytes codificados en Base64.
6. El backend retransmite la respuesta al reproductor solicitante.

El flujo de recursos de sala llama a la descarga con localCache=false; por tanto, no usa la caché multimedia local de la extensión para estas solicitudes. Los bytes del recurso sí atraviesan el servidor WebSocket.

## Almacenamiento

| Dato | Ubicación | Persistencia observada |
| --- | --- | --- |
| Bearer y Basic | Almacenamiento de sesión del navegador | Temporal, asociado a la sesión del navegador |
| Sesiones de playback y sala | Almacenamiento de sesión | Temporal; incluyen límites de antigüedad |\n| Snapshot del reproductor nativo | Almacenamiento de sesión | Temporal, asociado a una pestaña; solo metadatos de reproducción |
| Catálogo y búsquedas | Almacenamiento local | Caché local |
| Manifiestos y segmentos solicitados localmente | CacheStorage del perfil | TTL de 5 minutos y límites de tamaño/entradas |
| Salas y clientes | Memoria del backend | Durante la vida de la sala/conexión |
| Hash del identificador de sala | Memoria del backend | Mientras está registrada la conexión |
| Desafíos pendientes | Memoria del backend | Hasta respuesta, desconexión o expiración gestionada por el flujo |

El backend WebSocket inspeccionado no escribe estos datos a disco. La infraestructura donde se despliegue puede tener registros de red o de proceso propios; eso depende del operador y de la configuración externa.

## Datos que no deben cruzar límites

- El Bearer y el Basic de Crunchyroll no deben salir del background de la extensión.
- Las cookies no se leen ni se extraen por el código de la extensión.
- Las claves DRM y el contenido ya descifrado no deben almacenarse ni transmitirse por el proyecto.
- Los registros no deben contener credenciales, challenges, respuestas de licencia ni URLs firmadas.
