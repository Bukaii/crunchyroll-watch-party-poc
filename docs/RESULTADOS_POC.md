# Prueba local de viabilidad: Shaka + Widevine y Crunchyroll

> Registro histórico. Las rutas `outputs/...` y los nombres de archivo anteriores se conservan para identificar las pruebas originales. El flujo actual está en `web/player.html` y `extension/`; la arquitectura y el estado vigente se explican en el README de la raíz.

## Estado funcional resumido (2026-12-01)

Este resumen separa lo que el usuario observó en Firefox de lo que sigue pendiente en la versión actual. La cronología y los diagnósticos completos permanecen más abajo.

### Reproducción de la POC

El usuario confirmó que el episodio llegó a reproducirse desde la página local mediante Shaka y Widevine. Más tarde reportó cambios de audio funcionales para japonés, inglés estadounidense y tamil, y confirmó que los subtítulos cargaban. La selección de calidad se añadió después del reporte inicial de 640×360; no hay confirmación posterior de la máxima calidad en la última revisión.

### Búsqueda y episodios

El usuario utilizó la búsqueda de series y los selectores de temporadas y episodios. También reportó que un enlace con anime y episodio no restauraba la selección porque la extensión agotaba el tiempo de espera. El código posterior cambió la restauración y quitó el autoplay al recargar; el resultado de reabrir ese enlace con la versión actual todavía no se confirmó.

### Sesión y renovación

La captura de Authorization dentro de Firefox permitió el playback confirmado. La renovación directa con `etp_rt_cookie` y la renovación de una sesión caducada no se han confirmado en una sesión real. La consulta de estado al abrir la página es ahora de solo lectura; la renovación ocurre al solicitar playback si hace falta.

### Límite de solicitudes

El usuario reportó `HTTP 429`, `x-cr-error-code 4294`, una pausa de 7018 segundos y bloqueo también en Crunchyroll oficial. La POC ahora guarda el cooldown, no reproduce automáticamente al recargar, cachea el catálogo y detiene solicitudes no cacheadas durante la pausa. No se hizo una nueva prueba de red; tampoco hay evidencia de que el acceso oficial se haya recuperado.

## Interruptor del complemento (2026-12-01)

El popup de Firefox tiene un interruptor compacto en el encabezado. Apagarlo pausa la captura de encabezados y bloquea las solicitudes del reproductor local, borra la sesión y los datos temporales de playback, y conserva el cooldown 429. El botón **Olvidar sesión** queda desactivado mientras el complemento está apagado. Esto elimina la sesión temporal de la extensión; no cierra la sesión oficial de Crunchyroll.

La prueba local `extension/tests/toggle.cjs` comprueba el estado persistente, el borrado al apagar, el bloqueo de captura/playback y que la pausa 429 sobreviva al apagado.

## Reducción de solicitudes tras HTTP 4294 (2026-12-01)

**Observación del usuario:** el bridge informó `HTTP 429`, `x-cr-error-code 4294` y un `Retry-After` equivalente a 7018 s; Crunchyroll oficial también dejó de estar accesible. No se enviaron solicitudes adicionales durante esta investigación para no prolongar el límite. El estado de la web oficial no fue comprobado desde esta sesión.

**Auditoría local del código:** una recarga de un enlace con `episode=` iniciaba playback automáticamente. Además, si el payload de playback tenía pocas pistas de subtítulos, el background podía hacer hasta tres GET de playback y dos DELETE de liberación en un solo inicio. La restauración del selector volvía a consultar temporadas y episodios y los resultados no estaban cacheados entre recargas.

**Cambios locales:** se quitó el autoplay al cargar un enlace; ahora hace falta una acción de reproducción. Se eliminó la consulta adicional de playback para descubrir subtítulos de la versión original, por lo que cada inicio normal vuelve a una solicitud de playback (más la posible liberación de la sesión previa y las llamadas de licencia/segmentos normales). Estado de extensión al abrir la página ahora es de solo lectura y no intenta renovar credenciales. Búsquedas, temporadas y episodios se guardan en `browser.storage.session` durante 10 minutos, incluido entre recargas de pestaña en la misma sesión del navegador. Mientras está activo el cooldown, el bridge también bloquea búsquedas de catálogo no cacheadas antes de que puedan renovar sesión o enviar una solicitud.

**Límites del diagnóstico:** la causa exacta del 4294 de la cuenta no puede atribuirse solo a una recarga ni a una llamada concreta sin registros de red previos. Esta auditoría sí encontró que la POC generaba tráfico extra evitable. No se borra ni acorta el cooldown devuelto por Crunchyroll y no se intenta sortear el bloqueo; la reproducción puede probarse de nuevo cuando termine el intervalo indicado por el servicio. Los segmentos de CDN y la licencia siguen siendo solicitudes normales de cada reproducción.

## Audio y subtítulos (2026-12-01)

Las capturas del reproductor oficial muestran varios idiomas de audio y subtítulos, mientras que la reproducción independiente mostraba una pista de audio y ningún subtítulo. La POC consultaba únicamente las pistas que Shaka encuentra dentro del manifiesto DASH. En la reproducción capturada, el manifiesto anuncia un audio y cero textos; las opciones adicionales se deben obtener del catálogo de versiones y subtítulos del playback.

Se preparó una implementación para:

- Mostrar versiones de audio como opciones de episodio y solicitar un nuevo playback autorizado al seleccionar otra versión, conservando posición y estado de reproducción.
- Cargar bajo demanda subtítulos/captions anunciados por playback desde hosts Crunchyroll/VRV permitidos.
- Convertir VTT/SRT directamente y ASS a WebVTT básico para Shaka. La conversión ASS no conserva estilos ni posicionamiento.
- Aceptar IDs de versión tipo UUID además de IDs alfanuméricos de episodio.

La primera implementación hacía hasta tres solicitudes de playback por inicio para consultar subtítulos de la versión original y recrear la sesión actual. El usuario observó HTTP 429 y `x-cr-error-code 4294`. Un issue abierto registra el mismo cuerpo `{"error":4294,"reason":"Too many requests"}` ([referencia](https://github.com/anidl/multi-downloader-nx/issues/1254)); el modelo público de stream documenta que los streams con límite deben liberarse con el `token` de playback ([referencia de implementación](https://github.com/crunchy-labs/crunchyroll-rs/blob/master/src/media/stream.rs)). El código anterior había guardado `video_token` también como token de liberación, por lo que la invalidación podía fallar.

La build 0.1.7 cambia el flujo a una solicitud de playback por inicio, conserva por separado `token` y `video_token` y **Olvidar sesión** intenta liberar los tokens correctos guardados por esta versión. Los playback guardados con las versiones anteriores no conservan el token de playback por separado; si la cuenta sigue limitada, esas sesiones antiguas deben expirar en el servidor. Después, el usuario reportó `API-429` también al entrar desde la app móvil, fuera de la POC. La build 0.1.8 instala una pausa local ante 429/4294: respeta `Retry-After` o detiene nuevos intentos de playback durante 15 minutos por defecto. No se hicieron más solicitudes a Crunchyroll después de ese reporte.

Validación de código local: `node --check` en el background/content script y JS de la POC, y parseo JSON del manifiesto. La prueba en Firefox de reproducción y pistas con 0.1.8 queda pendiente hasta que Crunchyroll deje de responder 429. No insistas con login/playback mientras la app móvil también esté recibiendo API-429.

Fecha de consulta y ejecución: 2026-11-29.

## Artefacto local

`player.html` es una prueba mínima que sirve una página desde `http://localhost` y carga el asset DASH protegido `dig-the-uke` del conjunto público de Shaka con su proxy de licencia de prueba. No contiene credenciales, endpoints de reproducción de Crunchyroll ni lógica de scraping. Sirve para aislar el reproductor y el CDM del navegador.

Para ejecutarla desde la carpeta `outputs`:

```powershell
python -m http.server 8080 --bind 127.0.0.1
```

Abrir `http://localhost:8080/player.html` en Firefox con reproducción DRM habilitada y pulsar **Cargar demostración DRM**. El navegador debe poder acceder a Internet.

## Resultados de pruebas

| Prueba | Resultado | Alcance / diagnóstico |
| --- | --- | --- |
| OPTIONS del endpoint de licencia de Crunchyroll | Reportado por el usuario: HTTP 204, `Access-Control-Allow-Origin: http://localhost:8080`, credenciales habilitadas, métodos GET/OPTIONS/POST | Solo demuestra respuesta CORS al preflight para ese origen. No confirma autorización de cuenta, formato del desafío Widevine, licencia real ni que el manifiesto/segmentos sean accesibles desde otro reproductor. No repetí POST al endpoint de licencia. |
| Soporte Shaka/Widevine en Firefox | Reportado por el usuario | No repetido en Firefox nativo por el agente. Las pruebas automatizadas usaron el navegador integrado de Codex. |
| Vector público en `player.html` | `player.load()` terminó y apareció el control “pausa” en el navegador integrado | Evidencia parcial: no se registraron avance del tiempo ni fotogramas decodificados. La afirmación anterior de reproducción verificada en Firefox era excesiva. La primera URL de prueba devolvió 404 y se sustituyó por `dig-the-uke` de Shaka. |
| Manifiesto de Crunchyroll | No solicitado | No se proporcionó URL de manifiesto ni un flujo de integración autorizado/documentado; no intenté extraerlo del sitio o de aplicaciones oficiales. |
| Licencia Widevine de Crunchyroll | No solicitada | El endpoint y el CORS no bastan para crear una solicitud legítima. El proveedor decide según el challenge del CDM, autorización y metadatos de contenido. |

## Integraciones halladas y vigencia

- El addon comunitario de Kodi `smirgol/plugin.video.crunchyroll` sigue publicado con ramas estable/staging para Kodi Omega/Nexus y declara autenticación por activación de dispositivo, reproducción Premium y estadísticas sincronizadas. El repositorio original `MrKrabat/plugin.video.crunchyroll` fue archivado el 20 de diciembre de 2024; la bifurcación activa no es un producto oficial ni prueba autorización contractual. Además, es una integración específica de Kodi, no un reproductor web independiente.
- La organización Crunchy Labs aún muestra `crunchyroll-rs` como API no oficial de Crunchyroll, actualizado el 1 de octubre de 2026. Que el código esté activo no acredita soporte contractual/oficial. Otros proyectos de la organización orientados a descargar están archivados.
- La documentación pública de Shaka muestra el flujo técnico general: configurar el URL de un servidor de licencias para Widevine; EME/CDM maneja la negociación dentro del navegador. Es una capacidad genérica del reproductor, no acceso a una licencia de Crunchyroll.
- No hallé un portal público oficial de desarrolladores con API de reproducción, manifiestos o licencias para consumidores/integradores externos.

## Mecanismos necesarios para una integración legítima

1. **Autenticación:** credencial o flujo OAuth/API documentado para integradores por Crunchyroll. Una sesión iniciada en su web no es una API pública de terceros ni debe copiarse a la aplicación.
2. **Manifiesto/segmentos:** endpoint de playback documentado que entregue URLs de manifiesto y segmentos con autorización, región y caducidad apropiadas. La respuesta puede estar vinculada a dispositivo/sesión.
3. **Licencia:** configuración Widevine y autorización de servidor emitidas para ese playback, incluyendo el challenge EME esperado y cualquier encabezado/token permitido. Shaka puede enviar el challenge al URL configurado, pero no fabrica el permiso.
4. **Origen del navegador:** el manifiesto, los segmentos y la licencia deben admitir CORS para el origen real, métodos y encabezados necesarios; cookies solo funcionan con credenciales y políticas compatibles. El preflight no prueba esos intercambios.

## Diagnóstico y conclusión

- **Viabilidad técnica del componente:** sí. Shaka en Firefox puede reproducir DASH protegido con Widevine cuando el CDM, el manifiesto, el servidor de licencias y la autorización del proveedor son compatibles.
- **Viabilidad técnica específica Crunchyroll:** no demostrada. El CORS preliminar es una señal favorable parcial, pero faltan manifiesto y transacciones reales permitidas para comprobar compatibilidad.
- **Viabilidad autorizada con los medios públicos encontrados:** no. Los términos actuales de Crunchyroll prohíben incorporar contenido en otra aplicación, retransmitirlo y eludir DRM. La web propuesta cae dentro de “integrar contenido en una aplicación de software” según la redacción de los términos. Se requiere autorización escrita/contrato o una API oficial de playback antes de continuar con esa fuente.
- **Diferencia importante:** la limitación no es que Shaka sea incapaz de usar Widevine. Es que no hay evidencia de que Crunchyroll autorice a una aplicación independiente a obtener el manifiesto y solicitar licencias. Si Crunchyroll concede una API/partner playback, la prueba puede continuar implementando solo el flujo que documenten.

## Fuentes

- [Condiciones de servicio de Crunchyroll (ES)](https://www.crunchyroll.com/es-es/tos/)
- [Shaka Player: configuración DRM](https://github.com/shaka-project/shaka-player/blob/main/docs/tutorials/drm-config.md)
- [Google Widevine: Shaka Player](https://developers.google.com/widevine/open-source/shaka-player)
- [Enhance Crunchyroll (repositorio archivado)](https://github.com/crunchy-labs/enhance-crunchyroll)
- [Crunchy Labs (proyectos comunitarios y estado)](https://github.com/crunchy-labs)



- [Addon comunitario actual para Kodi](https://github.com/smirgol/plugin.video.crunchyroll)
- [Repositorio original de Kodi, archivado](https://github.com/MrKrabat/plugin.video.crunchyroll)
- [Asset `dig-the-uke` listado por Shaka para Widevine](https://app.unpkg.com/shaka-player%402.4.0/files/demo/common/assets.js)

## Investigación adicional: visionado conjunto (actualizado 2026-11-29)

### Opción oficial hallada: Crunchyroll SharePlay

La ayuda de Crunchyroll describe SharePlay con FaceTime y lo lista con controles sincronizados (play/pausa, saltar episodio y avanzar/retroceder 10 segundos). Todos los participantes necesitan Premium y la app de Crunchyroll. La compatibilidad publicada incluye iPhone/iPad con iOS 15.1+, Apple TV 4K de 2.ª generación o posterior con tvOS 15.1+, y Apple Vision Pro en EE.UU.; Crunchyroll indica disponibilidad internacional en iOS y Apple TV, sujeta a licencias regionales del título.

**Esto no es un único reproductor compartido:** cada participante reproduce el título en su propio dispositivo/app durante una sesión coordinada de FaceTime. No integra Crunchyroll en una web externa ni comparte credenciales. Para dos personas con dispositivos Apple, es el camino oficial más cercano a la experiencia solicitada.

### Implicaciones para una web con un único reproductor

Un servicio web que obtuviera un único flujo y lo distribuyera a ambos espectadores sería una retransmisión del contenido. Las condiciones de Crunchyroll prohíben integrar o retransmitir contenido en otra aplicación sin autorización. Tener dos cuentas legítimas no equivale a tener permiso para redistribuir un único stream. Una sala externa que sincronice dos reproductores oficiales evita retransmitir el video, pero no sería un reproductor único y su control automatizado del sitio no está documentado como una integración autorizada.

No encontré una API pública ni documentación de partner para que una web third-party inicie sesiones de playback y emita licencias. El camino de producto con un player embebido requeriría un acuerdo escrito con Crunchyroll y su soporte de playback; SharePlay demuestra que la propia plataforma sí admite watch-together bajo sus apps y términos.

### Otras propuestas revisadas

- Guías y extensiones comunitarias anuncian salas de Crunchyroll sincronizadas en las que cada persona inicia sesión en su propia pestaña. No son canales oficiales; no validé el código ni la seguridad de extensiones de terceros y no las uso para sustituir el flujo de licencia oficial.
- Prime Video Watch Party no es una alternativa vigente: la respuesta de soporte en el foro oficial de Amazon dice que dejó de estar disponible el 2 de abril de 2024.
- Compartir un único escritorio/pantalla no crea un reproductor autorizado para dos usuarios y puede producir pantalla negra por DRM; no propongo sortear HDCP/DRM ni capturar el video.

## Opciones según el objetivo

| Objetivo | Camino posible hoy | Diferencia frente a “un reproductor web” |
| --- | --- | --- |
| Ver sincronizados con soporte oficial | Crunchyroll SharePlay + FaceTime, dispositivos Apple compatibles, Premium para todos | Cada usuario reproduce en su app; no hay sala web independiente. |
| Mantener la web propia como sala/chat | La sala puede coordinar el tiempo y abrir Crunchyroll oficial en ambos dispositivos, pero sin controlar el stream | Son dos reproducciones oficiales, no una sola. La automatización necesitaría revisión de autorización. |
| Un solo stream servido a ambos desde la web propia | Solo con autorización/contrato y mecanismo de playback concedido por Crunchyroll | Técnicamente Shaka puede servir de cliente DRM, pero no hay material/API autorizada para verificar el caso Crunchyroll. |

Fuentes adicionales:

- [Ayuda oficial de Crunchyroll: SharePlay](https://help.crunchyroll.com/hc/en-us/articles/20365134443668-Crunchyroll-Shareplay)
- [Anuncio oficial de Crunchyroll sobre SharePlay](https://www.crunchyroll.com/th/news/latest/2022/2/28/crunchyroll-ios-app-lets-you-watch-together-with-shareplay-support)
- [Foro oficial de Amazon: Watch Party ya no disponible](https://www.amazonforum.com/s/question/0D56Q0000DlvfZvSQI/watch-party)

## Pruebas adicionales ejecutadas (2026-11-29)

| Prueba | Resultado real | Qué permite concluir |
| --- | --- | --- |
| GET de `https://www.crunchyroll.com/` con `curl.exe` | HTTP 200; la respuesta de portada no incluyó `X-Frame-Options` ni una cabecera CSP | No se observa un bloqueo de framing en la portada pública. Esto no prueba una URL de episodio/player ni la política que puedan tener sus recursos internos. Una llamada `Invoke-WebRequest` desde PowerShell devolvió 403 en este entorno; el mismo GET con `curl.exe` obtuvo 200. |
| Cargar Crunchyroll en `iframe` desde `http://localhost:8080` en el navegador | **Éxito para la portada:** el frame mostró la web de Crunchyroll con navegación y consentimiento de cookies; el árbol accesible del navegador reconoció contenido Crunchyroll dentro del frame. No inicié sesión ni acepté cookies. | El navegador no bloqueó el origen local al enmarcar la portada. No es prueba de que una página de episodio, el reproductor o el CDM funcionen en un frame. Tampoco autoriza el embedding: los términos de Crunchyroll prohíben integrar contenido en otra aplicación sin permiso. |
| `OPTIONS` actual a `/license/v1/license/widevine`, con `Origin: http://localhost:8080`, `Access-Control-Request-Method: POST` y `Access-Control-Request-Headers: authorization,content-type` | **HTTP 204.** `Access-Control-Allow-Origin: http://localhost:8080`; credenciales `true`; métodos `GET, OPTIONS, POST`; cabeceras permitidas incluyen `authorization`, `content-type` y cabeceras `x-cr-*`; `Vary: Origin`. | Confirma el preflight para la pareja origen/método/cabeceras probada. No confirma autenticación, respuesta a POST, autorización de contenido, challenge Widevine, emisión de licencia, manifiesto ni segmentos. No envié POST ni challenge. |
| Ruta real de episodio/reproductor incrustada | No probada | La prueba positiva de portada no permite afirmar que el reproductor funcione en iframe ni que la sesión/cookies de Crunchyroll estén disponibles ahí. |

Por tanto, a nivel de navegador la portada es enmarcable y el preflight de licencia es favorable para `localhost:8080`. La prueba de reproducción sigue siendo únicamente el vector público Widevine de Shaka. La siguiente prueba legítima del reproductor específico requiere una URL de episodio de una integración autorizada o documentación/permiso de Crunchyroll; no se debe extrapolar desde el homepage ni desde el preflight.

## Prueba del episodio real tras la devolución de control (2026-11-29)

Artefacto: `episode-check.html`. URL pública usada: `https://www.crunchyroll.com/es/watch/GN7UD1427/maomao`, obtenida del enlace visible al primer episodio en la ficha oficial de la serie. El iframe delega `encrypted-media`, `fullscreen`, `autoplay` y `picture-in-picture` mediante su atributo `allow`; no se cambiaron políticas del navegador ni del servidor remoto.

- **Control fuera del iframe:** la página del episodio abrió correctamente y mostró “E1 - Maomao”, “Acceder” y “Míralo ya con Premium”. El aviso de términos anterior ya no apareció. No había sesión autenticada visible.
- **Misma URL dentro de localhost:** el navegador integrado mostró un documento de error del subframe con “www.crunchyroll.com rechazó la conexión”. No llegó a la reproducción.
- **Cabeceras de la URL exacta:** GET con curl devolvió `HTTP/1.1 200 OK` y `x-frame-options: DENY`. Se guardaron únicamente cabeceras seleccionadas, sin cookies ni tokens, en `episode-headers.txt`. Hora de la respuesta: 30/11/2026 02:58:52 UTC, equivalente a 29/11/2026 23:58:52 en Montevideo.
- **Diagnóstico:** existe un impedimento de framing observado para la ruta de episodio; es distinto del preflight CORS del endpoint Widevine. El éxito de la portada en iframe no se extiende a este episodio. Autenticarse permitiría probar la reproducción oficial, pero no elimina la política DENY observada en esta respuesta. No se probó si una respuesta autenticada cambia esa política.
- **Estado:** no se consiguió reproducir un episodio de Crunchyroll en la página externa. No se han probado manifiestos ni licencias de Crunchyroll en Shaka.

Corrección del registro anterior: se usó el navegador integrado de Codex, no una ventana nativa de Firefox. El estado visual “pausa” por sí solo no prueba que se hayan decodificado fotogramas ni que haya avanzado la reproducción; se han corregido las filas correspondientes.

## Comparación tras iniciar sesión Premium (2026-11-30)

El usuario completó el acceso directamente en el dominio oficial. Se usó la misma sesión del navegador integrado de Codex para las dos pruebas; no se exportaron cookies, contraseñas ni tokens.

| Contexto | Evidencia | Resultado |
| --- | --- | --- |
| Episodio oficial como página principal | Reproductor visible, `currentTime` avanzó de 0.177753 a 8.428816 segundos; `paused=false`, `readyState=4`, `videoWidth=1920`, `videoHeight=1080`, `video.error=null`. Después se pulsó Pausa y la interfaz mostró 0:08. | Reproducción oficial verificada con sesión. |
| Mismo episodio como iframe en `http://localhost:8080/episode-check.html` | Se abrió después del login en el mismo navegador. El subframe mostró `chrome-error://chromewebdata/` y “www.crunchyroll.com rechazó la conexión”. | El iframe continúa rechazado pese a que la reproducción en la pestaña oficial funciona. |

La respuesta anónima de la ruta exacta ya había mostrado `X-Frame-Options: DENY` (ver `episode-headers.txt`). La prueba nueva es consistente con ese bloqueo. No se capturaron cabeceras autenticadas ni se verificó si las cookies del contexto superior se enviaron en el contexto de terceros: iniciar sesión en una pestaña no garantiza que el iframe reciba esa sesión. No se atribuye el rechazo a una contraseña incorrecta ni a la falta de suscripción: la prueba de control reproduce el episodio.

Estado del objetivo: la reproducción oficial está comprobada; la reproducción de Crunchyroll en la página externa sigue sin lograrse. No se ha probado un flujo de Crunchyroll en Shaka. El iframe estándar del episodio probado no funciona en este entorno, incluso después de iniciar sesión en el navegador. Esto no demuestra que toda integración imaginable sea técnicamente imposible.

## Prueba de adaptación de respuesta JSON con Shaka (2026-11-30)

Para evaluar la técnica de desempaquetar una licencia JSON sin usar el servicio de Crunchyroll, creé `license-format-check.html` con el vector público Widevine `sintel-widevine` y el endpoint de ensayo `wrapped_request_and_response` de Shaka.

| Variante | Resultado observado |
| --- | --- |
| Respuesta JSON sin adaptar | Shaka produjo el error 6008 (`LICENSE_RESPONSE_REJECTED`). Se vio 1 solicitud y 1 respuesta de licencia. |
| Respuesta JSON adaptada con `registerResponseFilter` | Shaka cargó el video, el reloj pasó 6 s, `readyState=4`, resolución 1282×546, 152 fotogramas, 2 solicitudes y 2 respuestas de licencia, 0 errores. La reproducción quedó pausada al terminar la prueba. |

La adaptación de formato es técnicamente posible dentro de Shaka, como describe la [documentación oficial sobre license wrapping](https://shaka-project.github.io/shaka-player/docs/api/tutorial-license-wrapping.html). Esto elimina el formato JSON como obstáculo general si un servidor autorizado devuelve un sobre similar. No demuestra que Crunchyroll devuelva ese formato a este player ni concede acceso a sus licencias.

La implementación vigente del addon comunitario de Kodi confirma diferencias adicionales: pide datos de stream mediante un endpoint de reproducción para dispositivo Android TV, agrega `Authorization`, `x-cr-content-id` y `x-cr-video-token` al pedido de licencia y entrega el MPD a Kodi InputStream Adaptive/Widevine. El mismo código configura `ssl_verify_peer=false` y una capa Cloudflare en el acceso al manifiesto. No trasladé ni ejecuté ese flujo: requiere estudiar/reutilizar endpoints internos, identidad de dispositivo y credenciales de cliente no documentadas; además no es un flujo de integración autorizado/publicado. El repositorio consultado es el snapshot `9c888648f57dd4c8c3a322ceda1979c1a1a97cb4`.

## Prueba de lanzador a una pestaña oficial (2026-11-30)

Artefacto: `launcher-check.html`. La página local tiene un enlace normal (`target=_blank`) al mismo episodio oficial; no contiene player, datos de sesión ni proxy. Desde la página local se abrió la pestaña oficial usando el perfil de navegador donde el usuario ya había iniciado sesión.

| Evidencia | Resultado |
| --- | --- |
| URL de la pestaña nueva | `https://www.crunchyroll.com/es/watch/GN7UD1427/maomao` |
| Sesión | La navegación mostró el menú de usuario autenticado (incluye “Mi Cuenta” y “Desconectar”), sin volver a pedir inicio de sesión. |
| Reproductor | Al abrir, video en `currentTime=9`, `paused=true`, `readyState=4`, 1920×1080 y sin error. Tras pulsar Reproducir, avanzó de 9,0 a 13,1 s en 4 s (`paused=false`); luego se pausó a 24,7 s (`paused=true`). |
| Página local | El enlace abre el episodio directamente en una pestaña nueva. |

**Diagnóstico:** sí es viable que una web propia sirva como lanzador y entregue el episodio al reproductor oficial de Crunchyroll, reutilizando la sesión del propio navegador. Esto conserva el DRM porque el playback continúa dentro del origen y player oficiales. No es reproducción integrada en la página local: no entrega un elemento `<video>` controlable por esa página, no evita `X-Frame-Options: DENY` y no permite sincronizar el estado del player desde la sala web. La prueba no comparte credenciales ni automatiza controles del reproductor.

**Conclusión actualizada:** existe una alternativa funcional para llegar a la reproducción desde una web independiente: un enlace al player oficial. La meta más estricta (un único player Crunchyroll embebido dentro de la web propia, controlado por esa web) sigue sin verificarse y el episodio probado rechaza el iframe incluso con la sesión Premium iniciada. No se intentó modificar/proxyar la respuesta del sitio ni neutralizar su política de framing. Para el player integrado siguen haciendo falta un mecanismo autorizado de playback y permiso de Crunchyroll; para la alternativa de pestaña, la prueba local fue exitosa.


## Integraciones de watch party revisadas por código (2026-11-30)

En esta revisión busqué proyectos vigentes además del addon Kodi y las páginas de documentación. El código descargado solo se leyó; no se instaló ni ejecutó ninguna extensión de terceros.

| Candidato | Evidencia consultada | Diagnóstico práctico |
| --- | --- | --- |
| Abode 0.6.1 | Snapshot GitHub `b3ba81479635d86b9a7aa3f58677da0aacb74eec` (2026-08-19). `crunchyroll.ts` identifica el episodio por URL y controla `HTMLVideoElement.currentTime`/`playbackRate`; el manifest instala content scripts en todos los frames de `*.crunchyroll.com`, incluido `static.crunchyroll.com`, donde vive Vilos. Su landing aclara que cada persona reproduce con su propia suscripción y el relay solo coordina posiciones. | Es el candidato más cercano para co-visionado sin transportar video. No integra el player en una página web independiente. Aunque un comentario del adapter afirma que las capacidades se probaron en una sesión real, su checklist de prueba en vivo mantiene vacía la columna Crunchyroll; no encontré un resultado reproducible del autor que confirme la ruta real actual. No lo instalé. |
| Watch Party Sync 0.2.0 | README y roadmap del repositorio `guilhermeeng99/watch-party-sync`. | El proyecto dice expresamente que el conector de Crunchyroll está “in progress” y que falta validación en páginas reales; no es una prueba funcional de Crunchyroll todavía. El modelo es una extensión que coordina el player oficial local de cada persona. |
| Roll Together | Repositorio `samuraiexx/roll_together`; 171 commits y nota de retiro del mantenedor. | Es un antecedente real de sincronización entre navegadores, pero el autor declara que dejó de mantenerlo debido a los cambios del player y de Manifest V3. No sirve como base de vigencia sin probar y actualizar. |
| Crunchyroll WatchParty en Chrome Web Store | Ficha visible: versión 1.0.0, actualizada 4 de mayo de 2026, sin valoraciones; indica servidor relay requerido y sincronización de pausa/reproducción/búsqueda. | La ficha demuestra que se distribuye una extensión con esa propuesta; no prueba que funcione con el episodio/sesión de esta POC ni que inserte el player en otra web. No la instalé. |

### Implicación para el objetivo de un solo player

Estos proyectos añaden código nuevo alrededor del navegador y confirman una estrategia distinta: mantener el reproductor oficial en cada sesión, y sincronizar solo comandos/tiempo. El adapter de Abode incluso requiere acceso de extensión a `crunchyroll.com` y al frame del player, pero ese permiso especial no se traslada a JavaScript de una página web normal ni convierte el iframe bloqueado en un embed permitido. Ninguno de los candidatos convierte una cuenta/flujo en un player transportable a una web propia.

Por tanto, este hallazgo no cambia el resultado de la POC de un único player embebido. Es una alternativa técnica de control para dos players oficiales. La prueba real de Crunchyroll dentro de Shaka o de un player propio seguiría requiriendo acceso de playback y licencia que Crunchyroll autorice para integración externa; no se hizo ingeniería inversa de la sesión Widevine ni se intentó cambiar el encabezado de framing.

Fuentes primarias revisadas:

- [Código del adapter Crunchyroll de Abode](https://github.com/bhushan/abode/blob/main/apps/extension/src/content/adapters/crunchyroll.ts)
- [Permisos y scripts de Abode](https://github.com/bhushan/abode/blob/main/apps/extension/manifest.config.ts)
- [Checklist E2E/live de Abode](https://github.com/bhushan/abode/blob/main/apps/extension/e2e/Readme.md)
- [Roadmap de Watch Party Sync](https://github.com/guilhermeeng99/watch-party-sync/blob/main/docs/ROADMAP.md)
- [Ficha de Crunchyroll WatchParty](https://chromewebstore.google.com/detail/crunchyroll-watchparty/lnhehdlidnelgkbegapnkjbfgijaojfd)
- [Aviso de retiro de Roll Together](https://github.com/samuraiexx/roll_together)

## Reanudación: alternativas web sin instalación (2026-11-30)

Preferencia actual confirmada por el usuario: abrir solo la página de la watch party, permitir como máximo iniciar sesión, y no requerir extensiones ni otra instalación. No se instaló Abode en Edge; el usuario rechazó esa instalación. Tampoco se escribieron credenciales en la POC.

| Prueba | Resultado real | Diagnóstico |
| --- | --- | --- |
| `GET https://www.crunchyroll.com/login` sin autenticación | HTTP 302 con redirección a `https://sso.crunchyroll.com/login`, seguida de HTTP 200. En la respuesta observada no aparecieron `X-Frame-Options` ni `Content-Security-Policy`. | La pantalla de SSO se sirve desde un origen distinto al del sitio principal. |
| Pantalla de acceso en un iframe servido desde `http://localhost:8080/auth-frame-check.html` | **Renderizó:** el árbol accesible del frame mostró `sso.crunchyroll.com/es-es/login`, los campos de email y contraseña, enlaces de ayuda/registro y el aviso de consentimiento. No se completó ni envió el formulario. | Se puede presentar el formulario de acceso oficial en una página local; aún no se ha probado que el flujo establezca una sesión utilizable en el player ni que la sesión sobreviva a políticas de cookies de terceros. |
| Player del episodio dentro de la página externa, con cuenta Premium iniciada en la prueba previa | **Rechazado:** el frame del episodio mostró error y la ruta respondió `X-Frame-Options: DENY`. | La pantalla SSO embebida no cambia la política de framing del player. El bloqueo de contenido es independiente de poder mostrar el formulario de acceso. |
| Suite unitaria de Abode, sin instalar la extensión | `pnpm --filter @abode/extension test`: 22 archivos y 268 pruebas pasaron. | Confirma las pruebas unitarias del adapter/proyecto; no prueba una sesión Crunchyroll real, la reproducción ni la sincronización E2E. No se instaló la extensión tras la decisión del usuario. |

### Evidencia externa revisada

El propio artículo técnico de Crunchyroll sobre Velocity describe su reproductor como un componente React integrado en las aplicaciones de Crunchyroll, con lógica propia de seguridad y playback; no ofrece ahí un SDK o guía pública para integrar el player en un sitio de terceros. El documento comunitario de APIs se declara expresamente no oficial, derivado del APK Android y con endpoints mayormente no probados. Bibliotecas comunitarias actuales exponen flujos de OAuth y playback, lo que demuestra que clientes no oficiales han implementado playback fuera del sitio; no equivale a una API pública de integración ni confirma que el flujo sea estable o autorizado para una página web propia. No ejecuté esos flujos ni envié credenciales o tokens a esos clientes.

Fuentes:

- [Crunchyroll: Velocity, su reproductor universal](https://medium.com/crunchyroll/velocity-crunchyrolls-universal-react-player-e70a61b6dfa7)
- [Documentación comunitaria no oficial de APIs de Crunchyroll](https://github.com/Crunchyroll-Plus/crunchyroll-docs)
- [Documentación de login de crunchyroll-rs](https://crunchy-labs.github.io/crunchyroll-rs/crunchyroll_rs/auth/struct.CrunchyrollBuilder.html)
- [Términos de uso de Crunchyroll](https://www.crunchyroll.com/tos) (el resultado de búsqueda de la página de términos indica restricciones a integrar, transmitir, retransmitir o mostrar contenido por frames sin autorización escrita).

### Estado de viabilidad después de las pruebas

- **Acceso web sin instalación:** parcialmente probado. Se puede mostrar SSO oficial en un iframe local sin que la POC toque credenciales.
- **Sesión autenticada dentro de esa POC:** no probada. La prueba requiere que el usuario envíe credenciales directamente a SSO, y aun así queda por verificar almacenamiento de sesión/cookies en contexto de terceros y la ruta posterior al episodio.
- **Un player Crunchyroll dentro de la página local:** no logrado. La ruta exacta del episodio probada rechaza framing, incluso cuando se reproduce en la pestaña oficial autenticada.
- **Shaka/Widevine:** Shaka reproduce el vector público de prueba; no se envió un challenge a Crunchyroll ni se recibió una licencia Crunchyroll. El preflight CORS 204 no prueba por sí solo autenticación, autorización de cuenta, respuesta de licencia ni acceso a segmentos.
- **Alternativa sin extensión:** la sala web podría contener chat/estado y un botón para lanzar el player oficial, pero el reproductor quedaría en Crunchyroll. La automatización/sincronización del player oficial desde la página requiere un puente privilegiado (por ejemplo, extensión) o soporte de Crunchyroll; sin instalación y con el frame bloqueado, no tengo una ruta web pura verificada para controlarlo.

Conclusión de esta ronda: el login embebido es un avance técnico concreto, pero no desbloquea un player embebido. No declaro imposible toda solución futura: un SDK/embed oficial, OAuth público con permisos de playback o cambios del player podrían cambiar el resultado. Con lo comprobado hoy no puedo afirmar que una página web independiente pueda reproducir un título Crunchyroll con solo iniciar sesión; las implementaciones comunitarias prueban que hay clientes alternativos, pero dependen de flujos privados/no oficiales que no se ejecutaron aquí.
### POST real sin autenticación (2026-11-30)

Creé `license-post-check.html` para enviar desde `http://localhost:8080` un `POST` vacío al endpoint Widevine con `credentials: "omit"` y `Content-Type: application/octet-stream`. No se usaron Authorization, cookies ni un challenge Widevine.

| Observación | Resultado |
| --- | --- |
| `fetch()` desde el navegador | `TypeError: Failed to fetch`. |
| Mismo POST con `curl.exe`, cabecera `Origin: http://localhost:8080` | HTTP 401; código de error `x-cr-error-code: 4014`; la respuesta observada no incluía `Access-Control-Allow-Origin`. |
| Preflight OPTIONS medido previamente | HTTP 204 y ACAO para localhost, con POST y Authorization permitidos. |

Esto confirma un impedimento adicional en la ruta anónima: el preflight pasa, pero el POST no autenticado recibe 401 y su respuesta no es legible por JavaScript debido a CORS. **No permite concluir** si una licencia válida, con autorización de cuenta y challenge real, incluiría ACAO o podría completarse. Tampoco se intentó ese pedido: no se contaba con un flujo de playback autorizado ni se enviaron credenciales/challenge.

### Estado de sesión para la prueba autenticada

Al revisar el mismo navegador de prueba en una pestaña oficial de episodio, Crunchyroll mostró la opción `Acceder` y la oferta de Premium; no había sesión autenticada disponible en ese perfil. Por tanto, el POST de licencia autenticado y la prueba de cookies en contexto embebido siguen pendientes. La pantalla SSO pública permanece abierta dentro de la página local para que el usuario pueda introducir allí la cuenta directamente; no se solicita compartir contraseña, código de verificación ni token por chat.

### Resultado tras el intento de acceso del usuario (2026-11-30)

Después de que el usuario intentara iniciar sesión en el iframe, el frame seguía en `sso.crunchyroll.com/es-es/login?return_url=.../authorize` y la forma aparecía vacía, sin error accesible/visible. Abrí una segunda pestaña oficial de Crunchyroll dentro del mismo navegador de prueba: también mostró `Acceder` y `Prueba Premium gratis`, sin sesión autenticada. Por ello, no quedó autenticación persistente en este perfil. La evidencia no permite decidir si el formulario no se envió, si la validación falló o si un problema de cookies de terceros interrumpió el callback; no se recogió información de formulario ni se inspeccionó ningún token.

Para aislar esas causas quedó abierta la página de inicio oficial de SSO en contexto principal, con campos vacíos. La siguiente comprobación requiere que el usuario complete él mismo ese formulario; después se comprobará si el acceso funciona en contexto principal y si el iframe local hereda sesión. Esto es una prueba diagnóstica temporal, no el flujo propuesto para uso normal.

## Pruebas autenticadas y APIs comunitarias (2026-11-30, actualización)

Esta sección reemplaza las notas anteriores que decían que no había sesión iniciada: el usuario inició sesión directamente en la página oficial, y el navegador confirmó una sesión activa en esa pestaña. No exporté cookies, contraseñas, códigos OAuth, tokens de sesión ni datos del perfil. La POC local no recibió credenciales.

| Prueba | Evidencia observada | Diagnóstico |
| --- | --- | --- |
| Reproducción oficial autenticada | El episodio oficial se reprodujo. El reloj avanzó de aproximadamente 0:25 a 1:20 y después se pausó desde el reproductor oficial. | La sesión y la cuenta permiten playback normal en Crunchyroll. |
| El mismo episodio dentro de `episode-check.html` en localhost | El subframe volvió a mostrar `chrome-error://chromewebdata/` y “www.crunchyroll.com rechazó la conexión”. | La sesión iniciada no elimina el bloqueo de framing de la página de episodio. La respuesta anónima observada previamente para esa URL incluía `X-Frame-Options: DENY`. |
| Formulario SSO oficial en iframe local | El frame local volvió a mostrar el formulario de acceso vacío, aunque el dominio oficial tenía una sesión activa en la página superior. | No se propagó una sesión observable al contexto embebido. Esto es consistente con aislamiento de cookies entre contextos, pero no permite identificar por sí solo qué política o paso de retorno causó el resultado. No se introdujeron credenciales en el formulario local. |
| `GET https://www.crunchyroll.com/accounts/v1/me` desde localhost con `credentials: include` | `fetch()` devolvió `TypeError: Failed to fetch`; la respuesta de control sin autenticación fue HTTP 401 y no incluyó ACAO. El cuerpo se canceló sin leerlo. | La página local no puede leer esta API usando las cookies de la sesión del dominio oficial en esta prueba. |
| `POST` vacío a `/license/v1/license/widevine` desde localhost | `fetch()` devolvió `TypeError: Failed to fetch`. Control con curl sin Authorization/cookies/challenge: HTTP 401 (`x-cr-error-code: 4014`) y sin ACAO. | El OPTIONS 204 favorable no se extiende al POST fallido. No se pidió licencia válida ni se envió un challenge Widevine. |
| `OPTIONS` del servicio privado `GET /playback/v3/GN7UD1427/web/chrome/play` desde localhost | HTTP 204; ACAO `http://localhost:8080`; autoriza métodos/cabeceras solicitados. | El preflight permite técnicamente una petición del origen local. |
| GET del mismo servicio de playback, sin credenciales | HTTP 401 y sin ACAO en la respuesta. | CORS/preflight no otorga sesión ni derecho de playback. No se obtuvo manifiesto, token de stream ni metadatos de licencia. |
| `OPTIONS` y POST a los endpoints `/auth/v1/token` y `https://beta-api.crunchyroll.com/auth/v1/token`, sin credenciales | OPTIONS respondió HTTP 200 sin ACAO/ACAM/ACAH; POST vacío respondió HTTP 401 sin ACAO. Una prueba de navegador con un bearer sintético inválido terminó en `TypeError: Failed to fetch` durante el preflight. | La página web local no tiene un camino CORS observado para autenticarse directamente en esas rutas. El bearer usado fue una cadena inválida de prueba, no un secreto. |
| Variantes OAuth anónimas con redirect localhost | El SSO devolvió HTML genérico “Something went wrong” para los redirects locales ensayados; no se envió ni recibió código de autorización. | No se validó un redirect OAuth local utilizable para la web independiente. Las variantes de response type probadas no constituyen un protocolo público confirmado. |

### Vigencia y alcance de la alternativa no oficial

La biblioteca comunitaria `crunchyroll-rs` continúa publicada (versión visible en Docs.rs: 0.19.1) y se declara explícitamente como cliente de una API no documentada, sin afiliación ni autorización de Crunchyroll. Su documentación describe login por OAuth code, refresh token o cookie de navegador `etp_rt`; también avisa que las credenciales Basic de plataforma rotan, que cambia la compatibilidad por plataforma y que Cloudflare puede bloquear solicitudes automatizadas. Su módulo de playback implementa el endpoint privado `/playback/v3/.../play` y modela una URL de manifiesto, token de stream e información DRM Widevine. Eso demuestra que hay clientes comunitarios activos que hablan con partes del servicio privado; no equivale a un SDK web oficial ni demuestra que su sesión o tokens puedan usarse desde un navegador externo.

No probé `login_with_etp_rt`: la propia biblioteca requiere copiar una cookie de sesión desde el navegador, y extraerla no era necesario para diagnosticar la POC web. Tampoco ejecuté el login comunitario con contraseña/OAuth, ni pedí un manifiesto o licencia con la cuenta del usuario. Esa ruta implicaría mover un secreto de sesión a un cliente no oficial, depende de credenciales de plataforma privadas/rotativas y el flujo de OAuth local ya no obtuvo un callback funcional. No incluir cookies, refresh tokens, códigos OAuth ni credenciales de plataforma en el repositorio es una condición expresa de esta POC.

### Resultado técnico actualizado

- **La reproducción Premium funciona** en la página oficial, en la sesión del navegador probada.
- **La integración por iframe del episodio falla** incluso en la misma sesión: el navegador rechaza el frame.
- **La página local no lee las APIs autenticadas** en las pruebas realizadas: las respuestas de error 401 no habilitan CORS; el endpoint de sesión devolvió error de red a `fetch()`.
- **Hay una API privada de playback implementada por clientes comunitarios**, pero su existencia no prueba compatibilidad como página web simple. Requiere autenticación de cliente/sesión y devuelve información DRM; la llamada anónima local fue 401. La ruta OAuth localhost probada no produjo un callback aprovechable.
- **Shaka/Widevine genérico funciona** en la prueba pública; no se realizó playback Crunchyroll en Shaka. No se enviaron challenges reales a Crunchyroll, no se solicitaron licencias válidas, no se extrajeron claves y no se alteró el DRM.

**Conclusión de la prueba local:** con los resultados presentes, no hay una ruta de navegador web independiente verificada que permita abrir solo la watch party, autenticar la cuenta y presentar un reproductor propio de Crunchyroll. Los impedimentos comprobados son separados: framing del episodio, acceso CORS a APIs en respuestas autenticadas/401, y ausencia de un flujo público OAuth local probado. Los clientes no oficiales muestran que existe ingeniería comunitaria de la API privada, por lo que no concluyo que todo cliente técnicamente imaginable sea imposible; no prueban que pueda hacerse sin un componente privilegiado o una ruta de autenticación privada ni que esté autorizada para integrar/transmitir el catálogo. Para avanzar sin ese riesgo técnico y de autorización se necesitaría un embed/SDK o acuerdo de playback de Crunchyroll. No se usó acceso de credenciales copiado del navegador ni se guardaron secretos.

Fuentes técnicas para la revisión comunitaria:

- [README de crunchyroll-rs en Docs.rs](https://docs.rs/crate/crunchyroll-rs/latest/source/README.md)
- [Métodos de autenticación de CrunchyrollBuilder](https://crunchy-labs.github.io/crunchyroll-rs/crunchyroll_rs/auth/struct.CrunchyrollBuilder.html)
- [Implementación comunitaria del modelo de playback y DRM](https://github.com/crunchy-labs/crunchyroll-rs/blob/master/src/media/stream.rs)

## Búsqueda de motores e integraciones alternativas a Shaka (2026-11-30)

Revisé alternativas de reproductor web, clientes de escritorio y addons existentes. Esto amplía las opciones técnicas; no modifica los resultados locales de framing, CORS o autenticación. Las funciones de los proyectos comunitarios se documentan como afirmaciones de sus propios autores y no como pruebas ejecutadas aquí.

| Opción | Plataforma y evidencia | ¿Ayuda al objetivo de reproductor propio en una web? |
| --- | --- | --- |
| **dash.js** | Cliente de referencia DASH; documenta EME/Widevine, URL de licencia, cabeceras propias y niveles de robustez. | Es el reemplazo web más directo para probar si se obtiene un MPD válido. No resuelve sesión Crunchyroll, acceso al endpoint privado ni políticas CORS. Buena alternativa técnica a Shaka, sin ventaja de autorización. |
| **Video.js + VHS + videojs-contrib-eme** | Reproductor web con soporte EME/Widevine, encabezados de licencia y DASH/HLS mediante sus componentes. El plugin se declara en estado “Stable”. | Puede sustituir UI y motor de Shaka; mantiene las mismas dependencias de navegador/EME, manifiesto, autorización de licencia y CORS. No existe una integración de Crunchyroll confirmada por ese proyecto. |
| **hls.js** | Cliente HLS con soporte EME para Widevine/PlayReady/FairPlay en las variantes compatibles. | Alternativa si el servicio devuelve HLS compatible. La implementación de Crunchyroll revisada por la comunidad modela streams DASH/MPD, por lo que HLS.js no es la primera apuesta para el episodio probado; hay que confirmar formato por stream. |
| **Bitmovin Player Web (comercial)** | EME/Widevine, configuración de encabezados y transformación de solicitudes/respuestas de licencia. | Puede ahorrar trabajo de compatibilidad del motor, pero no entrega credenciales, permisos de playback ni una API de Crunchyroll. Requiere evaluar licencia/precio y probar el mismo endpoint autorizado. |
| **Electron con runtime CastLabs Widevine** | El cliente abierto [Crunchyroll For Desktop](https://github.com/Zyhloh/Unofficial-Crunchyroll-For-Desktop) declara playback del catálogo en una build de Electron con Widevine y VMP firmado; requiere instalar la app, cuenta EVS para construir y la firma VMP. Su modo de desarrollo no reproduce DRM según su README. | Evidencia de una ruta de escritorio con DRM que mantiene Crunchyroll como sitio cargado dentro de una app. No es una web independiente ni coloca el video en el sitio de watch party. Puede servir como referencia si se aceptara una app instalada. No instalé ni ejecuté este proyecto. |
| **Addon Crunchyroll para Kodi (smirgol)** | El repositorio [smirgol/plugin.video.crunchyroll](https://github.com/smirgol/plugin.video.crunchyroll) declara activación de cuenta por código/QR, playback Premium, perfiles y estadísticas sincronizadas. El historial visible llega a octubre de 2026 y la documentación recomienda Kodi actual. Kodi InputStream Adaptive admite DASH/HLS y Widevine cuando hay un CDM disponible. | Es el candidato comunitario más fuerte para afirmar que la API privada puede sostener un cliente no oficial de reproducción en una app separada. Requiere Kodi y no es un motor embebible para una página web. README e historial son evidencia del proyecto; no lo ejecuté con tu cuenta. |
| **Kodi InputStream Adaptive por sí solo** | Módulo Kodi para DASH/HLS y DRM, incluido Widevine en plataformas compatibles con CDM instalado. | Es backend de reproducción para Kodi, no una librería web. Sirve para estudiar la integración comunitaria, no para eliminar la dependencia de app. |
| **Abode / sincronización de players oficiales** | Su adapter controla el player oficial desde una extensión. En este proyecto solo pasó su suite unitaria (22 archivos, 268 pruebas); el usuario rechazó instalar la extensión y no se verificó E2E autenticado. | Evita construir el player/flujo DRM, pero cada participante usa su player oficial y hace falta una extensión. No cumple el requisito de una sola web sin instalación. |
| **SharePlay oficial** | Sincronización oficial entre usuarios en apps/dispositivos Apple compatibles, con las condiciones indicadas por Crunchyroll. | Opción autorizada de watch party; cada participante ve en la app oficial y no en un reproductor propio. |

### Diferencia práctica entre los motores web

Cambiar Shaka por dash.js, Video.js o Bitmovin podría resolver un bug específico del parser DASH, un formato de challenge o la adaptación de una respuesta de licencia. No puede quitar `X-Frame-Options: DENY`, iniciar sesión por el usuario ni convertir un 401 sin ACAO en una respuesta utilizable. Si el backend privado devuelve un MPD y la licencia autoriza a ese CDM, cualquiera de los motores EME compatibles podría ser candidato; el proveedor de licencia decide si acepta el contexto/dispositivo. Es una inferencia del soporte EME documentado y de los resultados observados, no una prueba de playback Crunchyroll con esos motores.

El camino de trabajo web más sensato, si se continúa la POC de reproductor propio, es mantener Shaka como primera opción porque ya se verificó su vector Widevine y el manejo de respuesta JSON, y probar dash.js como comparación real para DASH. Video.js/Bitmovin serían una tercera comparación si dash.js/EME da errores de interoperabilidad. Ninguna prueba debe interpretar una licencia aceptada en un motor alternativo como autorización para compartir el stream entre dos cuentas; autenticación y derecho de playback siguen siendo independientes.

### Opciones ordenadas por cercanía al objetivo

1. **Web sin instalación, player propio:** técnicamente plausible pero no demostrado. Requiere obtener un flujo de playback de Crunchyroll autenticado, conservar las verificaciones Widevine y encontrar una forma de manejar API/licencia que el navegador permita. Los motores alternativos no reducen esos requisitos.
2. **App instalada, mantener el player oficial dentro de una ventana:** el proyecto Electron con CastLabs es una ruta publicada. Necesita distribución/instalación y VMP firmado; no da un player de Crunchyroll embebido en la web de la party.
3. **App instalada, player nativo comunitario:** Kodi + addon es una ruta publicada con device activation, Premium y playback según el proyecto; también requiere instalación y su propia interfaz.
4. **Sin app propia, sincronizar reproducción oficial:** SharePlay en el ecosistema soportado; fuera de él, las extensiones tipo Abode coordinan players oficiales, con instalación.

### Alcance y siguiente comprobación técnica

Esta búsqueda confirma más opciones que Shaka, pero no una alternativa mágica que quite las restricciones específicas de Crunchyroll. A nivel de reproductor web, dash.js es el siguiente motor con mayor valor de prueba; a nivel de integración real vigente, Kodi es el hallazgo comunitario más concreto; a nivel de DRM en una aplicación desktop, CastLabs/Electron es el hallazgo más directo. Los tres caminos requieren resolver autenticación y playback por separado y no convierten al sitio de Crunchyroll en un iframe permitido. No ejecuté instalaciones de Kodi/CastLabs ni envié solicitudes de playback autenticadas.

Fuentes consultadas:

- [dash.js: DRM y Widevine](https://github.com/Dash-Industry-Forum/dash.js/blob/development/docs/site/pages/usage/drm.md)
- [Video.js EME](https://github.com/videojs/videojs-contrib-eme)
- [Video.js HTTP Streaming (HLS/DASH)](https://github.com/videojs/http-streaming)
- [hls.js: EME y DRM](https://github.com/video-dev/hls.js)
- [Bitmovin: DRM protegido y transformaciones de licencia](https://developer.bitmovin.com/playback/docs/drm-protected-playback)
- [CastLabs: Widevine y VMP](https://castlabs.com/security/widevine-certification/)
- [Kodi InputStream Adaptive](https://github.com/xbmc/inputstream.adaptive)
- [Addon comunitario de Crunchyroll para Kodi](https://github.com/smirgol/plugin.video.crunchyroll)
- [Cliente desktop comunitario con Electron/CastLabs](https://github.com/Zyhloh/Unofficial-Crunchyroll-For-Desktop)

## Pruebas locales comparativas de motores web (2026-11-30)

Para no limitar la POC a Shaka, probé dash.js, Video.js con `videojs-contrib-eme` y hls.js en el navegador integrado, desde las páginas locales servidas por `http://localhost:8080`. Los tres utilizaron únicamente vectores públicos de demostración Widevine y el endpoint de ensayo de Shaka. No se conectaron a Crunchyroll ni se usaron credenciales. Las tres pruebas pausaron automáticamente cerca de los 6 segundos.

| Motor | Vector | Resultado observado | Diagnóstico |
| --- | --- | --- | --- |
| dash.js 5.3.0 | Sintel Widevine DASH (`sintel-widevine/dash.mpd`) | Playback llegó a 6.048 s; `paused=true`, `readyState=4`, 1024×436 y 149 fotogramas. El estado confirmó manifiesto cargado y playback Widevine iniciado. | Funciona con DASH+Widevine en este navegador. |
| Video.js 8.24.2 + `videojs-contrib-eme` 5.5.2 | Mismo Sintel Widevine DASH | Playback llegó a 6.052 s; `paused=true`, `readyState=4`, 640×273 y 108 fotogramas. El estado confirmó playback iniciado. | Funciona con DASH+EME/Widevine en este navegador. |
| hls.js 1.7.4 | Angel One Widevine HLS (`angel-one-widevine-hls/hls.m3u8`) | Playback llegó a 6.049 s; `paused=true`, `readyState=4`, 192×144 y 156 fotogramas. El estado confirmó que se alcanzó el límite de pausa. | Funciona con HLS+EME/Widevine en este navegador. El vector público usado tiene resolución baja. |
| Shaka 5.3.6 | Sintel Widevine DASH con respuesta JSON de ensayo adaptada, en prueba previa | Llegó a 6 s, `readyState=4`, 1282×546, 152 fotogramas, 2 solicitudes/respuestas de licencia y 0 errores. | También funciona; está verificado en la POC previa. |

Esto **descarta que Shaka sea un requisito técnico exclusivo** para playback Widevine en el navegador. También confirma que hay motores alternativos para DASH y HLS. No demuestra acceso a Crunchyroll: todos los motores consumieron un manifiesto de demostración y una licencia de ensayo; ninguno obtuvo playback, manifiesto o licencia de Crunchyroll.

Corrección de la nota inmediatamente anterior: entonces no había encontrado un manifiesto HLS Widevine para hls.js. Posteriormente se localizó el vector público `angel-one-widevine-hls/hls.m3u8` en el catálogo de assets de Shaka y la prueba de hls.js sí pasó.

Quedan para investigación web sin instalación: probar un flujo autenticado de playback Crunchyroll con cada motor solo después de contar con el manifiesto y la autorización de licencia; comprobar si un backend de la aplicación puede hacer de puente CORS/autenticación manteniendo EME/Widevine en el navegador; y revisar otros motores comerciales si se necesita soporte/compatibilidad del proveedor. La sustitución de motor no elimina X-Frame-Options ni consigue credenciales o permisos de playback.

Artefactos locales (servidos temporalmente en `localhost:8080`; no contienen credenciales):

- `outputs/player-alternatives.html`
- `outputs/dashjs-widevine-check.html`
- `outputs/videojs-eme-widevine-check.html`
- `outputs/hlsjs-widevine-check.html`

Fuente del vector HLS localizado: [assets públicos Widevine/HLS de Shaka](https://storage.googleapis.com/shaka-demo-assets/angel-one-widevine-hls/hls.m3u8). Fuente general de EME/DRM hls.js: [repositorio hls.js](https://github.com/video-dev/hls.js).

## Ronda adicional web-only: autenticación de dispositivo e iframe Vilos (2026-11-30)

Se inspeccionó el flujo de autenticación por código que implementa el addon comunitario `smirgol/plugin.video.crunchyroll`, sin ejecutarlo ni usar sus secretos de plataforma. El código solicita y sondea el código desde un cliente HTTP nativo y usa un identificador Basic de plataforma Android TV. Esto evita las restricciones CORS del navegador por arquitectura; no es un flujo web público con el que una página pueda iniciar sesión sin obtener autorización de cliente. No reutilicé ese identificador ni pedí/guardé tokens.

| Prueba | Evidencia observada | Diagnóstico |
| --- | --- | --- |
| Preflight `OPTIONS` desde curl a `/auth/v1/device/code`, `/auth/v1/device/token`, `/auth/v1/token` y el endpoint privado de playback, con `Origin: http://localhost:8080` | Cloudflare respondió HTTP 403 con `Cf-Mitigated: challenge`; no devolvió encabezados CORS útiles. | La solicitud directa sin contexto de navegador quedó frente a un desafío anti-bot. Esto no determina cómo respondería una solicitud autorizada desde un cliente aprobado. |
| Fetches desde localhost a los tres endpoints de autenticación, usando solo Authorization ficticia y un código inválido | Los tres terminaron en `TypeError: Failed to fetch`; no se obtuvo estado HTTP legible por JavaScript. | El flujo de autenticación por dispositivo no se pudo completar desde una página web normal. La respuesta concreta queda oculta por la política de origen o el desafío de red. |
| GET de playback desde localhost, con `credentials: include` pero sin Authorization | `fetch()` terminó en `TypeError: Failed to fetch`; no se expusieron en la página URLs de manifiesto ni valores de respuesta. | Las cookies del navegador no dieron una respuesta utilizable cross-origin. Esta prueba no sustituye el GET con access token aprobado ni prueba un manifiesto/licencia válidos. |
| Carga directa en iframe de `https://static.crunchyroll.com/vilos-v2/web/vilos/player.html` | El iframe mostró “Failed to contact the origin”; `curl -I` al mismo URL devolvió HTTP 502 de CloudFront. | El player Vilos antiguo no entregó un reproductor utilizable al cargarlo aislado. Debido al 502 no se pudo evaluar de forma concluyente su política `frame-ancestors`. |
| Proyecto Hunchyroll que documenta ese iframe Vilos | Su README indica que la página oficial pide playback a `/playback/v3/{id}/web/chrome/play`, que el iframe del player está aislado del documento padre y que su extensión modifica/redirige el bundle para exponer el worker. | Confirma una vía de extensión que modifica el reproductor oficial; requiere instalación y cambios al bundle, por lo que no satisface la condición de web sin instalaciones. No se aplicó esa modificación. |

La cuenta que se había visto autenticada en una pestaña de Crunchyroll no apareció autenticada en las pestañas nuevas usadas en esta ronda. No se copiaron tokens ni cookies. El sandbox de evaluación de páginas de CUA tampoco expone `fetch` ni `localStorage`; por eso no pude ejecutar desde la sesión el GET con access token que el usuario había aprobado. La autorización no se amplió a extraer o imprimir el secreto ni a trasladarlo a otra herramienta.

Fuente comunitaria para el reproductor aislado y su arquitectura: [Hunchyroll, README y explicación técnica](https://github.com/shiroi-usagi/hunchyroll). Fuente del flujo de autenticación por dispositivo: [addon Crunchyroll para Kodi, repositorio](https://github.com/smirgol/plugin.video.crunchyroll).

### Diagnóstico incremental

Los motores web alternativos ya probados sí decodifican vectores genéricos Widevine, así que el cuello de botella no es Shaka. La alternativa de cargar la página del episodio en iframe falla por la política de framing verificada anteriormente. La alternativa del iframe Vilos aislado devolvió 502 en esta ronda. La ruta comunitaria que sí declara playback Premium, el addon de Kodi, depende de un cliente local con autenticación privada; no aporta una ruta que una página sin instalación pueda llamar. En la web independiente siguen sin comprobarse un flujo de autenticación de navegador, manifiesto Crunchyroll y licencia Widevine real; no se enviaron solicitudes de licencia ni challenges DRM.

Nuevo artefacto local: `outputs/vilos-frame-check.html`. La página de comprobación de CORS usa valores sintéticos inválidos en endpoints de autenticación. Un GET de playback sí permitió al navegador adjuntar automáticamente cookies propias del sitio mediante `credentials: include`; la página no las leyó ni mostró, y la respuesta no fue accesible por JavaScript.

Al terminar la ronda, la pestaña original fue restaurada a `/es/discover`; el estado visible ya no mostraba la sesión autenticada. El servidor de prueba local de `localhost:8080` quedó detenido.

## Prueba de concepto del límite entre orígenes y EME (2026-11-30)

Para aislar el problema conceptual, armé dos orígenes locales distintos (`127.0.0.1:8080` para la sala y `localhost:8081` para un frame que simula el reproductor). El frame permitió EME con `allow="encrypted-media"`, sin pedir licencia ni cargar video. La página padre intentó leer el DOM del frame y fue rechazada; pudo mandarle una orden `postMessage` y recibir posición 42 solo cuando el frame implementaba voluntariamente un listener. Un segundo frame que no cooperaba no respondió.

| Prueba de navegador | Resultado observado | Qué demuestra |
| --- | --- | --- |
| Solicitar `com.widevine.alpha` dentro del frame cross-origin con permiso `encrypted-media` | “Widevine EME disponible” | Un player alojado en otro origen puede usar EME dentro de su propio frame si el navegador lo permite. No se solicitó licencia, no se obtuvo contenido y el resultado no demuestra autorización de Crunchyroll. |
| Padre lee `iframe.contentDocument.body` | `TypeError`; acceso al DOM del frame bloqueado | La página que contiene el frame no puede inspeccionar directamente el reproductor de otro origen. |
| Padre manda `{action: "seek", seconds: 42}` por `postMessage` | El frame cooperativo respondió con posición 42 | Un player de tercero podría controlarse desde la web sin extensión si su propio frame documentara y atendiera una API de mensajes. |
| Mismo mensaje al frame silencioso | Sin respuesta | Mandar `postMessage` no confiere control: el contenido remoto debe exponer explícitamente una interfaz cooperativa. |
| POST de licencia vacío con `application/octet-stream`, `text/plain` y `application/x-www-form-urlencoded`, Origin localhost y sin credenciales | Los tres llegaron al servidor y recibieron HTTP 401, `x-cr-error-code: 4014`, sin ACAO. Los dos tipos “simples” no necesitaron preflight. | Cambiar a una solicitud CORS simple evita el preflight, pero no evita autorización ni hace legible una respuesta sin ACAO. No se envió challenge DRM. |

### Lo que cambia en el diagnóstico

Esto descarta una hipótesis demasiado amplia: **Widevine no exige por sí mismo que la página que contiene el reproductor sea del mismo origen**. El browser puede permitir EME dentro de un subframe y un sitio puede coordinarlo mediante `postMessage`. El cuello de botella específico es que el proveedor debe permitir que su player se enmarque, darle permiso EME, y ofrecer una interfaz que el contenedor pueda invocar; la app externa además necesita acceso autorizado a playback y licencias. En las pruebas previas Crunchyroll rechazó el frame del episodio y el iframe directo de Vilos falló con 502. La prueba local no modifica ninguno de esos hechos; sí identifica una arquitectura técnica web-only que funcionaría si el player de tercero cooperara.

Nuevo artefacto experimental: `outputs/cross-origin-boundary-check.html`, con sus frames de prueba `outputs/cross-origin-player-sim.html` y `outputs/cross-origin-silent-sim.html`. Se sirvieron localmente en puertos 8080 y 8081 durante la prueba y luego se cerraron.

## Player EME cross-origin controlado desde una sala web (2026-11-30)

Profundicé el laboratorio anterior y sustituí el frame simulado por un reproductor Shaka real alojado en `localhost:8081`, mientras la página de la sala corre en `127.0.0.1:8080`. El iframe permite `encrypted-media` y expone únicamente comandos `play`, `pause` y `seek` mediante `postMessage`. Shaka cargó el manifiesto DASH Widevine público de Sintel y recibió la licencia de prueba de Shaka; no hubo conexión a Crunchyroll ni se usó ninguna cuenta.

| Control de la sala | Resultado observado |
| --- | --- |
| Cargar vector desde el botón del reproductor | El video informó 640×272 y `readyState=4` después de iniciar. |
| Play desde el padre | El tiempo avanzó hasta 6.06 s; `paused=false`, `readyState=4`, 640×272. |
| Seek a 10 s y luego Pause desde el padre | Estado final: 11.18 s, `paused=true`, `readyState=4`, 640×272. |

Esto confirma con playback EME real que **una página web puede alojar un único reproductor DRM de otro origen y controlarlo sin extensión**, si ese reproductor permite el iframe, recibe permiso EME y ofrece una API cooperativa. Por tanto, la limitación no es “DRM + cross-origin = imposible”; el requisito que falta para Crunchyroll es poder cargar su player en el frame y controlarlo sin modificar su código. La prueba de episodio dio `X-Frame-Options: DENY`, y la ruta directa Vilos probada devolvió 502; ninguna de ellas se resolvió con este experimento local.

Artefactos de esta prueba funcional: `outputs/cross-origin-shaka-room.html` (sala/controles) y `outputs/cross-origin-shaka-player.html` (player DRM cooperativo). Al acabar el ensayo se detuvieron los servidores locales de ambos orígenes.

También inspeccioné el mecanismo concreto de Abode 0.6.1 en `work/abode-reference/apps/extension/manifest.config.ts`, `src/content/video/frame-role.ts` y `src/content/video/bridge.ts`: declara acceso al host de Crunchyroll, ejecuta content scripts con `all_frames: true` y pone un content script dentro del frame Vilos. Los scripts cooperan por `postMessage`: el hijo ve su elemento `<video>` y el padre mantiene la sala. Esto no es un protocolo que la web pueda activar por sí sola; la extensión es la autoridad que puede inyectar código en ambos orígenes. Esa implementación explica por qué sincronización sí funciona como extensión y por qué el mismo puente no se puede replicar desde una página local sin que el frame de Crunchyroll coopere.

## Verificación con sesión activa y prueba de incrustación del episodio (2026-11-30)

En el navegador integrado había una sesión Crunchyroll abierta. Abrí el episodio GN7UD1427 y pulsé el control oficial Reproducir. El episodio arrancó: el contador avanzó hasta 1:17, el elemento de video expuso `readyState=4` y resolución 1920×1080, y la captura mostró el fotograma del episodio. Luego pausé la reproducción. Esto confirma que en esa sesión funcionó el flujo oficial completo de autenticación, playback, manifiesto, DRM/licencia y decodificación dentro del reproductor de Crunchyroll; la observación no expuso ni copió credenciales, manifiesto, challenge o licencia.

Después serví `outputs/iframe-watch-check.html` desde `localhost:8080`. El HTML incluyó el mismo episodio oficial como iframe, con `allow="autoplay; encrypted-media; fullscreen"`. La página externa cargó, pero el frame del episodio quedó en `about:blank` y su área visual mostró el icono de página no disponible; no llegó a un reproductor que pudiera controlar la sala. Como en la ronda anterior se observó `X-Frame-Options: DENY` para la página de episodio, la autorización EME del atributo `allow` no puede resolver el rechazo de framing. La prueba adicional se hizo mientras la sesión oficial estaba activa, aunque el navegador limita cookies en contextos de terceros; el encabezado de framing ya observado identifica una barrera independiente de autenticación.

Intenté ejecutar desde el contexto de evaluación del navegador el GET oficial previamente autorizado a `/playback/v3/GN7UD1427/web/chrome/play`, reduciendo la respuesta a estado HTTP, nombres de campos y longitud. El evaluador aislado no proporciona `fetch` ni `AbortController` (`typeof fetch === "undefined"`), de modo que ese GET no llegó a enviarse desde la página de Crunchyroll. No reutilicé ni extraje token. Esto deja sin probar la llamada de API directa con credenciales de la sesión, aunque sí se comprobó que el reproductor oficial obtuvo lo necesario cuando la propia página lo hizo.

| Capa | Estado en esta ronda | Implicación |
| --- | --- | --- |
| Cuenta/sesión y reproducción oficial | Confirmado, 1080p, tiempo avanzó y se pausó | La cuenta y el contenido funcionan en el reproductor original. |
| Playback y licencia desde una página web externa | No confirmado mediante API: el contexto de prueba no ofrece `fetch`; intentos anteriores desde localhost quedaron ilegibles por CORS/Cloudflare o usaron valores sintéticos inválidos. | El OPTIONS favorable no basta para afirmar que una solicitud real autenticada funcione. |
| EME/Widevine en frame externo | Confirmado con Shaka local y licencia pública de prueba, no Crunchyroll. | El navegador permite EME cross-origin si el frame lo autoriza y coopera. |
| Página/player oficial de Crunchyroll en iframe externo | Falló incluso al probarlo con la sesión de Crunchyroll activa; frame en blanco. | El control `allow="encrypted-media"` no puede superar X-Frame-Options. |
| Control desde la página contenedora | Funciona para el player Shaka cooperativo mediante `postMessage`; no existe puente en el frame oficial bloqueado. | Requiere un reproductor que coopere con el contenedor o una capacidad privilegiada fuera de una web normal. |

Artefacto: `outputs/iframe-watch-check.html`. La página temporal de comprobación se cerró después de observar el resultado. El video oficial quedó pausado.

## POC Shaka con GET autenticado y licencia oficial (2026-11-30)

Para hacer comprobable el paso que faltaba sin leer ni exportar la sesión del sitio, creé `outputs/crunchyroll-shaka-auth-poc.html`. Es una página web local, no una extensión. Acepta un access token en un campo `type=password`, lo elimina del campo al iniciar, lo mantiene solo en memoria, hace un GET a `https://www.crunchyroll.com/playback/v3/GN7UD1427/web/chrome/play` y muestra únicamente estado HTTP, tipo de contenido, nombres de campos y el hostname del manifiesto. No guarda ni escribe tokens, URL firmadas ni respuestas completas. Si obtiene manifiesto y token de video, configura Shaka/Widevine y envía el challenge DRM al endpoint `cr-license-proxy.prd.crunchyrollsvc.com`; solo agrega Authorization a recursos del host `www.crunchyroll.com` y a ese servidor oficial de licencias.

La abrí en el navegador y ejecuté el flujo con el valor sintético `poc-invalid-token`. El código se ejecutó, limpió el campo y realizó la solicitud; terminó en `TypeError: Failed to fetch`. Esto reproduce la limitación observada para una respuesta no autorizada: no permite distinguir por sí solo entre CORS en la respuesta 401, desafío de Cloudflare u otro error de red, y no demuestra qué devolverá el servidor con un token válido. No usé la sesión, no extraje un token y no se envió un challenge Widevine a Crunchyroll en esta prueba.

La página ya está servida temporalmente en `http://localhost:8080/crunchyroll-shaka-auth-poc.html` para que se pueda probar con un token vigente introducido directamente ahí. El siguiente resultado concluyente requiere el token en el campo local: la respuesta resumida indicará si playback devuelve un manifiesto; si lo hace, Shaka intentará cargarlo y solicitar la licencia Widevine. No envíes el token por chat. El archivo no contiene credenciales.

## Evidencia de red aportada desde el navegador oficial (2026-11-30)

La captura del panel Red de Firefox, con filtro `playback`, muestra una petición `GET` al recurso `play?locale=es-ES` con HTTP 200 y una petición posterior a `manifest.mpd` con HTTP 200. También aparece un `DELETE` de limpieza con HTTP 204. El archivo de la ruta está truncado visualmente en la captura, así que no se afirma más detalle del URL a partir de ella. La evidencia confirma que el player oficial crea la sesión de playback y obtiene un manifiesto DASH válido en esa sesión. Aún no se observa la cabecera Authorization, no se dispone de un token utilizable en la POC externa, y no hay evidencia de que el manifiesto o la licencia sean accesibles desde `localhost`.

Siguiente paso de diagnóstico: abrir la fila `GET play?locale=es-ES`, revisar **Cabeceras de la solicitud** y copiar únicamente el valor Bearer al campo de `crunchyroll-shaka-auth-poc.html`. El valor no debe enviarse por chat ni aparecer en una captura. La automatización de este entorno no pudo manejar la ventana Firefox por la política de URL de Windows, por lo que la lectura de esa cabecera requiere una acción manual del usuario.

Ajuste derivado de la captura: el GET oficial visible usa `play?locale=es-ES` y responde 200; la POC ahora añade `?locale=es-ES` al GET `/playback/v3/{id}/web/chrome/play` para igualar la solicitud observada.

## Validación del primer valor pegado en la POC (2026-11-30)

El campo recibió un texto copiado, pero Firefox rechazó construir `RequestInit.headers` antes de abrir la red: `String contains non ISO-8859-1 code point`. Por lo tanto, ese intento no alcanzó Crunchyroll y no es un error de cuenta, CORS ni playback. La UI vació el campo y no mostró el valor.

Actualicé la POC para aceptar tanto el token solo como la línea `Authorization: Bearer …`, quitar las etiquetas `Authorization:`/`Bearer` y validar caracteres antes de enviar. Si el valor contiene Unicode (por ejemplo, texto visual enmascarado o elipsis), la página ahora explica el problema y confirma que no envió solicitud. El campo continúa oculto y el código no imprime el valor.

## Confirmación del formato de Authorization y ajuste de pegado (2026-11-30)

La captura aportada muestra que Firefox presenta la cabecera como `authorization: Bearer …`. La POC ahora acepta el token solo, la línea completa `Authorization: Bearer …` o un valor copiado comenzando justo después del nombre e incluyendo el `:` inicial; retira las etiquetas y el separador antes de validar ASCII. El campo sigue siendo de tipo password y no se registra el valor.

La captura hizo visible un token de acceso real. No lo copié a archivos ni lo repetí; se recomendó no compartir más capturas con esa cabecera y renovar la sesión al terminar la prueba. El error anterior indicó que una cadena con Unicode se rechazó en el navegador antes de enviar la solicitud. Todavía falta que la POC reciba una cadena cruda válida y obtenga respuesta del GET de playback.

## Diagnóstico de `NetworkError` en el GET de playback (2026-11-30)

La nueva captura muestra `TypeError: NetworkError when attempting to fetch resource`, después del error previo de validación de texto. Esto indica que el valor pasó la validación local y que el código intentó el `fetch`; no significa que el servidor haya respondido HTTP 200 ni que la licencia haya sido solicitada.

Repetí desde el entorno local, sin credenciales ni cuerpo:

| Solicitud | Resultado | Interpretación |
| --- | --- | --- |
| OPTIONS de `/playback/v3/GN7UD1427/web/chrome/play?locale=es-ES`, con Origin `http://localhost:8080`, método pedido GET y cabeceras `authorization,accept` | HTTP 204; ACAO `http://localhost:8080`; ACAC `true`; métodos GET y otros; Authorization/Accept permitidos | El preflight del endpoint de playback pasa en esta prueba. |
| GET al mismo endpoint, con Origin localhost y sin Authorization | HTTP 401; el servidor no devolvió ACAO | El navegador no permite que el JS lea esa respuesta 401 y puede presentarla como `NetworkError`. No determina si el GET autenticado tuvo el mismo resultado. |

La combinación reproduce una explicación específica y plausible para la captura: si el GET con el valor introducido recibió un 401 (token caducado/mal copiado, sesión no aceptada para ese endpoint u otro rechazo), la ausencia de ACAO en la respuesta puede ocultar el 401 como error de red. **No queda demostrado** que esa sea la causa de la petición autenticada. El espacio ASCII que sigue a `Bearer` no es un error; el parser lo elimina antes de construir la cabecera. El intento actual no produjo evidencia sobre manifiesto, segmentos o licencia.

Actualicé la UI de `crunchyroll-shaka-auth-poc.html` para nombrar la etapa (GET playback, inicialización Shaka, manifiesto/segmentos o EME/licencia) cuando una operación arroja excepción. El mensaje no contiene el valor de Authorization ni el cuerpo de respuesta. En caso de repetir, un error en la etapa GET sigue sin revelar el status HTTP cuando CORS oculta la respuesta.

## Alternativa de sesión/cookies del navegador

La POC excluía explícitamente las cookies de Crunchyroll (`credentials: omit`). Para probar si el endpoint requiere el contexto de sesión además del Bearer, cambié el GET a `credentials: include`. El navegador solo adjuntará cookies que tenga para los hosts de Crunchyroll; no se envían a localhost ni a terceros. La solicitud mantiene el mismo endpoint, episodio y encabezado Authorization. La prueba aún necesita ejecutarse otra vez en un navegador que tenga la sesión Crunchyroll activa. Si el navegador no comparte esa sesión o el servidor sigue devolviendo una respuesta sin CORS, el resultado puede seguir siendo `NetworkError`; eso se resolverá mirando el estado de la fila GET en Red, sin compartir encabezados.

## Relay de diagnóstico local para aislar CORS (2026-11-30)

Implementé `outputs/crunchyroll_local_relay.py`, un relay opcional ligado únicamente a `127.0.0.1:8082`, con rutas cerradas para playback del episodio de prueba y la licencia Widevine oficial. La POC conserva la petición directa y agrega una casilla opt-in para el relay. El navegador manda el bearer al proceso loopback; el proceso lo reenvía a `www.crunchyroll.com` y responde con el status exacto y campos seguros. Solo si playback da 200, devuelve el JSON necesario en memoria para que la POC encuentre manifiesto/token. Para Widevine, reenvía el challenge opaco a `cr-license-proxy.prd.crunchyrollsvc.com` y devuelve la respuesta opaca; no intenta extraer claves.

Controles implementados: escucha solo en loopback; acepta origen `localhost:8080`/`127.0.0.1:8080`; rutas y hosts upstream fijos; rechaza redirecciones; no registra headers ni cuerpos y no escribe credenciales/requests a disco; respuestas `no-store`. El bearer no aparece en los resultados visibles. Esto es un relay de diagnóstico local, no un proxy público ni un producto desplegable.

Prueba sintética ejecutada desde PowerShell: POST local con `synthetic-invalid-token` al endpoint de relay. Resultado recibido desde upstream: HTTP 401 `application/json`, con campos `error,reason`. El relay pudo ver el status que `fetch` directo ocultó por CORS. No usé ni envié el bearer del usuario en esta prueba. El servidor local permanece activo en `127.0.0.1:8082` para la siguiente ejecución; requiere autorización explícita antes de introducir el token real en el modo relay, pues en ese modo la página lo envía primero al proceso local antes de que este lo reenvíe a Crunchyroll.

Luego probé el recorrido desde la página del navegador (origen `http://localhost:8080`) con otro token sintético: la preflight local respondió 204, el POST llegó al relay y la UI recibió `upstreamStatus=401`, `application/json`, campos `error, reason`. Esto verifica el CORS del relay y el reporte de estado de punta a punta. El token era ficticio; no se ejecutó Shaka ni hubo licencia. Mejoré el relay para extraer, si están presentes, solo identificadores cortos `error`/`reason`/`code` con caracteres de código; excluye mensajes libres y no muestra cuerpos.

Tras activar esa extracción segura, repetí la prueba sintética desde la página. Resultado exacto visible: Crunchyroll devolvió HTTP 401, `error=Unauthorized`, `reason=invalid_token`. Es el resultado esperado para el valor ficticio y demuestra que el relay permite distinguir `invalid_token` del `NetworkError` que CORS ocultaba. La credencial real aún no se ha probado por el relay; por eso todavía no se ha obtenido un manifiesto ni hay intento de licencia.

### Contraste de endpoint alternativo Android TV

El addon comunitario inspeccionado usa `/playback/v2/{episode}/tv/android_tv/play` con `preferred_audio_language` y `force_locale`. Probé ese endpoint directamente con un bearer ficticio y un User-Agent genérico de navegador. Respuesta: HTTP 403, `Cf-Mitigated: challenge`, servidor Cloudflare. No intenté resolver ni sortear el desafío. Esta ruta no es una alternativa web utilizable con las pruebas actuales; la integración comunitaria depende de un cliente local con manejo de Cloudflare.

Una búsqueda posterior encontró un endpoint alternativo distinto en código abierto actualizado: `https://cr-play-service.prd.crunchyrollsvc.com/v3/{id}/tv/android_tv/play?queue=0`. El cliente `crunchyroller` intenta primero la ruta web v3 y, si falta manifiesto, la ruta `cr-play-service` Android TV, autorizando con un token Android si existe o usando el token web como fallback ([código de playback](https://github.com/Vure-sh/crunchyroller/blob/master/crunchyroll/api.py)). Probé la ruta nueva con un bearer ficticio y su User-Agent Android TV: respuesta HTTP 401, `x-cr-error-code: 4012`, JSON; no hubo desafío Cloudflare en esa solicitud. Añadí la ruta como opción en la POC y en el relay, sin reutilizar credenciales del proyecto ni su autenticación.

La respuesta 4012 para un token ficticio solo confirma que se alcanza el endpoint; no prueba si aceptará un token web real. La POC permite elegir Web v3 o Android TV v3; la segunda ruta obliga el relay local por ser otro origen. La licencia Widevine seguirá usando el mismo endpoint oficial y la misma respuesta opaca del CDM.

### Variante Web/Firefox

El código de `crunchyroll-rs` enumera `WebFirefox` como plataforma de playback y genera `/playback/v3/{id}/web/firefox/play` ([implementación comunitaria](https://github.com/crunchy-labs/crunchyroll-rs/blob/master/src/media/stream.rs)). Probé esa ruta con bearer ficticio y User-Agent Firefox: HTTP 401 con `x-cr-error-code: 4012`, sin desafío Cloudflare. A través del relay, la POC recibió `401`, `error=Unauthorized`, `reason=invalid_token`, `x-cr-error-code=4012`. Añadí la variante como selección en la página. Esto prueba que la ruta llega al servicio; no prueba aceptación del token real ni playback.

También probé desde la UI las tres rutas (Web/Chrome v3, Web/Firefox v3 y Android TV v3) reutilizando el mismo token sintético mantenido solo en memoria: todas devolvieron `401`, `Unauthorized`, `invalid_token`; Firefox y Android TV expusieron además `x-cr-error-code: 4012`. La UI mantuvo el token solo para esos reintentos y el botón **Borrar token de memoria** lo limpió, verificado en pantalla. Ninguna de estas ejecuciones con valores ficticios llegó a manifiesto/DRM; la POC queda reiniciada, campo vacío y ruta Web/Chrome por defecto.

### Inspección de la POC abierta en navegador

La página local abierta muestra `Falló la etapa: GET de playback a www.crunchyroll.com` y `TypeError: Failed to fetch`. El control de video permanece vacío. No hay mensajes de error en la consola de esa pestaña. Esto confirma que en ese intento la ejecución se detuvo en el fetch y que Shaka, el manifiesto, EME y la licencia todavía no se ejecutaron. El mensaje del navegador no expone el estado HTTP de esa petición.

## Ejecución real por relay: respuesta recibida, bug de UI corregido

En la última ejecución aportada por el usuario, la página marcó la etapa de GET relay y arrojó `ReferenceError: response is not defined`. El relay había devuelto HTTP local 200, y el flujo de POC retorna antes de ese punto para cualquier `upstreamStatus` distinto de 200. Por el orden del código, esto implica que el upstream Crunchyroll devolvió playback HTTP 200; sin embargo, la UI falló antes de mostrar campos, confirmar si encontró manifiesto/token o cargar Shaka.

Corregí la POC para conservar el `upstreamStatus` en una variable común a ambos modos. La credencial no se guardó. Cargar esta versión nueva limpia la memoria de la página; se necesita repetir el POST local con el mismo Bearer (si sigue vigente) para que la UI ahora muestre el resumen seguro y continúe al manifiesto.

Validé la corrección ejecutando nuevamente Web/Chrome v3 con token sintético. La UI mostró `HTTP 401`, `x-cr-error-code 4012`, `error=Unauthorized`, `reason=invalid_token`, sin excepción de JavaScript; después borré el valor sintético con el control de memoria. Por tanto, la anterior respuesta real 200 no llegó a una verificación visible de campos/manifiesto: falta repetir ahora con la UI reparada.

## Respuesta real de Crunchyroll: límite de sesiones

Tras la corrección, el usuario volvió a ejecutar Web/Firefox v3 por el relay con su bearer. Crunchyroll respondió HTTP 420, `x-cr-error-code: 4201`, `error=TOO_MANY_ACTIVE_STREAMS`. Es una respuesta autenticada de playback: el bloqueo actual es el límite de streams activos, no el formato del bearer ni CORS. La solicitud anterior con ese bearer había alcanzado HTTP 200 (sección anterior) y probablemente dejó una sesión de playback sin liberar al caer la UI.

Para diagnosticarlo sin cerrar sesiones, añadí `POST /sessions` al relay. Reenvía un GET de solo lectura al endpoint de sesiones activas y devuelve únicamente el conteo, el conteo del episodio de prueba cuando el campo existe y nombres de campos; nunca devuelve tokens ni device IDs. Con token sintético, la ruta responde 401/invalid_token como se espera. La prueba real de ese resumen aún está pendiente. No se cierra ni invalida ninguna sesión automáticamente.

La consulta `/sessions` se probó también desde la página en el navegador con token sintético: la UI muestra `HTTP 401`, `Unauthorized`, `invalid_token`, sin valores de sesión ni excepción. La página se limpió y dejó la casilla relay desmarcada. Para contar sesiones reales, hace falta pegar el Bearer de nuevo directamente en el campo local y pulsar **Consultar sesiones activas**; la recarga anterior limpió deliberadamente el token de la memoria de la pestaña.

## Reproducción real en página independiente (2026-11-30)

El usuario volvió a ejecutar la POC corregida con su Bearer y el relay local. Resultado visible:

| Prueba | Resultado |
| --- | --- |
| GET playback Web/Firefox v3 | HTTP 200 |
| Campos de playback | Incluyen `drm`, `drms`, `url`, `token`, `session`, `versions` (solo nombres de campo mostrados) |
| Manifiesto | Detectado en host `www.crunchyroll.com`; valor firmado oculto |
| Shaka | Cargó el manifiesto sin error visible |
| Video en la página local | `paused=false`, `readyState=4`, 1920×1080; `currentTime` avanzó de 53.41 a 55.44 s y luego de 6.71 a 8.52 s en observaciones separadas; se veía un fotograma del episodio |
| Sesiones de playback | Consulta de solo lectura al endpoint oficial: 1 activa y 1 asociada al episodio de prueba; no se mostraron tokens ni IDs de dispositivo |
| Consola | Sin errores ni warnings registrados en la pestaña |

Esto confirma reproducción de contenido Premium en la página independiente con Shaka y los metadatos DRM entregados por playback; ya no es solo una prueba de soporte genérico. El video permanece en reproducción en la pestaña local. El reproductor estaba configurado con el servidor oficial Widevine y el relay activo; por el video decodificado y la sesión de playback, el flujo logró llegar a reproducción. El elemento `<video>` del wrapper no expuso `mediaKeys` al evaluador aislado, así que no se reporta esa propiedad como evidencia. Modifiqué el código local para que futuras ejecuciones muestren, tras `video.play()`, resolución y número de respuestas del tipo LICENSE observadas por Shaka; la página activa no se recargó para preservar la reproducción.
## Puente Firefox con extensión local (2026-12-01)

Se preparó una nueva variante de la POC en `crunchyroll-session-bridge/` y se sustituyó la página `crunchyroll-shaka-auth-poc.html` por un flujo que no pide copiar el bearer:

- La extensión observa `Authorization` solo en las rutas oficiales de perfil y playback desde una pestaña Crunchyroll.
- Retiene bearer y token de vídeo en `browser.storage.session`; el bearer no se expone al JavaScript de la POC. Se descarta tras cuatro minutos o manualmente.
- El background de Firefox realiza GET de playback y POST de licencia a hosts fijos de Crunchyroll. Esto evita que la página local tenga que leer esas respuestas mediante CORS.
- Shaka usa el esquema local `crbridge://license` para remitir su desafío Widevine a la extensión. La respuesta binaria se devuelve al reproductor; no se inspeccionan ni extraen claves.
- El manifiesto y los segmentos CDN los solicita Shaka desde la página. La ejecución anterior confirmó carga del manifiesto y reproducción a través del relay local; esta nueva ruta directa desde el background aún no se ha probado.

**Estado real de esta variante:** código preparado, pero no instalado ni ejecutado en Firefox. Aún no hay resultado HTTP real de playback/licencia desde el background ni confirmación de que el esquema de red personalizado sea aceptado por la versión CDN de Shaka. La captura pasiva depende de que Firefox exponga el encabezado `Authorization` a `webRequest`; eso también queda por comprobar en el navegador. La extensión solicita `webRequest`, `storage` y permiso de host limitado a `www.crunchyroll.com` y `cr-license-proxy.prd.crunchyrollsvc.com`; el content script solo se inyecta en la página local de prueba.

## Referencias consultadas para el puente

- MDN indica que `webRequest.onBeforeSendHeaders` recibe las cabeceras si se solicita `requestHeaders`; su esquema `blocking` permite modificar solicitudes, pero esta implementación solo observa y no modifica. [Documentación de `onBeforeSendHeaders`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/webRequest/onBeforeSendHeaders)
- MDN documenta que `storage.session` vive en memoria durante la sesión del navegador y se limpia al cerrar Firefox o desactivar/desinstalar la extensión. [Documentación de `storage.session`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/session)
- Shaka documenta plugins de red seleccionados por esquema URI y registrados con `NetworkingEngine.registerScheme`; se usa esa API para entregar la respuesta de licencia al flujo EME. [Guía de plugins de Shaka](https://github.com/shaka-project/shaka-player/blob/main/docs/tutorials/plugins.md)

## Primer intento manual de conectar la extensión (2026-12-01)

El usuario pulsó **Comprobar extensión** y la POC mostró literalmente: `No se pudo contactar la extensión: La extensión no respondió a tiempo.` Esta acción solo consulta el estado; no inicia GET de playback ni POST de licencia, por lo que todavía no se transmitieron nuevas credenciales a Crunchyroll.

Ese timeout ocurre antes de cualquier llamada de playback. Indica que la página no recibió respuesta del content script/background; por sí solo no permite distinguir una página abierta en otro navegador, un content script no inyectado (por ejemplo, una pestaña cargada antes de instalar el complemento) o un error del background. Se actualizó la POC para hacer primero un `PING` del content script y dar mensajes distintos para esos dos tramos. El siguiente intento requiere recargar la extensión temporal y recargar la página POC dentro de Firefox.

### Causa encontrada: patrón de host con puerto

El usuario recargó el complemento y la POC, pero siguió recibiendo el timeout del `PING`. Al revisar el manifiesto encontré que `content_scripts.matches` especificaba `localhost:8080`. Mozilla documenta que Firefox no admite el número de puerto dentro de los patrones de coincidencia; por tanto, esa entrada no podía inyectar `local-bridge.js` en la POC. Corregí los patrones para omitir el puerto y añadí una comprobación dentro del content script para que solo procese la página exacta en el puerto 8080. También subí la versión a `0.1.1` para identificar la build actualizada.

**Estado:** causa técnica identificada y corregida en archivos locales. Aún falta que Firefox cargue la build 0.1.1 y que el usuario repita el `PING`; playback y licencia siguen pendientes. [Mozilla: patrones de coincidencia y limitación de puertos en Firefox](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Match_patterns).

## Primer intento Shaka desde la extensión (2026-12-01)

El usuario obtuvo `Falló la reproducción. Error: Shaka Error 1002. Fase actual: Shaka / manifiesto / licencia.` Al llegar a esa fase, el control de la POC ya había recibido playback exitoso y detectado un manifiesto; esta es una inferencia del orden de ejecución del código, no un HTTP log independiente. Shaka define 1002 como `HTTP_ERROR`: el navegador rechazó una solicitud; la guía indica que suele relacionarse con CORS, cabeceras `Range` no permitidas u otros bloqueos de red. El texto actual no identifica si falló el manifiesto, un segmento o la licencia. [FAQ oficial de Shaka: HTTP_ERROR 1002](https://github.com/shaka-project/shaka-player/blob/main/docs/tutorials/faq.md).

Actualicé la POC para anotar el tipo de recurso, host/ruta sin query firmada y el mensaje de error de red, además de separar carga y reproducción en fases distintas. Con el código actualizado, el siguiente intento permitirá localizar la petición que falla sin copiar datos sensibles. Aún no hay confirmación de licencia ni fotogramas reproducidos en esta ruta de extensión.

### Identificación de la petición bloqueada y cambio aplicado

El usuario repitió la prueba y Shaka reportó: `HTTP_ERROR 1002`, petición `MANIFEST`, destino `www.crunchyroll.com/playback/v2/manifest/GN7UD1427/.../manifest.mpd`, causa `TypeError: NetworkError when attempting to fetch resource`. La URL firmada se omitió del resultado. Esto identifica un bloqueo del manifiesto antes de la solicitud de licencia; Shaka documenta que 1002 es una petición de red rechazada por el navegador, comúnmente CORS.

Actualicé el puente: Shaka reescribe solicitudes de manifiesto/segmento a `www.crunchyroll.com/playback/v2/manifest/{episodio}/...` hacia un plugin `crbridge://resource`. El background de la extensión las solicita con el bearer en memoria, devuelve los bytes y preserva la URL final/rango para que Shaka continúe con el mismo MPD. El filtro de origen se limita a `www.crunchyroll.com` y al directorio del episodio; la licencia sigue usando el esquema DRM separado. Esta estrategia aprovecha el acceso cross-origin de extensiones concedido por host permissions documentado por [Mozilla](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/host_permissions), sin cambiar cabeceras CORS ni modificar Widevine.

**Estado:** código local actualizado, aún no recargado ni ejecutado. Falta comprobar que Firefox permita el fetch privilegiado del MPD, si los segmentos usan ese mismo host/directorio y luego si se solicita/acepta la licencia. No se declara reproducción funcional de esta ruta.

La build de extensión quedó en versión `0.1.2`. Validé la sintaxis de `background.js` y `local-bridge.js`, y el JSON del manifiesto; no volví a iniciar playback desde aquí.

## Respuesta de licencia rechazada y segmento CDN (2026-12-01)

La captura del usuario muestra `Playback HTTP 200`, manifiesto encontrado y `Manifiesto cargado`; luego Shaka emite `6008` en categoría DRM. En un mensaje posterior, el navegador informa `AbortError` mientras la petición pendiente es el audio `.mp4` de `vod-fy-mod.crunchyrollcdn.com/static/...`. El primer código significa `LICENSE_RESPONSE_REJECTED`; el AbortError puede ser una consecuencia secundaria de la cancelación de solicitudes tras el fallo de reproducción. La guía oficial de Shaka dice que para 6008 hay que verificar que la respuesta Widevine sean bytes binarios y desempaquetar JSON si el servidor lo envolvió. [FAQ 6008 de Shaka](https://github.com/shaka-project/shaka-player/blob/main/docs/tutorials/faq.md), [tutorial de desempaquetado de licencias](https://github.com/shaka-project/shaka-player/blob/main/docs/tutorials/license-wrapping.md).

La versión anterior de la POC desempaquetaba un campo `license` Base64 de la respuesta JSON; la nueva ruta de extensión había perdido ese paso. Lo restauré en el background y la POC ahora registra el formato de respuesta sin mostrar la licencia. Además, el recurso de audio está en `*.crunchyrollcdn.com`, fuera del host/path que se habían autorizado para el proxy del manifiesto. Actualicé la versión a `0.1.3`, añadí ese host de red a permisos y restringí solicitudes en runtime a hosts CDN encontrados en el MPD. El bearer se añade solo al host principal `www.crunchyroll.com`, nunca al CDN. La licencia sigue viajando opaca al CDM.

**Estado:** explicaciones probables basadas en el código 6008 y el host CDN visibles; el desempaquetado y el proxy de segmentos CDN aún no se han probado. Se requiere recargar la nueva build temporal y la página POC. No hay evidencia todavía de licencia aceptada ni reproducción en esta ruta.

## ReferenceError en primer GET por extensión (2026-12-01)

El usuario cargó la build CDN y la POC mostró: `Recurso HTTP sin respuesta · ReferenceError: method is not defined`, en fase de manifiesto. La función del background construía `fetch()` usando un identificador `method` que se había eliminado al restringir el proxy a GET. Lo corregí a `method: "GET"`, subí la extensión a `0.1.4` y pasaron las validaciones estáticas de sintaxis JS de ambos scripts y JSON del manifiesto. No se reintentó la reproducción desde aquí.

## HTTP 403 reportado en la ruta de licencia (2026-12-01)

El usuario reportó `Recurso HTTP 403 · rechazado`, fase de carga de manifiesto/segmentos/licencia inicial, y la línea de petición identifica `LICENSE · license`. El servidor devolvió HTTP 403, así que esta respuesta sí llegó a una capa HTTP; por sí sola no permite distinguir expiración/ausencia de autorización, contexto de sesión/token de playback, ni rechazo específico de la ruta Widevine. La salida mezcla `Recurso` con `LICENSE`, por lo que todavía no se puede asignar el 403 de forma fiable al recurso de medios o al endpoint de licencia.

La POC local ya contiene una mejora de diagnóstico que muestra para errores HTTP el tipo de operación, el host/ruta sin query firmada y el `Content-Type`, y mapea los URI de Shaka antes y después del puente. Pasaron las comprobaciones estáticas de sintaxis del HTML y scripts de la extensión. Es posible que la pestaña aún tenga cargada una versión anterior del HTML: hay que recargar la POC con Ctrl+F5 y repetir una vez. No hace falta recargar la extensión para este cambio. El siguiente resultado discriminará el destino 403; hasta entonces no se afirma que sea la licencia ni que el CDN lo haya causado.

## 403 confirmado en segmento CDN (2026-12-01)

La última prueba devuelve `Recurso HTTP 403` para `vod-fy-mod.crunchyrollcdn.com/static/.../audio.mp4`, con `Content-Type: text/html; charset=utf-8`. Esto identifica la petición de medios que está siendo rechazada. El MPD había cargado en la prueba anterior y permitía mostrar duración; al denegarse un segmento requerido, `player.load()` no termina y el reproductor puede quedarse sin duración visible. El 403 no es un bloqueo CORS: el background recibió una respuesta HTTP del CDN. El HTML genérico no revela si el motivo es URL firmada vencida/inválida, política de sesión/origen u otra regla del CDN. No se puede concluir cuál sin datos de diagnóstico del propio servidor.

La línea adicional `Petición: LICENSE · license` era incorrecta: el manejador de errores añadía como respaldo la última solicitud concurrente y el evento Shaka no llevaba URI asociada a ese `Error` del puente. Corregí la POC para que no atribuya una solicitud cuando no hay URI/tipo verificables; el texto directo del error conserva el host/ruta y Content-Type reales. No cambié credenciales, cookies, cabeceras del CDN ni controles de acceso. Pasaron las comprobaciones estáticas de sintaxis del HTML y los scripts de la extensión.

Para el siguiente intento añadí únicamente diagnóstico de respuesta: el background conserva, solo en errores HTTP, una lista permitida de metadatos del edge (`server`, `via`, `x-cache`, ID de petición y POP). La POC puede mostrarlos junto al 403 sin exponer Authorization, query firmada ni cuerpo del segmento. Esta mejora sí cambia el background, por lo que requiere recargar la extensión temporal (build 0.1.5) y luego Ctrl+F5 en la POC. No se modificó la solicitud al CDN para eludir el 403.

## Regresión localizada: contexto de descarga del CDN (2026-12-01)

Comparé la prueba reportada como reproducción funcional con la ruta actual. La ejecución funcional documentada mostró `readyState=4`, resolución 1920×1080 y avance de `currentTime`; el registro describe que Shaka descargaba manifiesto/segmentos desde la página y que el relay se usaba para playback/licencia. En cambio, la build actual reescribía también `*.crunchyrollcdn.com` a un `fetch()` del background de la extensión. Esa solicitud nueva llega a Varnish desde otro contexto y obtiene HTTP 403 con HTML. La correlación más fuerte es que la regresión se introdujo al mover las solicitudes CDN al background; el 403 observado es real y coincide con esa ruta cambiada.

Revertí únicamente esa parte: el manifiesto del host principal sigue pasando por la extensión para usar playback autorizado; segmentos CDN vuelven a solicitarse desde Shaka en la página, que es el contexto que la prueba anterior confirmó que funcionaba. No añadí Referer, cookies ni Authorization al CDN. La POC pasó de nuevo el chequeo de sintaxis; falta la ejecución en Firefox para confirmar que reaparecen duración y avance. Para probar esta corrección basta Ctrl+F5 en la POC; la extensión 0.1.5 no necesita recargarse porque no cambié su código en esta reversión.

## Controles funcionales de idioma y subtítulos (2026-12-01)

Añadí selectores conectados a las pistas que Shaka lee del manifiesto. Audio consulta `getAudioTracks()` y cambia con `selectAudioTrack()`; la documentación de Shaka avisa que algunas pistas de audio pueden implicar otro nivel de video. Subtítulos consulta `getTextTracks()`, selecciona con `selectTextTrack()` y activa/desactiva la visualización con `setTextTrackVisibility()`. Se actualizan al cambiar la lista o pista activa; las etiquetas muestran idioma, rol/canales y si el texto es forzado. El panel indica el recuento real y distingue cuando el MPD no anuncia subtítulos.

Pasó la validación de sintaxis del HTML y el background. Falta probar cambios de pista con una reproducción real en Firefox. Esta POC aún no carga subtítulos externos: si el panel muestra cero pistas, significa que el MPD procesado por Shaka no expone subtítulos para ese episodio; entonces habrá que inspeccionar de forma separada el metadato de subtítulos entregado por playback, sin inventar URLs ni copiar tokens.

## Diagnóstico de inglés/tamil (2026-12-01)

El usuario reporta que las pistas de inglés y tamil aparecen en la lista pero no reproducen. El manejador de subtítulos externos confiaba en el `format` anunciado por playback y decodificaba todo como UTF-8. Eso podía rechazar un archivo cuyo formato no venía indicado correctamente o que tuviera BOM/UTF-16. Se añadió detección de WebVTT/SRT/ASS por el contenido, decodificación UTF-16LE/BE si hay BOM y errores de carga que muestran formato, HTTP, content-type y tamaño sin imprimir la URL.

Verificación local: `node --check` del JavaScript embebido y conversión de muestras de ASS (incluyendo coma en el texto), VTT y SRT. No descargué archivos reales ni hice nuevas solicitudes a Crunchyroll debido al 429 reportado previamente. Ctrl+F5 basta para cargar la corrección de la página; la extensión no cambió en esta revisión. Si aún falla, el panel ahora debe mostrar la causa técnica específica para inglés/tamil.

## Regresión al cambiar versión de audio (2026-12-01)

El usuario reporta `13 versiones de audio · 0 pista(s) de subtítulos` y `Shaka Error 1001` al elegir otra versión. La causa de la lista vacía sí es una regresión mía: al reducir solicitudes para contener el 429, quité la consulta condicional al playback de la versión original que suministraba el catálogo externo. La build 0.1.9 la restaura con liberación del token de playback correcto y cache de 30 minutos. Shaka define 1001 como `BAD_HTTP_STATUS`, error de red HTTP con status y URI en `error.data`; añadí ese status y el destino saneado al diagnóstico del cambio de versión ([documentación oficial Shaka](https://shaka-project.github.io/shaka-player/docs/api/shaka.util.Error.html)).

Validación local: `node --check` pasó para el background, content script y JavaScript embebido; el JSON del manifiesto parsea correctamente. No se ha vuelto a solicitar playback en Crunchyroll; la próxima prueba tras recargar build 0.1.9 debe indicar el HTTP y host/ruta que causó el 1001. La extensión debe recargarse en `about:debugging` y la POC con Ctrl+F5.

## 403 confirmado en audio inglés/tamil (2026-12-01)

La nueva prueba identifica exactamente el fallo: los segmentos de `vod-cf-us-west-2.crunchyrollcdn.com` para `enus` y `tain` responden HTTP 403, mientras la versión japonesa sí llega a `Audio cambiado`. El playback y la carga de manifiesto de esas versiones avanzan, pero el CDN deniega esos segmentos. No se puede atribuir aún a región, token del manifiesto o política del CDN con los datos actuales.

Añadí diagnóstico seguro para el próximo fallo: nombres de parámetros, cabeceras permitidas y, para CloudFront, el código de error y la fecha de expiración de `Policy` decodificada localmente. No se muestran `Policy`, `Signature`, `Key-Pair-Id` ni sus valores. AWS describe que la política controla el recurso y su fecha de expiración, y que una URL modificada después de firmarse puede recibir 403 ([documentación AWS](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-signed-urls.html)). Es un cambio solo de HTML: Ctrl+F5, sin recargar la extensión. La siguiente respuesta del CDN dirá si fue expiración, firma rechazada u otra denegación.

### Resultado de la política firmada y corrección de transporte

La prueba siguiente informó `ruta incluida en política: sí` para ambos recursos (un segmento de video de `enus` y uno de audio de `tain`), con expiraciones futuras `2026-12-01T22:10:06Z` y `2026-12-01T22:10:18Z`; aun así ambos devolvieron HTTP 403. Por tanto, los datos actuales descartan que la ruta quede fuera de `Policy` y no apuntan a una expiración ya ocurrida; el cuerpo de error de CloudFront sigue siendo genérico.

Al revisar el filtro de Shaka, encontré que solo llevaba al puente las URLs de `www.crunchyroll.com`; los segmentos `*.crunchyrollcdn.com` se pedían directamente desde el origen `localhost`. El background ya acepta CDN únicamente cuando el host aparece en el manifiesto y tiene permiso de host, pero la página no estaba usando ese transporte. Cambié el filtro para enviar los manifiestos/segmentos CDN al background, preservando la URL firmada completa en memoria y dejando que el background valide el host contra la lista del MPD. El bearer no se adjunta al CDN y no se cambia la firma. También amplié el diagnóstico de errores del puente para poder leer la fecha/patrón de la URL mapeada sin imprimir sus valores.

**Validación local de esta revisión:** JavaScript embebido, `background.js` y `local-bridge.js` pasan `node --check`; el manifiesto JSON parsea; `http://localhost:8080/crunchyroll-shaka-auth-poc.html` devuelve HTTP 200 y sirve la regla nueva. **Pendiente:** probar una selección real de inglés o tamil en Firefox; aún no se puede afirmar que el 403 esté resuelto hasta que el segmento atraviese el puente y responda correctamente.

## Audio inglés/tamil recuperado y calidad de video (2026-12-01)

El usuario confirma que, tras el cambio al transporte CDN por el puente, ambos audios ya reproducen y se recibieron dos respuestas de licencia. La resolución reportada al inicio fue `640×360`. Una prueba oficial anterior del mismo episodio llegó a 1920×1080 en ese Firefox, así que el dispositivo/CDM pudo decodificar una resolución mayor; esto no confirma que la sesión externa exponga las mismas variantes.

La POC ahora consulta las variantes que Shaka realmente reconoce, muestra la variante activa, dimensiones del video decodificado, estimación ABR y calidades disponibles, y ofrece un selector mínimo para fijar una variante o volver a `Automática (ABR)`. El monitor se actualiza cada segundo para distinguir resolución inicial baja de una adaptación posterior. Una URL observada antes apuntaba a video de 5.25 Mb/s, evidencia de que el manifiesto contenía al menos una referencia de bitrate alto, aunque no se debe inferir una resolución exacta de ese bitrate.

**Validación local:** el JavaScript embebido compila y localhost devuelve HTTP 200 con el selector de calidad. **Pendiente:** recargar la página y leer el listado real de variantes con el playback funcionando; después se puede determinar si 640×360 era solo el arranque ABR, el máximo del manifiesto o la variante activa por estimación de ancho de banda. La selección manual está disponible si Shaka anuncia una variante mayor.

## Apariencia de subtítulos (2026-12-01)

El usuario pidió un estilo como la referencia: letras blancas grandes y gruesas, contorno negro, centradas y sin recuadro opaco. Apliqué CSS al overlay `.shaka-text-container` y a sus cues; debe abarcar las pistas del MPD y las externas que la POC normaliza a WebVTT. Shaka muestra sus cues en ese contenedor HTML (ejemplo de DOM en [issue del repositorio de Shaka](https://github.com/shaka-project/shaka-player/issues/4381)).

Validación local: JavaScript embebido compila, localhost responde HTTP 200 y sirve la regla CSS. **Pendiente:** inspección visual con un episodio y pista activa; el CSS no modifica los datos ni los estilos internos del archivo de subtítulos, solo su presentación en la POC.

La primera captura posterior mostró que Firefox seguía dibujando una cue nativa (texto blanco con fondo negro), por lo que la regla `.shaka-text-container` no aplicaba a este camino de Shaka. Añadí `video::cue` con fondo transparente, letra más grande/negrita y ocho sombras negras direccionales para simular el borde; `::cue` permite configurar fondo, fuente y `text-shadow` ([referencia MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Selectors/%3A%3Acue)). Validación local: script compila, localhost HTTP 200 y contiene la regla. Falta la comprobación visual en Firefox.

El usuario comparó el resultado con Crunchyroll y señaló exceso de grosor. Reduje ambas rutas (overlay Shaka y cue nativa) de peso 800 a 600; el trazo HTML baja de 2.2 px a 1 px y las sombras nativas pasan de 2 px a 1 px. Validación local: JavaScript compila y la página devuelve HTTP 200. Falta revisar visualmente esta afinación.

En la segunda comparación, el usuario indicó que aún se ve pequeño y que el borde oficial es más negro. Aumenté el tamaño nativo de cue de 150% a 200%, la sombra perimetral de 1 px a 2 px (más un halo fino) y ajusté el interlineado a 1.12; para el overlay HTML elevé el tamaño responsive y el trazo a 1.8 px, manteniendo el peso 600. Validación local: JS compila y la página devuelve HTTP 200. La captura siguiente del usuario determinará el ajuste visual final.

## Error de visibilidad de pistas con Shaka 5.3.6 (2026-12-01)

El usuario reportó `player.setTextTrackVisibility is not a function` al cargar un subtítulo. La POC usa Shaka 5.3.6; su guía de migración de v5 eliminó `setTextTrackVisibility` y la consulta de visibilidad separada: seleccionar un track lo hace visible y seleccionar `null` lo desactiva ([guía oficial de actualización](https://github.com/shaka-project/shaka-player/blob/main/docs/tutorials/upgrade.md)).

Reemplacé la llamada obsoleta y quité también `isTextTrackVisible()` del refresco de controles. Ahora: selección de pista => `player.selectTextTrack(track)`; desactivación => `player.selectTextTrack(null)`. Validación local: JavaScript compila, `localhost:8080` responde HTTP 200 y no quedan llamadas a ambos métodos eliminados. **Pendiente:** confirmar en Firefox que la pista se muestra y que la opción “Desactivados” la oculta.

## Renovación de sesión y cambio de episodio (2026-12-01)

El usuario pidió eliminar las recargas manuales de Crunchyroll y el chequeo repetido del puente. La extensión anterior descartaba el bearer a los cuatro minutos aunque el token pudiera seguir vigente y aplicaba el mismo corte a la licencia. La build 0.1.11 usa `exp` cuando el bearer observado es JWT (30 segundos de margen); para tokens opacos conserva cuatro minutos. La sesión local de playback/licencia dura hasta una hora. La página ejecuta el chequeo del puente al abrirse y puede solicitar playback directamente.

Si el bearer caduca, el background abre una pestaña oficial inactiva de Crunchyroll, espera hasta 20 segundos una solicitud autenticada observada por `webRequest` y la cierra; los fallos tienen enfriamiento local de dos minutos. Ante un 401 con código `4012` del endpoint de playback, intenta esa renovación y reenvía la petición una sola vez. Al cambiar de episodio, el botón Reproducir envía la clave de sesión previa para liberar el stream antes de abrir el nuevo. No se leyó ningún refresh token, cookie ni contraseña; el bearer permanece en `storage.session`.

**Verificación local:** sintaxis de scripts de la extensión y la página, JSON del manifiesto y HTTP 200 de localhost. **Pendiente:** probar en Firefox la duración efectiva del JWT, la captura desde una pestaña inactiva y el paso entre dos episodios. Si la cuenta oficial también perdió la sesión, el usuario tendrá que iniciar sesión una vez; la extensión no puede renovarla sin esa sesión.

## Ruta rápida de renovación (2026-12-01)

Para reducir la espera de hasta 20 segundos al abrir una pestaña oficial, la build 0.1.12 intenta primero `POST /auth/v1/token` con el grant `etp_rt_cookie`, documentado en [una implementación comunitaria](https://github.com/CuteTenshii/crunchyroll-downloader/blob/master/token.go). La extensión solo lo intenta si antes observó el encabezado Basic del cliente web en una solicitud oficial a esa misma ruta. El valor no se fija en el repositorio y queda en `storage.session`; la solicitud directa usa `credentials: include` para que Firefox adjunte las cookies permitidas de la sesión. No copia cookies ni refresh tokens a la página. Si el navegador no envía la cookie o el servidor rechaza el grant, se conserva la renovación por pestaña como respaldo.

El intento directo tiene límite de seis segundos y enfriamiento de 15 minutos tras fallo; un HTTP 429 detiene además la ruta de respaldo durante ese enfriamiento. Las solicitudes simultáneas de playback/licencia comparten un solo intento de renovación para reducir el riesgo de 429. La interfaz solo muestra si el cliente web fue observado y el último método exitoso. **Verificación local:** scripts y manifiesto parsean; `localhost:8080` responde HTTP 200. El test `tests/auth-refresh.cjs`, con respuestas de red simuladas, pasó cuatro caminos: éxito directo sin abrir pestaña, dos llamadas concurrentes con una sola renovación, HTTP 403 con respaldo por pestaña y HTTP 429 sin repetir la solicitud. **Prueba de red pendiente:** la respuesta real del endpoint desde la extensión en Firefox y si la cookie viaja desde el contexto de extensión. No se afirma que esta ruta ya funcione.
