# Complemento Firefox

Los textos compartidos, el nombre y la descripción del complemento se mantienen en `extension/shared/copy.es.json`. Para generar los archivos de ambas variantes y sus iconos, ejecuta `node extension/build.cjs` desde la raíz del repositorio.

El complemento inyecta el puente solo en estos reproductores:

- Local: `http://localhost:8080/web/player.html`, `http://127.0.0.1:8080/web/player.html`, y los mismos hosts en el puerto `8081`.
- GitHub Pages: <https://bukaii.github.io/crunchyroll-watch-party-poc/player.html>.

Para desarrollo, carga temporalmente `manifest.json` desde `about:debugging#/runtime/this-firefox`; esa instalación se elimina al cerrar Firefox y hay que cargarla de nuevo al reiniciar. El permiso de GitHub Pages queda limitado a la página anterior; el resto de las rutas de ese dominio no recibe el puente.

## Actualizaciones desde AMO

Al cambiar la versión, actualiza el mismo número en `extension/firefox/manifest.json` y `extension/chrome/manifest.json`, y sube el commit a `main`. GitHub Actions enviará la nueva versión a la ficha existente de AMO. Mozilla todavía puede revisar la entrega antes de publicarla.

La primera vez, crea credenciales de API en el panel de desarrolladores de Mozilla y guárdalas en los secretos del repositorio GitHub como `AMO_JWT_ISSUER` y `AMO_JWT_SECRET`. No las guardes en el repositorio ni las compartas en mensajes.
