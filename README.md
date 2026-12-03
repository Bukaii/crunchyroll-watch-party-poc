# Crunchyroll Watch Party POC

Reproductor web local con Shaka Player y Widevine, conectado a la sesión de Firefox mediante un complemento. La reproducción usa la cuenta y el servicio oficiales del usuario.

## Estado

| N.º | Área | Estado | Resultado comprobado | Evidencia |
| ---: | --- | --- | --- | --- |
| 01 | Reproducción | Confirmado por el usuario | El episodio se reprodujo en Firefox desde la página local con Shaka y Widevine. | [Resumen](docs/RESULTADOS_POC.md#reproducción-de-la-poc) |
| 02 | Audio | Confirmado por el usuario | Se cambiaron y reprodujeron las versiones japonesa, inglesa y tamil. | [Resumen](docs/RESULTADOS_POC.md#reproducción-de-la-poc) |
| 03 | Subtítulos | Confirmado por el usuario | Se cargaron y seleccionaron subtítulos; el estilo visual se ajustó en la POC. | [Resumen](docs/RESULTADOS_POC.md#reproducción-de-la-poc) |
| 04 | Búsqueda y episodios | Usado en la POC | Se buscaron series y se cargaron temporadas y episodios. La restauración desde un enlace directo aún no se confirmó tras los últimos cambios. | [Resumen](docs/RESULTADOS_POC.md#búsqueda-y-episodios) |
| 05 | Sesión | Captura confirmada; renovación no verificada | El bearer capturado permitió el playback. La renovación automática al caducar no se ha confirmado en Firefox real. | [Resumen](docs/RESULTADOS_POC.md#sesión-y-renovación) |
| 06 | Límite 4294 | Bloqueo local implementado | Crunchyroll devolvió 4294 y un intervalo de espera. El código pausa solicitudes de la POC durante ese intervalo; el acceso oficial seguía limitado en el último reporte. | [Resumen](docs/RESULTADOS_POC.md#límite-de-solicitudes) |
| 07 | Controles y preferencias | Implementados | Selector de calidad, audio y subtítulos; preferencias de pistas guardadas en el navegador; el popup pausa/reactiva el complemento y borra su sesión temporal al apagarlo. | [Código](web/player.js) |
| 08 | Salas y sincronización | No implementadas | Esta versión es un reproductor local de una sola persona; no incluye salas, chat ni sincronización entre espectadores. | [Interfaz](web/player.html) |

Los estados distinguen observaciones del usuario de comprobaciones locales; no implican una nueva prueba de regresión de cada función.

## Descargas

La última versión estable está disponible en [GitHub Releases](https://github.com/Bukaii/crunchyroll-watch-party-poc/releases/latest). Para Firefox, descarga el archivo `.xpi` desde la sección **Assets** de la versión más reciente. El paquete se publica después de comprobar que coincide con la versión aprobada y firmada en Mozilla Add-ons.

## Ejecutar localmente

1. En Firefox, abre `about:debugging#/runtime/this-firefox` y carga `extension/firefox/manifest.json` como complemento temporal.
2. Desde la raíz del repositorio, inicia el servidor:

   ```powershell
   python -m http.server 8080 --bind 127.0.0.1
   ```

3. Inicia sesión en Crunchyroll en ese mismo perfil de Firefox y abre <http://localhost:8080/web/player.html>.

Al pie del reproductor está el enlace discreto **Pruebas**. Abre el mismo reproductor en modo de prueba con fragmentos de *Sita Sings the Blues* y de los episodios 3 y 4 de *Morevna*, asignados a temporadas y episodios. Los archivos se cargan desde `web/assets/lab/` sin consultar servicios de streaming; las fuentes y licencias están en [atribuciones](web/assets/lab/ATTRIBUTION.md). Al escribir una búsqueda de anime, vuelve al modo normal de Crunchyroll.

El puente también acepta `127.0.0.1` y el puerto `8081`. El complemento temporal se elimina al cerrar Firefox.

## Publicación en GitHub Pages

El workflow [Deploy GitHub Pages](.github/workflows/deploy-pages.yml) valida ambos complementos y publica `player.html`, los scripts/estilos y los fragmentos de prueba al hacer push a `main` o al ejecutarlo manualmente. La página queda en <https://bukaii.github.io/crunchyroll-watch-party-poc/player.html>. Firefox y Chrome admiten ese origen solo en la ruta del reproductor; las rutas locales siguen habilitadas. La primera vez, configura **Settings → Pages → Build and deployment → Source: GitHub Actions**.

Para cargar la variante Chrome durante desarrollo, abre `chrome://extensions`, activa **Modo de desarrollador** y pulsa **Cargar descomprimida** sobre `extension/chrome/`. Esta variante usa Manifest V3 y todavía no se ha probado en Chrome real; cargarla para desarrollo no implica aprobación de Chrome Web Store.

## Flujo técnico

1. El complemento observa solicitudes oficiales de `/accounts/v1/me` y `/playback/v3/{id}/web/{cliente}/play`, y conserva el encabezado bearer en `browser.storage.session`. La página local no recibe ese valor.
2. Al solicitar un episodio, el complemento pide los datos de playback y mantiene los tokens de esa sesión en el almacenamiento temporal de Firefox. El catálogo se cachea sin credenciales en el perfil durante 24 horas para búsquedas, 7 días para temporadas y 12 horas para episodios; una respuesta vencida puede reutilizarse durante fallos o cooldown hasta 30 días. Los enlaces con episodio no inician playback automáticamente al recargar.
3. Shaka carga el manifiesto y los segmentos. El complemento limita los destinos a Crunchyroll y a los CDN anunciados por la sesión, y no adjunta el bearer a los segmentos CDN.
4. Shaka envía el desafío EME al complemento; Firefox entrega la respuesta al CDM Widevine. La POC no extrae claves DRM.
5. Ante `429`/`4294` de catálogo, playback, liberación, licencia o recursos, el complemento respeta `Retry-After` y persiste localmente la pausa para bloquear nuevas solicitudes de playback y catálogo no cacheado incluso tras reiniciar Firefox. También serializa inicios de playback simultáneos entre pestañas del mismo perfil.
6. El progreso se guarda por primera vez a los dos minutos y luego en lotes como máximo cada diez minutos por perfil (hasta seis veces por hora). También se intenta guardar al pausar, salir de la pestaña o cambiar de episodio. Al terminar el video se encola una marca de visto, con una separación mínima de dos minutos. Los eventos del reproductor se leen localmente; no producen una petición por segundo. Las escrituras respetan el cooldown y se agrupan entre pestañas del perfil.

## Archivos principales

| Ruta | Contenido |
| --- | --- |
| `web/` | Página, reproductor Shaka, controles y estilos. |
| `web/player-test-mode.js` | Catálogo local y modo de prueba integrados en la página principal. |
| `.github/workflows/deploy-pages.yml` | Validación y publicación de `web/` en GitHub Pages. |
| `extension/firefox/README.md`, `extension/chrome/README.md` | Orígenes admitidos e instalación por navegador. |
| `extension/firefox/` | Complemento Firefox y configuración AMO. |
| `extension/chrome/` | Port Chrome MV3 del complemento; aún requiere prueba en Chrome real. |
| `extension/icons/` | Marca vectorial y generador de iconos PNG para ambos navegadores. |
| `diagnostics/firefox-extension-tests/` | Pruebas locales del background y el puente Firefox. |
| `diagnostics/` | Experimentos aislados que no forman parte del flujo de reproducción. |
| `docs/RESULTADOS_POC.md` | Evidencia e historial de las pruebas. |

Comprobaciones locales disponibles:

```powershell
node --check web/player.js
node --check web/player-controls.js
node --check extension/firefox/background.js
node --check extension/chrome/background.js
node diagnostics/firefox-extension-tests/auth-refresh.cjs
node diagnostics/firefox-extension-tests/local-origin.cjs
node diagnostics/firefox-extension-tests/toggle.cjs
```

## Alcance y licencia

Proyecto independiente, no afiliado ni respaldado por Crunchyroll. No incluye ni aloja episodios; el acceso y playback dependen de Crunchyroll y de los permisos de la cuenta. La [licencia MIT](LICENSE) cubre el código y la documentación originales de este repositorio, no marcas, servicios, contenido ni dependencias de terceros.
