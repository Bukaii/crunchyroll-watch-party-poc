# AGENTS.md — INSTRUCCIONES OBLIGATORIAS DEL REPOSITORIO

Lee este archivo completo y cumple todas sus reglas antes de analizar, planificar o modificar cualquier código o archivo del repositorio.

## REGLA PRIORITARIA E INNEGOCIABLE: COMMITS, UN SOLO PR Y CERO RAMAS ABIERTAS

Estas reglas tienen prioridad sobre cualquier otra instrucción de este archivo. No improvises otro flujo.

1. **PRIMERO LOS COMMITS; EL PR SE CREA DESPUÉS.** Antes de abrir un PR, termina la implementación solicitada, revisa el diff y registra el trabajo mediante commits en una única rama temporal creada desde `main` actualizado. No abras PR como primer paso ni uses PR para cada intento.
2. **PROHIBIDO hacer commits directamente en `main`.** Todos los commits de implementación y corrección van a la misma rama temporal. Nunca uses `main` como rama de trabajo.
3. **EXACTAMENTE UN PR POR TAREA Y REPOSITORIO.** Cuando el trabajo esté preparado, crea un único PR hacia `main`. Está terminantemente prohibido abrir un PR por commit, por archivo, por corrección, por intento, por error de CI o por cambio de enfoque.
4. **LOS COMMITS NO CREAN PR NUEVOS.** Después del primer PR, cada ajuste se registra con uno o más commits adicionales en la misma rama y actualiza ese mismo PR. No cierres, reemplaces, dupliques ni recrees el PR.
5. **NUNCA MULTIPLIQUES RAMAS NI PR.** Antes de crear un PR, comprueba que no exista ya uno para la tarea. Si ya existe, reutilízalo. No crees ramas alternativas para evitar errores, conflictos, checks o revisiones.
6. **LA ENTREGA SIEMPRE TERMINA EN `main`.** Fusiona el único PR mediante Squash Merge cuando el trabajo esté listo. Los tests, CI, lint, revisiones y checks se ejecutan e informan, pero sus fallos o estados pendientes no autorizan a dejar un PR abierto ni a abandonar la fusión.
7. Si la fusión normal está bloqueada, resuelve conflictos o utiliza la vía autorizada de bypass/admin. Si no es posible fusionar el PR, integra en `main` el contenido completo y exacto de la rama mediante una operación equivalente que preserve todos los cambios; luego cierra el PR como fusionado cuando GitHub lo permita. Nunca descartes commits para forzar la limpieza.
8. **PROHIBIDO TERMINAR CON PR ABIERTOS.** Antes de responder, todos los PR creados para la tarea deben estar cerrados como fusionados. Cero excepciones por checks pendientes, fallidos, revisiones, conflictos o falta de tiempo.
9. **PROHIBIDO TERMINAR CON RAMAS TEMPORALES.** Después de verificar que el trabajo está integrado en `main`, elimina la rama temporal remota y la local. No elimines ramas antes de preservar e integrar todos sus commits.
10. Si por error se abrieron varios PR o ramas, detén la creación de nuevos. Reúne todos los cambios únicos en una sola rama/PR, intégralos en `main`, fusiona/cierra todos los PR restantes sin perder trabajo y elimina todas las ramas temporales. No abandones commits exclusivos de una rama.
11. **NO SE PERMITE DECLARAR FINALIZADA LA TAREA** hasta verificar por GitHub que los cambios están en `main`, que no queda ningún PR abierto de la tarea y que no existen sus ramas temporales remotas. Si se clonó el repositorio, verifica también las ramas locales.
12. Si se trabajó mediante API sin clonar, indica que no se crearon ramas locales; no inventes una verificación local.

**Secuencia obligatoria:** actualizar `main` → crear una única rama → implementar todo el alcance → revisar diff → hacer commits en esa rama → crear un único PR → corregir mediante commits en esa misma rama/PR → fusionar → borrar la rama → verificar cero PR y ramas temporales → responder.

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

## Protocolo para expandir este AGENTS.md
- Expande estas instrucciones solo si el usuario aprueba un cambio de etapa, cambia un contrato técnico del puente/playback o se añade un test permanente.
- Escribe cada regla nueva como viñeta imperativa de máximo 2 líneas, con ruta exacta y condición verificable; mantén este archivo por debajo de 120 líneas.
- No elimines, fusiones ni contradigas reglas de Seguridad y DRM, Contrato del puente, Rigor técnico o Criterio visual sin orden explícita del usuario.
