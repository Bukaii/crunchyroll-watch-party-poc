# Crunchyroll Watch Party: prueba de reproducción

[![Estado](https://img.shields.io/badge/Ver-estado-f47521?style=flat-square)](#estado-de-la-prueba)
[![Arquitectura](https://img.shields.io/badge/Ver-arquitectura-373944?style=flat-square)](#flujo-de-reproducción-y-drm)
[![Ejecución](https://img.shields.io/badge/Ejecutar-POC_local-373944?style=flat-square)](#ejecutar-la-poc-local)
[![Licencia](https://img.shields.io/badge/Licencia-MIT-373944?style=flat-square)](#independencia-y-licencia)

Web local experimental con Shaka Player, Widevine y una extensión de Firefox que conecta el reproductor con la sesión oficial del usuario.

## Estado de la prueba

| Estado | Alcance | Evidencia |
| --- | --- | --- |
| ✅ Confirmado por el usuario en la POC anterior | Reproducción Widevine, cambios de audio y subtítulos. | [Registro de resultados](docs/RESULTADOS_POC.md) |
| 🧪 Comprobado con pruebas locales | Sintaxis y lógica de renovación con respuestas simuladas. | `extension/tests/auth-refresh.cjs` |
| ⏳ Pendiente en Firefox real | Renovación directa de sesión y reproducción con la interfaz reorganizada y sus controles propios. | Requiere una sesión activa con la extensión. |
| ◻️ Próxima etapa | Salas y sincronización entre personas. | Aún no están implementadas. |

La página no recibe el bearer ni las respuestas de licencia. Las solicitudes llegan a Crunchyroll, que decide si la cuenta y el contenido tienen acceso.

## Independencia y licencia

Este es un proyecto independiente y no oficial. **No está afiliado, autorizado, patrocinado ni respaldado por Crunchyroll, LLC.** «Crunchyroll» se menciona para identificar el servicio con el que interactúa la prueba; su nombre, marcas y contenido pertenecen a sus respectivos titulares. Este repositorio no incluye episodios, claves DRM ni credenciales.

El código original y la documentación de este repositorio se publican bajo la [licencia MIT](LICENSE). Esa licencia permite usar, modificar y redistribuir **este proyecto** conservando el aviso de licencia; no concede derechos sobre la marca, el servicio o el contenido de Crunchyroll. [Shaka Player](https://github.com/shaka-project/shaka-player/blob/main/LICENSE) se carga como dependencia externa y conserva su propia licencia. El acceso al servicio sigue sujeto a los [Términos de Crunchyroll](https://www.crunchyroll.com/es-es/tos/). El aviso de no afiliación aclara la procedencia del proyecto, pero no sustituye un permiso que pudiera requerirse para una integración o un uso concreto.

## Estructura

| Ruta | Función |
| --- | --- |
| `web/player.html`, `player.css`, `player.js`, `player-controls.js` | Reproductor Shaka, controles integrados y puente de mensajes. |
| `extension/` | Complemento temporal: captura de sesión, playback, recursos, licencia y subtítulos. |
| `extension/tests/auth-refresh.cjs` | Pruebas con red simulada de renovación y control de 429. |
| `extension/tests/local-origin.cjs` | Comprueba los orígenes y rutas permitidos por el puente. |
| `diagnostics/` | Pruebas anteriores aisladas; no forman parte del flujo principal. |
| `docs/RESULTADOS_POC.md` | Registro histórico de pruebas, fallos y resultados observados. |

## Cómo funciona el bearer

1. El usuario inicia sesión en el sitio oficial con su propio perfil de Firefox. La extensión escucha **solo** solicitudes de pestañas de `www.crunchyroll.com` a `/accounts/v1/me` y `/playback/v3/{id}/web/{navegador}/play`. Cuando una de ellas lleva `Authorization: Bearer …`, guarda ese encabezado y la hora de observación en `browser.storage.session`.
2. `storage.session` mantiene el dato en memoria de la extensión. La página local no recibe el bearer. La extensión lo borra al cerrar Firefox o al pulsar **Olvidar sesión**. El repositorio no contiene valores reales.
3. Si el bearer tiene forma de JWT, la extensión lee únicamente `exp` para calcular su vigencia local y usa un margen de 30 segundos. Si es opaco, aplica un máximo conservador de cuatro minutos. Esta estimación no cambia la caducidad que impone Crunchyroll.
4. Al necesitar un bearer nuevo, la versión actual intenta primero un intercambio **experimental** `POST /auth/v1/token` con `grant_type=etp_rt_cookie`. Solo lo hace si observó previamente el encabezado `Basic` del cliente web en una solicitud oficial a esa ruta; no hay una credencial Basic fija en el código. `credentials: include` pide a Firefox adjuntar las cookies que su política permita. La extensión no lee ni almacena la cookie de sesión. Este camino tiene seis segundos de límite y todavía **no está confirmado con una sesión real**: SameSite, partición de cookies o una respuesta del servidor pueden impedirlo.
5. Si el intercambio directo falla, la extensión abre temporalmente una pestaña oficial inactiva, espera hasta 20 segundos a observar una nueva solicitud con bearer y la cierra. Tras un fallo de esta ruta espera dos minutos antes de repetir. El intercambio directo fallido espera 15 minutos; si recibe HTTP 429, no abre la pestaña de respaldo en ese intento.
6. Si playback responde 401 con código `4012`, se invalida la captura local, se renueva y se reintenta playback **una sola vez**. Las llamadas simultáneas comparten el intento de renovación directa para no multiplicar solicitudes. El 429/4294 de playback activa una pausa local según `Retry-After` o 15 minutos.

Este mecanismo reduce las recargas manuales; no garantiza que una sesión oficial vencida pueda recuperarse sin volver a iniciar sesión. La extensión puede seguir necesitando la pestaña temporal si el intercambio directo no funciona.

## Flujo de reproducción y DRM

```mermaid
flowchart LR
  P[Web local + Shaka] <--> C[Content script]
  C <--> B[Background de Firefox]
  B --> A[Playback y licencia de Crunchyroll]
  B --> D[Manifiesto y segmentos CDN]
  P --> E[CDM Widevine de Firefox]
```

- La página envía al content script mensajes para playback, recursos y licencia. Firefox no restringe el puerto en el patrón `content_scripts`; por eso el script y el background comprueban explícitamente `/web/player.html` en `localhost` o `127.0.0.1`, puertos `8080` y `8081`.
- El background solicita playback con el bearer. Conserva en `storage.session` el `video_token` para la licencia y el token de playback para liberar la sesión anterior al cambiar de episodio. Devuelve a la página metadatos sin esos tokens y una clave de sesión aleatoria. El manifiesto y sus URLs firmadas sí pueden llegar a la página porque Shaka las necesita; no se guardan en disco.
- Shaka redirige el manifiesto y los segmentos al esquema interno `crbridge://resource`. La extensión adjunta el bearer únicamente a recursos del host principal y acepta hosts CDN solo si aparecen en el manifiesto de esa sesión. No adjunta el bearer a segmentos CDN.
- Shaka genera el desafío Widevine mediante EME. `crbridge://license` envía el desafío opaco al background, que agrega bearer, ID del episodio y `video_token` a la solicitud oficial de licencia. Devuelve la respuesta al CDM sin extraer claves ni descifrar el video fuera de Widevine.
- Cada idioma de audio puede ser otra versión de playback con manifiesto y licencia propios. Los subtítulos externos se obtienen desde el catálogo de playback y se cargan cuando se seleccionan. La conversión ASS a WebVTT es básica y puede perder estilos o posiciones.
- Al cargar un manifiesto, el reproductor selecciona la variante de mayor resolución que Shaka anuncia y desactiva ABR. En los ajustes se puede elegir **Automática**, que activa ABR para adaptar la calidad a la conexión, o fijar una variante concreta. La resolución decodificada puede tardar en reflejar el cambio.

## Estado comprobado y límites

El usuario confirmó reproducción Widevine, cambio de audio —incluidas las versiones inglesa y tamil tras pasar segmentos CDN por el puente— y subtítulos en la POC anterior. Las comprobaciones locales posteriores cubrieron sintaxis y la lógica de renovación con respuestas simuladas. **No se ha verificado todavía en Firefox real la renovación directa `etp_rt_cookie` ni la POC reorganizada en esta ruta.** El registro detallado está en [docs/RESULTADOS_POC.md](docs/RESULTADOS_POC.md).

El código solo se sirve localmente y no implementa una comprobación Premium propia: el endpoint de playback y el servidor de licencias de Crunchyroll aplican sus reglas de acceso. No existe integración oficial ni permiso de Crunchyroll documentado para este cliente independiente. Que una cuenta pague la suscripción no demuestra por sí solo autorización para redistribuir o publicar una integración; esa cuestión es distinta de la prueba técnica.

## Ejecutar la POC local

Desde la raíz del repositorio, inicia un servidor estático en loopback:

```powershell
python -m http.server 8080 --bind 127.0.0.1
```

En Firefox, carga temporalmente `extension/manifest.json` desde `about:debugging#/runtime/this-firefox`, inicia sesión en Crunchyroll en ese perfil y abre `http://localhost:8080/web/player.html`. Si el servidor local está en `8081`, usa `http://localhost:8081/web/player.html`; el puente acepta ambos puertos. La extensión temporal desaparece al cerrar Firefox. Cambiar el código del complemento durante desarrollo requiere recargarlo una vez en `about:debugging` y recargar la pestaña del reproductor.

## Distribución de Firefox

La configuración del complemento está preparada para Firefox de escritorio 140 o posterior. El manifiesto declara información de autenticación, contenido de solicitudes, actividad limitada a Crunchyroll y términos de búsqueda para que Firefox presente su consentimiento integrado al instalar. La extensión no debe capturar ni usar credenciales antes de que Firefox conceda ese consentimiento.

La distribución prevista es no listada: subir el paquete a AMO para que Mozilla lo firme como complemento autodistribuido y compartir el XPI firmado desde una publicación pública de GitHub. El XPI no se genera ni se firma en este repositorio; no se deben distribuir builds temporales ni paquetes sin firmar.

La política de privacidad para AMO está en [docs/PRIVACIDAD_EXTENSION.md](docs/PRIVACIDAD_EXTENSION.md); al enviar el complemento, usar la URL pública equivalente de ese archivo en GitHub.

Para actualizar instalaciones permanentes, conservar el ID `crunchyroll-local-session-bridge@localhost` y subir cada nueva versión firmada por AMO como `extension.xpi` a una publicación de GitHub con etiqueta `vX.Y.Z`. Después agregar a [`extension/updates.json`](extension/updates.json) una entrada con ese número de versión y el enlace HTTPS al asset de la publicación. Firefox consulta el feed alojado en GitHub aproximadamente cada 24 horas. El primer XPI se instala manualmente; las versiones posteriores pueden recibirse automáticamente. Mantener estable la URL `update_url` del manifiesto: las instalaciones existentes no detectan por sí solas si esa URL cambia.

Las notas para la revisión de AMO deben explicar cómo ejecutar la POC local, qué datos de autenticación y solicitudes procesa la extensión, los endpoints de Crunchyroll a los que se envían para playback/licencia y qué pasos puede reproducir el revisor. No proporcionar credenciales personales; si Mozilla requiere una cuenta para revisar la función, preparar una cuenta de prueba separada o explicar la limitación al revisor.

Pruebas locales sin contactar a Crunchyroll:

```powershell
node --check web/player.js
node --check web/player-controls.js
node --check extension/background.js
node --check extension/local-bridge.js
node extension/tests/auth-refresh.cjs
node extension/tests/local-origin.cjs
```

No pegues tokens, cookies, licencias, archivos HAR ni URLs firmadas en issues o commits. Los artefactos de sesión y medios están excluidos en `.gitignore`.
