# Automatizaciones de GitHub Actions

Los workflows `CI` validan y despliegan; los workflows `Release` distribuyen versiones.

## Workflows

- **CI | Validar y desplegar GitHub Pages** — `.github/workflows/deploy-pages.yml`: valida JavaScript, manifiestos y pruebas; después construye y despliega el reproductor.
- **Release | Enviar versiones de Firefox a Mozilla AMO** — `.github/workflows/publish-firefox-amo.yml`: PAUSADO. No tiene disparadores automáticos y su job está bloqueado, incluso si se ejecuta manualmente. No reactivar sin autorización explícita.
- **Release | Publicar versiones aprobadas en GitHub** — `.github/workflows/publish-github-release.yml`: distribuye en GitHub paquetes que Mozilla ya aprobó. No envía versiones a AMO.

## Estado de Firefox

- La versión `0.1.32` ya fue registrada en AMO antes de esta pausa. Su revisión depende de Mozilla y este repositorio no puede cancelarla.
- No se enviarán versiones posteriores mientras el workflow de AMO permanezca pausado.
- Mantener alineadas las versiones de Firefox, Chrome y `extension/shared/copy.es.json`. No incrementar el número salvo petición explícita del usuario.
- Los cambios de código y las validaciones pueden continuar en GitHub sin generar una nueva versión de extensión.

## GitHub Releases

- Este workflow solo publica paquetes que Mozilla ya marcó como públicos; no solicita revisiones ni envía versiones a Firefox.
- Consulta todas las páginas del historial público de AMO y procesa las versiones públicas posteriores a `0.1.23`, en orden ascendente.
- Descarga el paquete firmado desde AMO, comprueba la versión, el ID de Firefox y la firma, y calcula SHA-256.
- Crea un snapshot basado en `main` con los workflows actuales y las carpetas de extensión tomadas del commit que introdujo esa versión.
- El cuerpo del release enlaza el commit original. Si la publicación ya existe, solo agrega el XPI si falta.

## Reintentos y comprobaciones

- Los `--retry 5` de `curl` reintentan fallos transitorios de red; no son intentos de publicación ni sustituyen la revisión de Mozilla.
- Las 15 comprobaciones de Pages esperan a que GitHub termine de indexar el artefacto. No son 15 despliegues.
- Hay un solo workflow de GitHub Pages en `.github/workflows/`.
- Si AMO rechaza una versión o devuelve un estado inesperado, el workflow de publicación falla para que se revise en el panel de Mozilla.

## Ejecución manual

En GitHub: **Actions** → seleccionar el workflow → **Run workflow**.

- **CI | Validar y desplegar GitHub Pages**: valida y despliega el reproductor.
- **Release | Publicar versiones aprobadas en GitHub**: recupera publicaciones de versiones que Mozilla ya aprobó.
- **Release | Enviar versiones de Firefox a Mozilla AMO**: pausado y bloqueado; no envía nada aunque se intente ejecutar manualmente.

Los secretos `AMO_JWT_ISSUER` y `AMO_JWT_SECRET` solo se necesitarán si el envío a AMO se reactiva.