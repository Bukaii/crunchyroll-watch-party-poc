# DESIGN.md — watchparty.

## Alcance de esta especificación

Esta especificación define el sistema visual compartido de la portada pública, el reproductor y los paneles laterales nativos de las extensiones. La portada conserva una composición Dark-Mode SaaS / Developer Tool; el reproductor prioriza el video y el sidebar concentra el estado de sesión. Las referencias son patrones de composición, no identidades para copiar.

- **Layerwise:** hero centrado, producto visible desde el primer viewport y demostración de interfaz como foco.
- **Tale.dev:** narrativa breve, FAQ editorial y uso contenido de superficies.
- **Better Stack:** composición asimétrica, diagramas técnicos legibles y datos presentados como producto.

El sistema de diseño se aplica a `web/index.html`, `web/index.css`, `web/player.html`, `web/player.css` y `extension/{firefox,chrome}/sidebar/`. Los cambios de extensión se limitan a la apertura del panel lateral y a presentar metadatos no sensibles de sesión/sala; no se modifican los contratos WebSocket, el backend, la autenticación ni los flujos DRM.

## Identidad visual obligatoria

### Tipografía

- Fuente principal: **Plus Jakarta Sans**, pesos 400, 500, 600 y 700.
- Titulares: `letter-spacing: -0.04em`.
- **JetBrains Mono** se reserva exclusivamente para códigos de sala y métricas técnicas (tiempos, deriva, identificadores y valores de protocolo).
- No usar monoespaciada en navegación, títulos, párrafos ni etiquetas editoriales.
- Mantener fallback de sistema para ambas familias.

### Paleta grafito

| Token | Valor | Uso |
| --- | --- | --- |
| Fondo base | `#09090b` | Lienzo principal |
| Superficie elevada | `#101014` | Paneles y ventanas |
| Superficie secundaria | `#15151b` | Controles, bloques internos y hover |
| Borde | `1px solid rgba(255, 255, 255, 0.08)` | Separación de superficies |
| Texto principal | `#f4f4f5` | Títulos y contenido principal |
| Texto secundario | `#a1a1aa` | Descripciones y metadatos |
| Acento | `#f47521` | Exclusivamente botones primarios e indicadores activos |

No usar el naranja para decorar subtítulos, iconos, bordes generales o elementos inactivos. Los estados técnicos adicionales deben mantener una codificación semántica discreta y no competir con el acento.

## Reglas de composición

### Regla anti-texto-plano

Queda prohibido crear tarjetas o secciones que contengan solo un título y un párrafo. Cada módulo visual debe incluir una maqueta de UI real construida en HTML/CSS/SVG: ventanas con cabecera, controles de video, barras de sincronización, burbujas de chat, indicadores de sesión, diagramas de almacenamiento o insignias de navegador.

Las maquetas deben comunicar una función real del producto. No usar ilustraciones abstractas sin relación con la interfaz ni capturas remotas.

### Prohibiciones

- Prohibidas las grillas simétricas de tres tarjetas iguales.
- Prohibidas las listas numeradas visuales `01 / 02 / 03`.
- Prohibidas las tarjetas anidadas sin una necesidad funcional.
- Prohibido el copy promocional que no describa una acción o un estado comprobable.
- No convertir cada bloque en una tarjeta independiente: alternar superficies, líneas, espacios y composición editorial.
- No inventar iconografía dentro de recuadros.

## Estructura obligatoria de la portada

El orden del documento es fijo:

1. **Navbar minimalista:** marca tipográfica `watchparty.` a la izquierda, enlaces discretos y píldora `POC · Firefox & Chrome` con punto naranja.
2. **Hero centrado:** badge tipo píldora, titular compacto de dos líneas, subtítulo breve y barra de acción unificada. La barra contiene el botón `Crear sala`, el campo de código de seis caracteres y el botón `Unirse`. Debajo aparece una maqueta de sala en vivo, iluminada por un radial-gradient sutil. La ventana usa radio de 14px y borde de 1px; contiene reproductor a la izquierda, tiempo activo `00:14:22`, selector de pista/calidad, dos participantes sincronizados con deriva `0.04s` y chat a la derecha.
3. **Arquitectura asimétrica:** fila superior 58%/42% para sincronización en tiempo real y chat contextual; fila inferior 42%/58% para privacidad de sesión e instalación. La sincronización muestra dos líneas de tiempo paralelas y el marcador alineado Play/Pause/Seek. El chat muestra mensajes reales en burbujas sin tarjetas anidadas. Privacidad muestra `storage.session` aislado del servidor WebSocket y deja claro que ni contraseña ni Bearer se comparten. Instalación incluye pestañas seleccionables Firefox (`.xpi`) y Chrome/Edge (MV3), con enlaces de descarga directa. Los logos de Firefox, Chrome y Edge se incrustan como SVG inline en `web/index.html`, obtenidos de la biblioteca oficial SVGL; conservan su `viewBox`, usan IDs internos con namespace y no dependen de rutas ni peticiones externas.
4. **FAQ en dos columnas:** título fijo `Preguntas frecuentes` a la izquierda; acordeón nativo `<details>` a la derecha, con separadores finos. Debe explicar el alcance del modo espectador sin extensión y la caducidad de diez minutos.
5. **Cierre y footer:** banner con luz radial superior y acción inmediata para crear/entrar a una sala. Footer con enlaces al repositorio y una marca de agua `watchparty.` muy tenue.

## Comportamiento y contratos

- Conservar exactamente una instancia de `#create-room`, `#join-room-form`, `#room-code` y `#room-error`; `web/main.js` depende de esos selectores.
- El código de sala admite seis caracteres; la normalización y navegación siguen delegadas a `web/main.js`.
- Crear sala debe seguir abriendo `player.html?room=<código>`; unirse debe conservar el mismo contrato.
- Las pestañas de navegador deben ser accesibles por teclado y exponer el enlace de descarga correspondiente.
- FAQ mediante `<details>` nativo, sin dependencia JavaScript.
- Las maquetas de reproducción son demostrativas; no deben afirmar que existe una sesión real, participantes reales o una deriva medida en vivo.
- El modo espectador sin extensión debe describirse sin prometer reproducción multimedia: la presencia/chat pueden consultarse sin aportar una sesión; las operaciones de playback y relay que requieren Crunchyroll necesitan la extensión y sesión propia.
- La sala permanece en memoria y caduca diez minutos después de quedar sin participantes. No describirlo como expiración de la cuenta o de credenciales.
- Mantener el aviso de proyecto independiente y no afiliado ni respaldado por Crunchyroll.
- No agregar frameworks ni dependencias JavaScript. Las familias tipográficas se cargan desde Google Fonts con fallback local.

## Implementación y publicación

- `web/index.html` carga `web/index.css`; `home.css` deja de ser la hoja de estilos de la portada.
- `.github/workflows/deploy-pages.yml` debe validar la existencia de `web/index.css` y copiarlo al artefacto de Pages junto a `web/index.html` y `web/main.js`.
- Mantener rutas públicas, IDs y contratos funcionales del reproductor; los cambios visuales pueden actualizar sus hojas y scripts auxiliares sin alterar el flujo de reproducción.
- La portada pública se valida en escritorio. El reproductor adapta el chat debajo del video en móvil, como se especifica en «Aplicación al reproductor».

## Validación visual y funcional

- Confirmar orden de las cinco secciones, proporciones asimétricas 58/42 y 42/58, paleta, fuentes y radios especificados.
- Confirmar que cada módulo contiene una maqueta de UI y no solo título/descripción.
- Confirmar que no hay grillas de tres tarjetas iguales ni numeración 01/02/03.
- Confirmar que los cuatro selectores consumidos por `main.js` existen una sola vez y conservan sus tipos.
- Confirmar pestañas de instalación, enlaces Firefox XPI/Chrome ZIP, FAQ desplegable y aviso legal.
- Confirmar los SVG inline de Firefox, Chrome y Edge en la sección de instalación, sin etiquetas `<img>` ni rutas de assets para esos logos; comprobar que conservan `viewBox` y no colisionan sus IDs internos.
- Confirmar que no haya nombres personales en los datos ficticios de chat y participantes.
- Ejecutar el job de validación de `.github/workflows/deploy-pages.yml`, que incluye sintaxis JavaScript, integridad de recursos, manifiestos, pruebas CJS y archivos estáticos.
- La prueba de reproducción completa sigue requiriendo validación con navegadores y sesiones reales; una maqueta no constituye esa evidencia.

## Aplicación al reproductor

- `web/player.html` y `web/player.css` reutilizan la paleta grafito, Plus Jakarta Sans (400/500/600/700), JetBrains Mono para códigos/métricas, radios de 10–14px y bordes de 1px.
- La navegación superior contiene únicamente la marca, la búsqueda de anime/ID y el enlace discreto «Inicio». La cabecera del marco unificado agrupa el código de sala, la copia del enlace y el estado de conexión a la derecha; el título y episodio quedan a la izquierda.
- El marco ocupa hasta 1280px. En escritorio usa dos columnas paralelas: video flexible y chat de 340px, estiradas a la misma altura. Por debajo de 960px, el chat pasa debajo del video.
- El bloque de metadatos muestra una sola etiqueta «REPRODUCIENDO» y debajo el título de la serie junto al episodio activo. El código de sala no aparece junto al título.
- Los selectores de temporada y episodios comparten línea de etiquetas y línea base de controles de 38 px. El contador queda junto a «Episodios» y la selección numérica se presenta en una fila horizontal desplazable, sin una segunda fila de título del episodio.
- Sin `?room=XXXXXX` se muestran los controles para crear o unirse; con un código válido se ocultan. Se conserva el contrato `player.html?room=<código>`.
- No renombrar ni eliminar IDs, atributos ARIA, controles Shaka, selectores de pistas, subtítulos WebVTT, chat ni registro técnico consumidos por `web/player.js`.
- El estado de cabecera deriva del estado visible del chat y de la disponibilidad de extensión; no modifica el WebSocket.

## Aplicación al panel lateral nativo

- Firefox usa `sidebar_action.default_panel = "sidebar/panel.html"` y abre/alternar desde `browser.sidebarAction.toggle()`.
- Chrome/Edge MV3 requiere `sidePanel`, `side_panel.default_path = "sidebar/panel.html"` y `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`. La versión mínima de Chrome es 116.
- `extension/shared/sidebar/` es la fuente común; `extension/shared/build-copy.cjs` genera los tres archivos de panel en ambas variantes.
- El panel adapta la vista a la pestaña activa: Crunchyroll muestra sesión y episodio detectado; Watch Party muestra la sala y el estado booleano del puente; páginas externas muestran el estado de sesión y accesos rápidos.
- `CR_SIDEBAR_ROOM_STATUS` devuelve únicamente el código y booleanos derivados de la validez de la sesión local y la disponibilidad del relay; nunca devuelve `sessionKey`, Bearer, cookies, credenciales ni datos de licencia.
- El contador de vigencia usa una fecha límite local derivada de `expiresInSeconds` y se actualiza mientras el panel permanece abierto. Los cambios de pestaña y URL actualizan el contexto sin recargar el panel.
- Se conservan los controles rápidos para activar/desactivar y limpiar datos en Crunchyroll. El botón del reproductor reutiliza la sala vinculada o abre la página compartida; la vista externa incluye acceso a Crunchyroll para renovar la sesión.

## Validación del sistema compartido

- Confirmar tokens, tipografías, radios y bordes en reproductor y sidebar.
- Confirmar selectores de Shaka, controles, subtítulos, chat y logs; probar sin sala y con `?room=XXXXXX`.
- Confirmar Firefox `sidebar_action`, Chrome `sidePanel`, apertura desde el icono, los tres contextos de pestaña, el contador de vigencia y paridad byte a byte de los paneles.
- Confirmar que el background devuelve solo códigos de sala y que la UI no representa credenciales.
- Ejecutar el workflow completo y los tests `.cjs` de extensiones y salas.


### Ajustes de identidad y panel contextual (2026-12-12)

- La marca tipográfica usa `<span class="brand-dot">.</span>` con `#f47521` en portada, reproductor y sidebar.
- El encabezado `Reproduciendo` conserva el título de la serie. Las opciones del selector muestran títulos de temporada; si el proveedor devuelve el título de la serie como título de temporada, se presenta `Season N` sin alterar el ID de catálogo.
- El sidebar mantiene una tarjeta global `SESIÓN` visible en los tres contextos. Activar/desactivar y limpiar datos no dependen de la pestaña activa.
- La tarjeta contextual cambia entre Crunchyroll (episodio detectado y acceso a Watch Party), Watch Party (código y estado de sesión local/relay) y páginas externas (pasos y accesos directos). El contexto nunca oculta el estado global.
- Las superficies de sesión y contexto usan `#101014`, borde `rgba(255,255,255,0.08)`, radio 10px y padding 12px; la cabecera del sidebar no añade espacio superior excesivo.
- Firefox y Chrome consumen los mismos archivos HTML, CSS y JS generados desde `extension/shared/sidebar/`; no cambian contratos de autenticación, sala ni DRM.


### Marco unificado de sala y chat (2026-12-12)

- `web/player.html` envuelve reproductor y chat en `.live-room-window`: superficie `#101014`, radio 14px y borde `rgba(255,255,255,0.08)`, con separador vertical de 1px entre columnas.
- El marco y el contenedor de catálogo usan ancho máximo de 1280px y margen automático. `.live-room-content` usa `minmax(0, 1fr) 340px` con `align-items: stretch`; el chat y el video empiezan a la misma altura y comparten la altura de la fila.
- Por debajo de 960px, el chat se apila debajo del video. No se aplica un alto fijo a la columna de chat en escritorio.
- La cabecera muestra una sola etiqueta `REPRODUCIENDO` y debajo título/episodio; el código de sala, copia del enlace y estado quedan agrupados a la derecha.
- El registro técnico es hermano del marco, debajo de este, y conserva `#status` y `#copy-logs`; no participa de la altura de la grilla video/chat.
- Los controles Shaka y el panel de pistas conservan sus IDs; audio, subtítulos y calidad siguen gobernados por `player-controls.js` y `player.js`.
- El chat real y la maqueta secundaria comparten mensajes sin burbujas anidadas, avatar circular, metadatos compactos e input grafito con flecha. El contador de participantes solo muestra cantidades recibidas de una fuente real.
- Solo vídeo oculta el marco y la conversación sin cambiar la instancia Shaka ni los controles de reproducción.
- No se modifican contratos WebSocket, sala, relay, autenticación ni DRM.


### Componentes compartidos y controles (2026-12-12)

- `web/components.css` es la fuente única de tokens, tipografías, marca, marco `.watchparty-shell`, selectores grafito y componentes de chat. Las hojas de página contienen solo composición específica; no duplican estilos compartidos.
- Ambas páginas importan `components.css` después de su hoja específica. El chat externo usa fondo `#15151b`, borde `rgba(255,255,255,.08)` y radio 10px; el propio se alinea a la derecha, sin burbuja y con avatar circular.
- El chat real conserva `#chat-form` y `#chat-input`; `#chat-send` solicita el submit del formulario. Enter usa el submit nativo y se envía una única trama `CHAT_MESSAGE` por WebSocket.
- Audio, subtítulos y calidad son selectores nativos visibles con IDs `#audio-track`, `#text-track` y `#quality-track`; los listeners change de `player.js` permanecen intactos. Se elimina el panel Ajustes y sus listas paralelas.
- La cabecera muestra únicamente `#room-code-display`, sin la píldora duplicada «SALA».
- Temporada y episodios se agrupan en una barra grafito de 1280px; el selector nativo y la tira horizontal comparten altura de 36px y estado activo naranja discreto.
- El workflow de Pages valida y copia `web/components.css` al artefacto publicado; ningún recurso CSS importado queda fuera del despliegue.


### Recuperación de interfaz del reproductor (2026-12-12)

- `web/player.html` mantiene visible el espacio de trabajo al abrirse sin `?room=`; la ausencia de sala limita únicamente las operaciones que requieren WebSocket/relay, nunca detiene la inicialización del buscador, catálogo, chat o reproductor.
- La búsqueda superior es una acción local: el submit y Enter cancelan la navegación nativa y ejecutan el mismo flujo de búsqueda. No se reemplaza la URL ni se reconstruyen sus parámetros durante la búsqueda o la selección de episodios; el parámetro `room` y los demás parámetros permanecen intactos.
- No se muestra una tarjeta de entrada a sala encima del reproductor. La creación/unión de salas se inicia desde la portada; el reproductor conserva el código/estado de sala cuando corresponde.
- Los controles personalizados del video son los definidos por `#player-controls` y `web/player-controls.js`: Play/Pause, seek ±10s, volumen/mute con porcentaje, tiempo, fullscreen y Solo vídeo auto-ocultable. No sustituirlos por controles nativos ni por una barra simplificada.
- Los selectores Audio, Subtítulos y Calidad y el indicador Deriva permanecen debajo del video; no reintroducir el panel flotante de Ajustes.
- `diagnostics/firefox-extension-tests/player-room-search-controls.cjs` verifica los contratos de inicialización sin sala, submit/Enter, envío de chat por WebSocket y presencia/listeners de controles.




### Ajustes móviles de acciones y modo prueba (2026-12-12)

- Por debajo de 768px, la acción del Hero se apila: crear sala ocupa el ancho completo y el formulario de código mantiene un campo grafito diferenciado junto a Unirse; por debajo de 360px, Unirse pasa a una fila completa.
- El CTA inferior usa columna, separación de 12px, acción primaria a ancho completo y acción secundaria centrada; en escritorio conserva la alineación horizontal centrada.
- El diagrama de privacidad pasa a flujo vertical en teléfono: navegador, conector descendente con «SOLO EVENTOS» y detalle de eventos, y WebSocket; ambos extremos ocupan el ancho disponible.
- Solo vídeo permanece oculto hasta que `web/player-controls.js` detecta metadatos de un medio o una interfaz multimedia remota lista. El estado vacío no ofrece una acción sin efecto.
- `mode=test` se inicializa desde `web/player-loader.js` sin cargar `web/player.js` ni requerir extensión. La selección de temporada renderiza la tira de episodios y carga el primer fragmento en el arranque; los medios y subtítulos se resuelven desde `document.baseURI` para conservar el prefijo de GitHub Pages.
- Audio y Subtítulos permiten contraer su ancho y muestran elipsis para los textos de espera largos.

### Diseño responsive móvil y tablet (2026-12-12)

- Las hojas de portada y reproductor definen tablet entre 768px y 1024px, y móvil por debajo de 768px; los cambios son compositivos y conservan la estructura e identidad existentes.
- La portada conserva sus secciones y pasa sus grillas editoriales a una columna en teléfono; las anchuras se calculan desde el viewport y los elementos internos permiten encogerse y envolver texto sin ocultar desbordamientos.
- En tablet y teléfono, el reproductor coloca el video 16:9 antes del chat. El chat mantiene su flujo natural y no fija la altura del documento ni de la ventana.
- Los controles táctiles principales, el envío del chat y los selectores de pistas tienen objetivos de al menos 44px; los botones de episodios tienen 42px en teléfono.
- El viewport móvil declara viewport-fit=cover e interactive-widget=resizes-content; chat y controles respetan env(safe-area-inset-bottom) para dispositivos con áreas seguras.
- No se usa overflow-x: hidden como corrección de layout. Las grillas usan minmax(0, 1fr), los hijos flex/grid usan min-width: 0 y el texto largo puede envolver.
- La conexión WebSocket, los parámetros de conexión, las rutas relativas, los IDs y los contratos de reproducción no forman parte de esta adaptación.
- La validación responsive permanente comprueba breakpoints, viewport dinámico, safe areas, objetivos táctiles y la ausencia de reglas de ocultamiento horizontal.
