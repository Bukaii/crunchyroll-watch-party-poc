# Instrucciones del proyecto

- Mantén la POC de reproducción en `web/`, un directorio por navegador dentro de `extension/`, las pruebas de desarrollo aisladas de los paquetes instalables y la evidencia histórica en `docs/`.
- El puente acepta solo `/web/player.html` en `localhost` o `127.0.0.1`, puertos `8080` y `8081`. Si cambia ese contrato, actualiza ambos manifiestos, `local-bridge.js`, `background.js`, `popup.html` y el README de cada navegador afectado.
- Nunca agregues bearer, cookies, secretos Basic, respuestas de licencia, claves DRM, archivos HAR, manifiestos firmados ni segmentos al repositorio. Los tokens observados permanecen solo en `browser.storage.session` en Firefox o `chrome.storage.session` en Chrome.
- No afirmes que la renovación directa funciona en Firefox real hasta registrar una prueba de sesión que lo confirme. Distingue pruebas simuladas, resultados del usuario y comprobaciones de red observadas.
- Mantén los destinos de red y tipos de mensaje limitados a los necesarios para playback, manifiesto, CDN, licencia y subtítulos. No amplíes permisos del complemento sin justificar su función.
- Antes de publicar cambios, comprueba sintaxis de los scripts, JSON de ambos manifiestos, `diagnostics/firefox-extension-tests/auth-refresh.cjs` y las rutas servidas. Actualiza `docs/RESULTADOS_POC.md` cuando un resultado real cambie la conclusión técnica. No afirmes que el port Chrome funciona hasta probarlo en Chrome real.
- El alcance actual es reproducción integrada. Salas, sincronización y persistencia pertenecen a una etapa posterior.
- Conserva el aviso de no afiliación en `README.md`, `web/player.html` y ambos `popup.html`. La licencia MIT se aplica al código y documentación originales del repositorio, no a marcas, contenido ni dependencias de terceros.

## Criterio visual de esta etapa

- El video es el centro de la página. Las herramientas de carga y diagnóstico deben quedar subordinadas a él.
- La marca es tipográfica mientras no exista una identidad diseñada. Evita iconos inventados dentro de recuadros y lemas sin función.
- Presenta estados técnicos en filas legibles con texto de estado. No conviertas cada paso en una tarjeta ni anides paneles solo para crear profundidad.
- Usa superficies sólidas y líneas para separar funciones. Reserva la transparencia y los degradados para los controles superpuestos al video, donde ayudan a leerlos.
- Usa el naranja para la acción principal y el estado activo; no como adorno de cada subtítulo o etiqueta.
- Cada texto visible debe ayudar a actuar o a entender el estado real. No agregues copy de marketing a la POC.
- Deja el diseño móvil para una indicación posterior del usuario.
