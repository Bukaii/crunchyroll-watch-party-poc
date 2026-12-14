# AGENTS.md — INSTRUCCIONES OBLIGATORIAS DEL REPOSITORIO

Lee este archivo completo y cumple todas sus reglas antes de analizar, planificar o modificar cualquier código o archivo del repositorio.

## Estructura y alcance
- Mantén la POC de reproducción en `web/`, un directorio por navegador dentro de `extension/`, las pruebas de desarrollo aisladas de los paquetes instalables y la evidencia histórica en `docs/`.
- El alcance actual incluye `Salas Sincronizadas / Watch Party` por fases: backend en tiempo real, puente de extensión y UI sincronizada.

## Etapa actual: Auditoría y endurecimiento incremental de extensiones y salas
- El alcance incluye `web/`, `extension/firefox/`, `extension/chrome/` y `diagnostics/watchparty-room-backend/`; conserva el estado de sala y su TTL de 10 minutos sin usuarios.
- Mantén las pruebas locales en `diagnostics/firefox-extension-tests/` y `diagnostics/watchparty-room-tests/`; los `.cjs` nuevos deben ejecutar con `node` sin dependencias externas.
- Conserva en el estado de sala `series`, `seasonId`, `episodeId`, `seasonsCache`, `episodesCache`, `playback`, `mediaSnapshot` y `lastActivityAt`.
- No elimines ni desactives captura de autenticación, renovación directa o mediante pestaña, relay de licencia, relay de recursos, sincronización de progreso ni caché sin aprobación explícita y análisis de dependencias.
- Prioriza cambios que reduzcan exposición y refuercen validaciones sin alterar contratos funcionales; añade pruebas de regresión antes de modificar flujos de autenticación, licencia o recursos.
- Añade pruebas de ida y vuelta para `RESOURCE_CHALLENGE`/`RESOURCE_RESPONSE` en `diagnostics/watchparty-room-tests/ws-server.test.cjs` cuando se modifique el relay de recursos.

## Contrato del puente
- El puente acepta solo `/web/player.html` en `localhost` o `127.0.0.1`, puertos `8080` y `8081`, y `https://bukaii.github.io/crunchyroll-watch-party-poc/player.html` según `README.md` y ambos manifiestos.
- Si cambia cualquier origen, ruta o puerto permitido, actualiza ambos manifiestos, `extension/firefox/local-bridge.js`, `extension/chrome/local-bridge.js`, ambos `background.js`, ambos `popup.html` y el `README.md` de cada navegador afectado.

## Seguridad y DRM
- Nunca agregues al repositorio bearer, cookies, secretos Basic, respuestas de licencia, claves DRM, archivos HAR, manifiestos firmados ni segmentos.
- Conserva los tokens observados exclusivamente en `browser.storage.session` (Firefox) o `chrome.storage.session` (Chrome); nunca los expongas a la página local, logs, fixtures ni documentación.
- No extraigas ni almacenes claves DRM, respuestas de licencia o contenido protegido ya descifrado. Se permite una caché local, no sincronizada y temporal de bytes originales `MANIFEST`/`SEGMENT` solo en `CR_LOCAL_BRIDGE_RESOURCE`: aislada por sesión, episodio, URL y rango; TTL máximo 5 minutos, 256 MB y 256 entradas; purga mediante `alarms` cada minuto, al iniciar y al borrar datos; nunca en `ROOM_RESOURCE`, licencias, claves o datos compartidos. Las alarmas pueden retrasarse si el equipo está suspendido.

## Rigor técnico y evidencia
- No afirmes que la renovación directa funciona en Firefox real ni que el port Chrome funciona en Chrome real sin evidencia de ejecución real registrada.
- Distingue explícitamente pruebas simuladas, resultados reportados por el usuario y tráfico/comportamiento observado directamente; cargar una extensión no equivale a probarla en el navegador.
- Actualiza `docs/RESULTADOS_POC.md` cuando una prueba real cambie una conclusión técnica; no leas ese historial salvo petición explícita del usuario.

## Red y permisos
- Limita destinos de red y tipos de mensaje a playback, manifiesto, CDN, licencia y subtítulos; no amplíes permisos de ninguna extensión sin justificar su necesidad concreta.
- No adjuntes bearer a segmentos CDN ni relajes las validaciones de origen, destino o tipo de mensaje.

## Legal
- Conserva el aviso de proyecto independiente y no afiliado ni respaldado por Crunchyroll en `README.md`, `web/player.html` y ambos `extension/*/popup.html`.
- La licencia MIT cubre únicamente el código y la documentación originales del repositorio, no marcas, servicios, contenido ni dependencias de terceros.

## Criterio visual de esta etapa
- Consulta [`DESIGN.md`](DESIGN.md) antes de modificar la UI de la extensión y mantenlo actualizado con la auditoría, decisiones y criterios verificables de cada rediseño.
- El video es el centro de la página. Las herramientas de carga y diagnóstico deben quedar subordinadas a él.
- La marca es tipográfica mientras no exista una identidad diseñada. Evita iconos inventados dentro de recuadros y lemas sin función.
- Presenta estados técnicos en filas legibles con texto de estado. No conviertas cada paso en una tarjeta ni anides paneles solo para crear profundidad.
- Usa superficies sólidas y líneas para separar funciones. Reserva la transparencia y los degradados para los controles superpuestos al video, donde ayudan a leerlos.
- Usa el naranja para la acción principal y el estado activo; no como adorno de cada subtítulo o etiqueta.
- Cada texto visible debe ayudar a actuar o a entender el estado real. No agregues copy de marketing a la POC.
- En maquetas y fixtures de UI (`web/`, `extension/` y `diagnostics/`), no uses `lyan` ni variantes como nombre de muestra; usa aliases genéricos y valida con `diagnostics/homepage-demo-assets.cjs`.
- Para logos de plataformas y navegadores, usa el SVG oficial de SVGL cuando exista; guárdalo localmente en `web/assets/icons/` y no lo cargues desde una URL externa.
- Deja el diseño móvil para una indicación posterior del usuario.

## Protocolo de ahorro de contexto y tokens
- No leas `docs/RESULTADOS_POC.md`, `web/assets/lab/`, `extension/icons/` ni experimentos aislados de `diagnostics/` salvo petición explícita del usuario.
- Para UI/Shaka trabaja solo en `web/`; para el puente trabaja solo en `extension/<navegador>/`; no abras ambos `background.js` salvo que cambie el contrato compartido.
- Antes de editar dos o más archivos, presenta un plan de hasta 5 líneas; realiza cambios mínimos y quirúrgicos, sin refactorizar código ajeno a la tarea ni extender explicaciones innecesariamente.

## Publicación y GitHub Actions
- Nombra workflows con el patrón `CI | acción` o `Release | acción`; explica su función y disparadores en `docs/ACTIONS.md`.
- En `.github/workflows/publish-firefox-amo.yml`, procesa las versiones del historial en orden; no vuelvas a enviar una versión ya registrada y distingue envío de aprobación pública.
- En `.github/workflows/publish-github-release.yml`, recupera todas las versiones listadas y públicas en AMO; crea cada tag sobre un snapshot de `main` que conserva los workflows actuales y copia las carpetas de extensión del commit de origen.
- Mantén comprobaciones programadas y manuales para recuperar ejecuciones perdidas; no uses una espera fija de 24 horas como sustituto del estado real de AMO.

## Registros técnicos
- En `web/player.js` registra eventos mediante `appendLog({ level, category, event, message, details })`; no concatenes texto en `#status` ni infieras estados leyendo mensajes.
- Usa timestamp ISO 8601 en los datos y hora local `HH:mm:ss` en pantalla; niveles `INFO`, `SUCCESS`, `WARNING`, `ERROR` y categorías estables en español, incluida `CATÁLOGO` para búsquedas de temporadas y episodios.
- Redacta mensajes impersonales en español neutro; separa el mensaje de los detalles técnicos y evita instrucciones al usuario dentro del registro.
- Mantén el botón `Copiar registros` y la exportación apta para compartir con una IA; nunca incluyas tokens, cookies, secretos, challenges, respuestas ni claves DRM.
- No añadas diagnósticos automáticos de cambio de foco, pestaña oculta o captura de Discord; conserva los eventos funcionales de guardado de progreso.
- Usa identificadores `event` estables y las categorías de `docs/LOGGING.md`; no uses expresiones regulares sobre texto visible para determinar el estado del reproductor.

## Paridad Firefox y Chrome
- Todo cambio en mensajes, manejo de `429`/`4294`, guardado de progreso o permisos en `extension/firefox/` debe replicarse en `extension/chrome/` (Manifest V3) o documentar explícitamente en qué difiere y por qué en `extension/chrome/README.md`.
- En `extension/firefox/background.js` y `extension/chrome/background.js`, extrae los hosts CDN de toda respuesta `MANIFEST`; no dependas de sufijos `.mpd`/`.m3u8`, porque Crunchyroll puede servir rutas sin extensión.
- En `extension/<navegador>/local-bridge.js`, la respuesta `*_RESULT` debe conservar el `requestId` local de `window.postMessage`; si el background devuelve otro `requestId` de WebSocket, muévelo a `providerRequestId` y nunca sobrescribas el correlador local.

## Flujo obligatorio de Git y Pull Requests — condición de entrega
- **Durante cada tarea: exactamente una rama temporal y un único PR.** Crea una sola rama `feat/<tema>`, `fix/<tema>`, `chore/<tema>` o `docs/<tema>` desde `origin/main` actualizado y abre un único PR hacia `main`.
- **Prohibido** trabajar directamente sobre `main`, abrir PR duplicados o cerrar un PR para reemplazarlo por otro. Si hay errores, fallos de CI, conflictos o cambios de revisión, corrígelos mediante commits y `git push` en la misma rama y el mismo PR.
- Si `main` avanza, integra `origin/main` en esa misma rama mediante `git fetch origin main` y `git merge origin/main`, o `rebase` con `git push --force-with-lease` cuando corresponda. Nunca crees otra rama o PR para resolverlo.
- Mantén ese PR como único PR de la tarea mientras trabajas. Ejecuta las pruebas y validaciones locales aplicables y espera los checks necesarios antes de decidir si se puede fusionar.
- **Si el trabajo está completo y validado:** fusiona el único PR exclusivamente mediante Squash Merge (`gh pr merge --squash --delete-branch` o la operación equivalente con `merge_method: "squash"`). Verifica que GitHub lo marque como cerrado y fusionado, que exista el commit de squash en `main` y que el cambio esperado esté en `main`.
- **Si el trabajo no puede completarse, no puede validarse o no puede fusionarse:** antes de terminar la tarea, cierra el único PR sin fusionarlo y elimina su rama temporal remota y local. Informa que la tarea quedó incompleta y explica el motivo. Un bloqueo, un check pendiente/fallido, una revisión pendiente o un conflicto nunca justifican dejar el PR abierto.
- **PROHIBIDO finalizar una tarea con un PR abierto**, aunque sea el único PR, esté en revisión, tenga CI ejecutándose, tenga checks fallidos, no sea mergeable o se haya decidido continuar más adelante. Si no se fusiona, se cierra sin fusionar.
- **PROHIBIDO finalizar una tarea dejando ramas temporales de esa tarea**, tanto remotas como locales. Después del squash merge o del cierre sin merge, elimina todas las ramas temporales creadas para la tarea. No conserves ramas por si se retoma el trabajo.
- Si por error se creó más de un PR o más de una rama temporal para la misma tarea, antes de terminar cierra todos los PR de esa tarea que sigan abiertos y elimina todas sus ramas temporales remotas y locales. No dejes duplicados abandonados.
- **Limpieza y comprobación obligatorias antes de responder:** consulta GitHub y verifica que todos los PR creados durante la tarea estén cerrados; comprueba que ninguna de sus ramas temporales exista en remoto; en el entorno local ejecuta `git branch --list` y elimina también las ramas temporales locales. No basta con solicitar el cierre o el borrado: verifica el estado final.
- **Condición absoluta de entrega:** al finalizar debe haber cero PR abiertos creados por la tarea y cero ramas temporales de la tarea, remotas o locales. Si no se logró el merge, informa explícitamente que el trabajo no se fusionó; nunca confundas cerrar sin fusionar con completar la tarea.
- No declares la tarea terminada ni cierres la respuesta como exitosa hasta verificar todas las condiciones anteriores. Si alguna operación de cierre o borrado falla, sigue intentando resolverla; si el servicio impide completarla, informa claramente el incumplimiento y no afirmes que quedó limpia.
## Protocolo para expandir este AGENTS.md
- Expande estas instrucciones solo si el usuario aprueba un cambio de etapa, cambia un contrato técnico del puente/playback o se añade un test permanente.
- Escribe cada regla nueva como viñeta imperativa de máximo 2 líneas, con ruta exacta y condición verificable; mantén este archivo por debajo de 120 líneas.
- No elimines, fusiones ni contradigas reglas de Seguridad y DRM, Contrato del puente, Rigor técnico o Criterio visual sin orden explícita del usuario.
