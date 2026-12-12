# DESIGN.md — watchparty.

## Alcance de esta especificación

Esta especificación reemplaza los criterios visuales anteriores de la portada pública `web/index.html`. Define una landing de producto Dark-Mode SaaS / Developer Tool, con una demostración de interfaz real y una jerarquía editorial compacta. Las referencias son patrones de composición, no identidades para copiar.

- **Layerwise:** hero centrado, producto visible desde el primer viewport y demostración de interfaz como foco.
- **Tale.dev:** narrativa breve, FAQ editorial y uso contenido de superficies.
- **Better Stack:** composición asimétrica, diagramas técnicos legibles y datos presentados como producto.

El alcance del rediseño es `web/index.html`, `web/index.css` y el ajuste de publicación/validación de Pages necesario para servir la nueva hoja de estilos. No modificar el reproductor, los contratos de sala, el backend, las extensiones ni los flujos de autenticación/DRM.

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
3. **Arquitectura asimétrica:** fila superior 58%/42% para sincronización en tiempo real y chat contextual; fila inferior 42%/58% para privacidad de sesión e instalación. La sincronización muestra dos líneas de tiempo paralelas y el marcador alineado Play/Pause/Seek. El chat muestra mensajes reales en burbujas sin tarjetas anidadas. Privacidad muestra `storage.session` aislado del servidor WebSocket y deja claro que ni contraseña ni Bearer se comparten. Instalación incluye pestañas seleccionables Firefox (`.xpi`) y Chrome/Edge (MV3), con enlaces de descarga directa.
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
- No cambiar las rutas ni los assets del reproductor.
- El diseño se valida en escritorio; no iniciar una adaptación móvil adicional sin solicitud. La estructura no debe impedir el reflow básico del contenido.

## Validación visual y funcional

- Confirmar orden de las cinco secciones, proporciones asimétricas 58/42 y 42/58, paleta, fuentes y radios especificados.
- Confirmar que cada módulo contiene una maqueta de UI y no solo título/descripción.
- Confirmar que no hay grillas de tres tarjetas iguales ni numeración 01/02/03.
- Confirmar que los cuatro selectores consumidos por `main.js` existen una sola vez y conservan sus tipos.
- Confirmar pestañas de instalación, enlaces Firefox XPI/Chrome ZIP, FAQ desplegable y aviso legal.
- Ejecutar el job de validación de `.github/workflows/deploy-pages.yml`, que incluye sintaxis JavaScript, integridad de recursos, manifiestos, pruebas CJS y archivos estáticos.
- La prueba de reproducción completa sigue requiriendo validación con navegadores y sesiones reales; una maqueta no constituye esa evidencia.
