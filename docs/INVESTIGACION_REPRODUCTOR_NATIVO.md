# Investigación: reproductor nativo de Crunchyroll

Estado: investigación de Fase 1. No equivale a una validación en navegador real.

## Conclusión ejecutiva

La modalidad nativa puede coordinar reproductores independientes mediante el elemento HTML5 video de cada participante. El servidor de salas solo necesita intercambiar estado y órdenes; no necesita recibir vídeo, licencias ni credenciales de Crunchyroll.

La principal dificultad no es la API de vídeo: es localizar el reproductor en el frame correcto, asociarlo al episodio actual y seguir los cambios de navegación de la SPA.

## Hallazgo central: reproductor en iframe

Un proyecto independiente de extensión para Crunchyroll documenta que el reproductor puede estar en un iframe cross-origin servido desde static.crunchyroll.com, con una ruta player.html. Su implementación declara scripts de contenido para todos los frames y localiza el elemento video dentro del frame que lo contiene.

Referencia no oficial:
- https://github.com/Donatoni/crunchyroll-companion
- https://github.com/Donatoni/crunchyroll-companion/blob/main/README.md
- https://github.com/Donatoni/crunchyroll-companion/blob/main/src/content/player.ts

Consecuencia para este proyecto:
- Un script ejecutado únicamente en www.crunchyroll.com no puede asumir que tendrá acceso al elemento video de un iframe cross-origin.
- El script debe poder ejecutarse también en el origen real del iframe.
- all_frames=true no inyecta mágicamente en cualquier dominio: cada frame debe coincidir con los patrones permitidos.
- La prueba temporal contempla www.crunchyroll.com y static.crunchyroll.com, sin ampliar los manifiestos instalables.

La documentación oficial de Chrome confirma que all_frames evalúa cada frame de forma independiente y que el mundo ISOLATED es el predeterminado. También documenta MAIN, pero advierte que el código en MAIN puede ser observado o interferido por la página:
- https://developer.chrome.com/docs/extensions/reference/manifest/content-scripts

## Control de reproducción

El estándar HTMLMediaElement ofrece las operaciones necesarias:

| Necesidad | API del navegador | Observación |
| --- | --- | --- |
| Reproducir | video.play() | Devuelve una Promise; puede rechazarse por políticas de reproducción automática. |
| Pausar | video.pause() | Pausa el elemento; no necesita petición al servidor de salas. |
| Posición actual | video.currentTime | Segundos de reproducción. |
| Adelantar / retroceder | asignar video.currentTime | El navegador inicia una búsqueda; no garantiza que cualquier instante sea seekable. |
| Estado de pausa | video.paused | Estado local autoritativo del elemento. |
| Duración | video.duration | Puede ser NaN o Infinity mientras no haya metadatos o en medios en directo. |
| Inicio de búsqueda | seeking | La búsqueda comenzó. |
| Fin de búsqueda | seeked | La posición solicitada se alcanzó. |
| Final del episodio | ended | El elemento alcanzó el final del medio. |
| Reproducción efectiva | playing | El medio está listo para reproducirse tras una pausa o espera. |
| Espera de datos | waiting | La reproducción se detuvo temporalmente por falta de datos. |

Documentación MDN:
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/play
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/pause
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/currentTime
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/seeking_event
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/seeked_event
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/ended_event

Implicaciones:
- La orden remota play debe esperar y registrar el resultado de la Promise; no se debe asumir que se reprodujo.
- La sincronización debe basarse en eventos reales y lecturas de estado, no en asumir que enviar una orden equivale a ejecutarla.
- Para corregir una posición, hay que comprobar los rangos seekable y esperar seeked antes de considerar completada la corrección.
- Un participante puede estar pausado por buffering o por una restricción del navegador; eso no debe interpretarse automáticamente como una pausa del anfitrión.

## Identificación del episodio

La referencia más útil es el ID de episodio de la ruta de Crunchyroll, habitualmente con estructura /watch/{episodeId}. El proyecto independiente consultado detecta cambios de ruta de la SPA mediante History API, popstate y una comprobación periódica.

También documenta una limitación importante: el iframe del reproductor no necesariamente contiene el ID del episodio en su propia URL. Por eso la página principal comunica el ID actual al iframe mediante postMessage. El iframe valida el origen y el formato del identificador.

Referencia no oficial:
- https://github.com/Donatoni/crunchyroll-companion/blob/main/src/content/navigation.ts

Para metadatos adicionales, esa implementación consulta JSON-LD de tipo TVEpisode y usa elementos current-media-* como alternativa. La información debe considerarse dinámica y no contractual: Crunchyroll puede cambiar su DOM o los datos publicados.

Referencia no oficial:
- https://github.com/Donatoni/crunchyroll-companion/blob/main/src/content/meta.ts

Diseño propuesto para Watch Party:
- episodeId es la clave obligatoria para decidir si dos participantes pueden sincronizar tiempo.
- seriesId, seasonId y número de episodio son metadatos complementarios.
- Nunca usar el título visible como identidad primaria.
- Si no se puede confirmar el mismo episodeId, bloquear SEEK/PLAY sincronizados y solicitar que ambos usuarios abran el mismo episodio.

## Siguiente episodio y progreso visto

Documentación oficial de Crunchyroll:
- https://help.crunchyroll.com/hc/en-us/articles/22728708616852-Getting-started-on-Crunchyroll-website
- https://help.crunchyroll.com/hc/en-us/articles/31320247305748-How-do-I-mark-episodes-seasons-and-shows-as-watched

La ayuda oficial describe:
- Atajos de teclado para pausar, reproducir y saltar.
- Una opción Autoplay en los ajustes del reproductor.
- Una acción explícita Mark as Watched en el menú de episodios, temporadas y series.

Decisión de diseño:
- Para reproducción normal, usar el elemento video.
- Para siguiente episodio, observar la navegación y dejar que Crunchyroll aplique su propio Autoplay; si el anfitrión ordena cambiar, la navegación debe hacerse por la interfaz nativa cuando sea posible.
- Para progreso visto, no llamar a endpoints privados ni simular una acción de historial en la primera versión. Permitir que Crunchyroll actualice su progreso normal y comunicar el evento ended como señal de sala.
- No prometer que ended equivale siempre a marcado como visto: la persistencia del historial es responsabilidad del servicio y debe validarse por separado.

## Compatibilidad de extensión

Documentación oficial:
- https://developer.chrome.com/docs/extensions/reference/manifest/content-scripts

La estrategia de diagnóstico usa un manifiesto temporal con:
- all_frames=true.
- matches limitados a www.crunchyroll.com y static.crunchyroll.com.
- Permisos de host limitados a esos dos orígenes.
- Sin permisos de API, background worker ni solicitudes de red.

Se mantiene el Content Script en el mundo aislado. El intercambio de episodeId entre frames usa postMessage y solo transmite un identificador de episodio no sensible. Para una implementación definitiva habrá que validar el origen del padre y el formato del mensaje, y evitar confiar en mensajes que no provengan del frame esperado.

## Estado de la prueba del proyecto

Implementado en la rama phase-1/native-player-probe:
- Herramienta de diagnóstico temporal para Chrome y Firefox.
- Detección de video en el frame que ejecuta el script.
- Controles locales play, pause y saltos de 10 segundos.
- Lectura de paused, currentTime, duration, readyState, dimensiones y seekable.
- Observación de play, playing, pause, seeking, seeked, ended, waiting, stalled y error.
- Detección del episodeId en la ruta /watch/{episodeId} y comunicación al frame hijo.
- Prueba automatizada de manifiesto, alcance de hosts, controles y sintaxis.

La validación CI del commit e252387ee8284f1561504551de56a414f1c85a5d completó correctamente el job de validación; el job de despliegue quedó omitido por tratarse de una pull request.

## Pendiente de confirmar en navegador real

No se debe dar por probado todavía:
1. Que el reproductor de la cuenta actual siga dentro de static.crunchyroll.com.
2. Que el frame permita encontrar un video visible y con metadatos.
3. Que play() sea aceptado en el contexto real.
4. Que pause() detenga el vídeo visible y no un elemento auxiliar.
5. Que currentTime permita búsquedas reales durante la reproducción DRM.
6. Que el ID comunicado desde la página principal corresponda al episodio que reproduce el iframe.
7. Que el cambio de episodio SPA reutilice el mismo iframe o lo reconstruya.
8. Que ended y Autoplay se comporten igual en Firefox y Chrome.

Hasta contar con esa evidencia, el diagnóstico es una prueba de integración estática y automatizada, no una certificación del reproductor actual.
