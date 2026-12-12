# Automatizaciones de GitHub Actions

Los nombres de los workflows siguen dos grupos: `CI` para validación/despliegue y `Release` para distribución de versiones.

## Workflows

- **CI | Validar y desplegar GitHub Pages** — `.github/workflows/deploy-pages.yml`: valida JavaScript, manifiestos y pruebas; después construye y despliega el reproductor. El disparador manual puede validar otras ramas, pero el despliegue solo se ejecuta cuando la referencia es `main`.
- **Release | Enviar versiones de Firefox a Mozilla AMO** — `.github/workflows/publish-firefox-amo.yml`: envía en orden la siguiente versión que AMO todavía no recibió, usando el código del commit que la introdujo.
- **Release | Publicar versiones aprobadas en GitHub** — `.github/workflows/publish-github-release.yml`: consulta el historial público de AMO y crea o completa las publicaciones de GitHub con el XPI firmado de cada versión aprobada.

## Flujo de publicación Firefox

1. Cada cambio de versión en `extension/shared/copy.es.json` dispara el workflow de AMO.
2. También se ejecuta cada 20 minutos y puede iniciarse manualmente. Así recupera versiones aunque GitHub haya reemplazado una ejecución pendiente o una ejecución anterior haya fallado.
3. El workflow consulta AMO y compara la última versión pública con el historial Git. Envía únicamente la siguiente versión faltante, en orden.
4. Si AMO ya recibió esa versión y sigue en revisión, no la vuelve a enviar. La siguiente ejecución programada vuelve a comprobar el estado.
5. `web-ext sign` confirma el envío, no la aprobación. Una versión solo se considera pública cuando AMO informa `file.status = public`.

El orden evita saltarse versiones si se realizan varios incrementos seguidos. El paquete se construye desde el commit de esa versión, no desde el código más reciente de `main`.

## Flujo de GitHub Releases

- Se ejecuta cada 30 minutos, al cambiar la versión y manualmente.
- Consulta todas las páginas del historial público de AMO; no depende solo de la versión actual del manifiesto.
- Recupera versiones públicas posteriores a `0.1.23`, en orden ascendente. Esto permite completar publicaciones antiguas que nunca llegaron a GitHub.
- Descarga el paquete firmado desde AMO, comprueba la versión, el ID de Firefox y la firma, y calcula SHA-256.
- Crea un snapshot basado en `main` con los workflows actuales y las carpetas `extension/firefox`, `extension/chrome` y `extension/shared` tomadas del commit que introdujo esa versión. Así el tag conserva el código exacto de la extensión sin modificar workflows históricos.
- El cuerpo del release enlaza el commit original de la versión. Si la publicación ya existe, solo agrega el XPI si falta; no duplica recursos existentes.
- No espera 24 horas: la aprobación pública de AMO es la condición necesaria para distribuir el XPI.

## Reintentos y comprobaciones

- Los `--retry 5` de `curl` reintentan fallos transitorios de red al consultar AMO o descargar el XPI. No son intentos de publicación ni sustituyen la revisión de Mozilla.
- Las 15 comprobaciones de Pages esperan a que GitHub termine de indexar el artefacto subido. No son 15 despliegues.
- Hay un solo workflow de GitHub Pages en `.github/workflows/`; no se mantiene un segundo despliegue duplicado.
- Si AMO rechaza una versión o devuelve un estado distinto de pendiente/pública, el workflow falla con el estado para que se revise en el panel de desarrolladores de Mozilla.

## Ejecución manual

En GitHub: **Actions** → seleccionar el workflow correspondiente → **Run workflow**.

- Para enviar la siguiente versión faltante o comprobar si una versión ya enviada fue aprobada, ejecutar **Release | Enviar versiones de Firefox a Mozilla AMO**.
- Para recuperar las publicaciones públicas que falten en GitHub, ejecutar **Release | Publicar versiones aprobadas en GitHub**.
- Para validar y desplegar el reproductor, ejecutar **CI | Validar y desplegar GitHub Pages**.

Los secretos requeridos por el envío a AMO son `AMO_JWT_ISSUER` y `AMO_JWT_SECRET`.
