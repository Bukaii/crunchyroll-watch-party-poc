# Complemento Chrome

Los textos compartidos, el nombre y la descripción del complemento se mantienen en `extension/shared/copy.es.json`. Para generar los archivos de ambas variantes y sus iconos, ejecuta `node extension/build.cjs` desde la raíz del repositorio.

El complemento inyecta el puente solo en estos reproductores:

- Local: `http://localhost:8080/web/player.html`, `http://127.0.0.1:8080/web/player.html`, y los mismos hosts en el puerto `8081`.
- GitHub Pages: <https://bukaii.github.io/crunchyroll-watch-party-poc/player.html>.

Carga temporalmente el directorio `extension/chrome` desde `chrome://extensions` con el modo para desarrolladores. El permiso de GitHub Pages queda limitado a la página anterior; el resto de las rutas de ese dominio no recibe el puente.

## Panel lateral y detección nativa

El botón de la extensión abre el panel lateral `sidebar/panel.html`. Desde allí se puede consultar el estado de sesión, activar o pausar el complemento y borrar los datos temporales. El panel también muestra información de solo lectura del reproductor detectado en una página de episodio con o sin prefijo de idioma.

El monitor observa el elemento de video y sus eventos; no inserta controles ni modifica la página. Solo conserva en `chrome.storage.session` el estado mínimo del reproductor asociado a la pestaña. La detección requiere que el complemento esté activado. Se requiere Chrome 114 o posterior por la API Side Panel. La detección no implica sincronización ni control remoto.
