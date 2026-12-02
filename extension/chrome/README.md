# Complemento Chrome

Los textos compartidos, el nombre y la descripción del complemento se mantienen en `extension/shared/copy.es.json`. Para generar los archivos de ambas variantes y sus iconos, ejecuta `node extension/build.cjs` desde la raíz del repositorio.

El complemento inyecta el puente solo en estos reproductores:

- Local: `http://localhost:8080/web/player.html`, `http://127.0.0.1:8080/web/player.html`, y los mismos hosts en el puerto `8081`.
- GitHub Pages: <https://bukaii.github.io/crunchyroll-watch-party-poc/player.html>.

Carga temporalmente el directorio `extension/chrome` desde `chrome://extensions` con el modo para desarrolladores. El permiso de GitHub Pages queda limitado a la página anterior; el resto de las rutas de ese dominio no recibe el puente.
