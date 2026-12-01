# Instrucciones del proyecto

- Mantén la POC de reproducción en `web/`, el complemento Firefox en `extension/`, las pruebas de desarrollo aisladas en `diagnostics/` y la evidencia histórica en `docs/`.
- El contrato local del puente es `http://localhost:8080/web/player.html` (también `127.0.0.1`). Si cambia esa ruta, actualiza juntos `extension/manifest.json`, `local-bridge.js`, `background.js`, `popup.html` y el README.
- Nunca agregues bearer, cookies, secretos Basic, respuestas de licencia, claves DRM, archivos HAR, manifiestos firmados ni segmentos al repositorio. Los tokens observados permanecen solo en `browser.storage.session`.
- No afirmes que la renovación directa funciona en Firefox real hasta registrar una prueba de sesión que lo confirme. Distingue pruebas simuladas, resultados del usuario y comprobaciones de red observadas.
- Mantén los destinos de red y tipos de mensaje limitados a los necesarios para playback, manifiesto, CDN, licencia y subtítulos. No amplíes permisos del complemento sin justificar su función.
- Antes de publicar cambios, comprueba sintaxis de los scripts, el JSON del manifiesto, `extension/tests/auth-refresh.cjs` y las rutas servidas. Actualiza `docs/RESULTADOS_POC.md` cuando un resultado real cambie la conclusión técnica.
- El alcance actual es reproducción integrada. Salas, sincronización y persistencia pertenecen a una etapa posterior.
