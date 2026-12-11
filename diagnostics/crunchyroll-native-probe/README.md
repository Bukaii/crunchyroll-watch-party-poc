# Crunchyroll Native Player Probe

Herramienta temporal de diagnóstico para la Fase 1. No forma parte de extension/firefox ni de extension/chrome y no modifica sus manifiestos.

## Qué hace

- Se inyecta en la página principal de Crunchyroll y en los frames que coincidan con www.crunchyroll.com o static.crunchyroll.com.
- Busca elementos HTML video en el documento y en shadow roots abiertos.
- Muestra estado, duración, posición, dimensiones, velocidad, disponibilidad de búsqueda y eventos de reproducción.
- Permite probar reproducción, pausa y saltos de 10 segundos únicamente al pulsar los botones del panel.\n- Lee el identificador de episodio de la ruta /watch/{episodeId} en la página principal y lo comunica al iframe para asociar el vídeo al episodio correcto; solo transmite ese identificador no sensible mediante postMessage.

## Qué no hace

- No realiza solicitudes de red.
- No lee ni almacena cookies, Bearer, Basic Auth, tokens, licencias, claves DRM ni URLs multimedia.
- No se conecta al backend ni crea salas.
- No modifica el historial de Crunchyroll ni marca episodios como vistos.
- No altera los paquetes instalables ni sus versiones.

## Instalar temporalmente

### Firefox

1. Abre about:debugging#/runtime/this-firefox.
2. Selecciona Cargar complemento temporal.
3. Selecciona diagnostics/crunchyroll-native-probe/manifest.json.

### Chrome

1. Abre chrome://extensions.
2. Activa Modo desarrollador.
3. Selecciona Cargar descomprimida.
4. Selecciona la carpeta diagnostics/crunchyroll-native-probe/.

Abre un episodio de Crunchyroll. Si el reproductor está dentro de un iframe de static.crunchyroll.com, el panel de control debe aparecer dentro de ese frame. El panel de la página principal puede indicar que no contiene un vídeo accesible; eso es esperado cuando el reproductor es cross-origin.

## Pruebas que deben registrarse

1. Cantidad de vídeos detectados en el frame que contiene el reproductor.
2. Si pausa y reproducción cambian el estado real del reproductor.
3. Si los saltos de 10 segundos generan seeking y seeked y cambian la posición.
4. Si el vídeo mantiene el control después de esperar y de navegar a otro episodio.
5. Si play() es rechazado, registrar el nombre del error sin incluir datos sensibles.

La prueba automatizada diagnostics/firefox-extension-tests/native-player-probe.cjs comprueba la configuración y la sintaxis, pero no sustituye una ejecución real en Firefox o Chrome.

## Límites conocidos

La detección de static.crunchyroll.com se basa en la estructura documentada por proyectos independientes y debe confirmarse en la sesión actual. Si Crunchyroll cambia el host del iframe, se deberá identificar el nuevo origen antes de ampliar los patrones. La visibilidad del panel puede verse afectada por fullscreen o por el aislamiento del reproductor.
