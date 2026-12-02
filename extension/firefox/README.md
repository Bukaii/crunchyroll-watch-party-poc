# Complemento Firefox

El icono `watchparty.` de la barra y del administrador se genera desde `extension/icons/watchparty-mark.svg`. Para regenerar los PNG de ambos navegadores, ejecuta `node extension/icons/build-icons.cjs` desde la raíz del repositorio.

El complemento inyecta el puente solo en estos reproductores:

- Local: `http://localhost:8080/web/player.html`, `http://127.0.0.1:8080/web/player.html`, y los mismos hosts en el puerto `8081`.
- GitHub Pages: <https://bukaii.github.io/crunchyroll-watch-party-poc/player.html>.

Carga temporalmente `manifest.json` desde `about:debugging#/runtime/this-firefox`. El permiso de GitHub Pages queda limitado a la página anterior; el resto de las rutas de ese dominio no recibe el puente.
