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
- El video es el centro de la página. Las herramientas de carga y diagnóstico deben quedar subordinadas a él.
- La marca es tipográfica mientras no exista una identidad diseñada. Evita iconos inventados dentro de recuadros y lemas sin función.
- Presenta estados técnicos en filas legibles con texto de estado. No conviertas cada paso en una tarjeta ni anides paneles solo para crear profundidad.
- Usa superficies sólidas y líneas para separar funciones. Reserva la transparencia y los degradados para los controles superpuestos al video, donde ayudan a leerlos.
- Usa el naranja para la acción principal y el estado activo; no como adorno de cada subtítulo o etiqueta.
- Cada texto visible debe ayudar a actuar o a entender el estado real. No agregues copy de marketing a la POC.
- Deja el diseño móvil para una indicación posterior del usuario.

## Protocolo de ahorro de contexto y tokens
- No leas `docs/RESULTADOS_POC.md`, `web/assets/lab/`, `extension/icons/` ni experimentos aislados de `diagnostics/` salvo petición explícita del usuario.
- Para UI/Shaka trabaja solo en `web/`; para el puente trabaja solo en `extension/<navegador>/`; no abras ambos `background.js` salvo que cambie el contrato compartido.
- Antes de editar dos o más archivos, presenta un plan de hasta 5 líneas; realiza cambios mínimos y quirúrgicos, sin refactorizar código ajeno a la tarea ni extender explicaciones innecesariamente.

## Validación obligatoria antes de finalizar
- Ejecuta desde la raíz, en PowerShell, este único comando encadenado; valida todos los JS de primer nivel de `web/` y ambas extensiones, el backend de salas, los dos manifiestos y cada prueba CJS de extensión y salas presente en las carpetas indicadas:
```powershell
$ErrorActionPreference='Stop'; $js=@(Get-ChildItem web -File -Filter *.js)+@(Get-ChildItem extension/firefox,extension/chrome -File -Filter *.js)+@(Get-ChildItem diagnostics/watchparty-room-backend -File -Filter *.cjs); foreach($f in $js){node --check $f.FullName; if($LASTEXITCODE -ne 0){throw "Fallo de sintaxis: $($f.FullName)"}}; node -e "for(const f of ['extension/firefox/manifest.json','extension/chrome/manifest.json']) JSON.parse(require('fs').readFileSync(f,'utf8'))"; if($LASTEXITCODE -ne 0){throw 'JSON de manifiesto inválido'}; $tests=Get-ChildItem diagnostics/firefox-extension-tests,diagnostics/watchparty-room-tests -File -Filter *.cjs | Sort-Object FullName; foreach($t in $tests){node $t.FullName; if($LASTEXITCODE -ne 0){throw "Falló la prueba: $($t.FullName)"}}
```
- La carpeta de pruebas incluye actualmente `auth-refresh.cjs`, `local-origin.cjs`, `toggle.cjs`, `room-store.test.cjs`, `ws-server.test.cjs` y cualquier otro `.cjs` que se incorpore; no limites la ejecución a una lista fija.
- Añade pruebas de ida y vuelta para `RESOURCE_CHALLENGE`/`RESOURCE_RESPONSE` en `diagnostics/watchparty-room-tests/ws-server.test.cjs` cuando se modifique el relay de recursos.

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

## Flujo obligatorio de Git y Pull Requests
- Está prohibido hacer commits directos a `main` cuando el agente edite archivos mediante la API de GitHub; toda modificación debe entrar mediante un Pull Request.
- En cada tarea o turno que modifique archivos mediante la API de GitHub, crea automáticamente desde `main` una rama temporal `feat/<tema>`, `fix/<tema>` o `chore/<tema>`; realiza todos los commits exclusivamente allí (agrúpalos en un único commit cuando exista subida en lote).
- Abre un Pull Request de esa rama hacia `main`, con título y resumen claros; completa el ciclo sin esperar intervención manual cuando los controles del repositorio lo permitan.
- Fusiona obligatoriamente el Pull Request con `merge_method: "squash"` para dejar un único commit limpio en `main`; verifica que GitHub confirme el merge antes de continuar.
- Tras confirmar el `squash` merge, elimina inmediatamente la referencia remota `heads/<rama-temporal>` mediante la herramienta de GitHub para borrar referencias/ramas (`delete_reference` o equivalente); verifica que la referencia ya no exista antes de cerrar la tarea.
- Si el merge falla o no está permitido, conserva la rama y reporta el bloqueo sin escribir directamente en `main`.

## Protocolo para expandir este AGENTS.md
- Expande estas instrucciones solo si el usuario aprueba un cambio de etapa, cambia un contrato técnico del puente/playback o se añade un test permanente.
- Escribe cada regla nueva como viñeta imperativa de máximo 2 líneas, con ruta exacta y condición verificable; mantén este archivo por debajo de 120 líneas.
- No elimines, fusiones ni contradigas reglas de Seguridad y DRM, Contrato del puente, Rigor técnico o Criterio visual sin orden explícita del usuario.
