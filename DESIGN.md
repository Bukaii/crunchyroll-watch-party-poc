# DESIGN.md — Watch Party

## Objetivo y alcance

Definir una interfaz de utilidad para crear y gestionar salas de reproducción compartida. La experiencia debe sentirse como una aplicación en uso, no como una landing de marketing. La portada resuelve el acceso a salas y explica lo imprescindible; el reproductor prioriza el video y ofrece el chat como herramienta contextual.

Este documento es la fuente obligatoria de decisiones visuales para `web/index.html`, `web/home.css`, `web/player.html` y `web/player.css`. No se deben inferir preferencias estéticas adicionales ni sustituir estas decisiones por patrones de plantilla.

## Decisiones aprobadas

- Portada: dashboard de utilidad; el acceso a crear o unirse a una sala es la acción principal.
- Reproductor: video dominante con chat contextual, ocultable/expandible cuando la implementación lo permita sin alterar su contrato.
- Tipografía: **Plus Jakarta Sans**. Cargar la familia desde un proveedor estable, con fallback local sans-serif. Pesos: 400 para texto, 500 para controles y navegación, 600 para títulos secundarios, 700 para énfasis puntual. No usar pesos sintéticos innecesarios.
- Jerarquía equilibrada: títulos de sección aproximadamente 24–30 px; texto principal 15–16 px; texto auxiliar 12–14 px. El tamaño debe responder a la jerarquía funcional, no a una estética de hero gigante.
- Composición: paneles asimétricos y relaciones espaciales distintas según la función de cada sección.
- Densidad: intermedia; mantener información útil visible sin comprimirla ni dispersarla.
- Superficies: integración visual sobre una paleta grafito. El fondo, el reproductor y el chat deben diferenciarse con variaciones tonales cercanas y separadores discretos, no con cajas contrastantes.
- Referencias de dirección visual: [Vercel](https://vercel.com/) y [SyncUp](https://syncup.tv/). Se toman como referencias de claridad, tipografía, sobriedad y composición; no se copian literalmente sus layouts ni su identidad.
- Mantener el naranja existente como acento funcional para acciones primarias y estados activos.

## Prohibiciones explícitas

- No crear cuadrículas de tres tarjetas simétricas, bento grids ni filas de tres feature cards.
- No repetir la misma plantilla de sección cambiando únicamente el título, texto o icono.
- No usar titulares gigantes, lemas de marketing ni bloques hero de landing comercial.
- No usar listas numeradas decorativas `01 / 02 / 03` como recurso de composición.
- No convertir cada función, estado o instrucción en una tarjeta independiente.
- No crear contenedores cuadrados desconectados ni anidar paneles para simular profundidad.
- No inventar decisiones estéticas, iconografía decorativa, ilustraciones de relleno ni copy promocional.
- No añadir dependencias JavaScript ni frameworks para resolver presentación.

## Portada — `web/index.html` y `web/home.css`

- La primera pantalla debe funcionar como dashboard: marca y navegación compactas, acceso a salas claramente visible y contexto de conexión/uso estrictamente necesario.
- Crear sala y unirse con código deben formar una única zona de trabajo coherente, con jerarquía asimétrica; no dos tarjetas gemelas.
- Las instrucciones deben estar integradas en el flujo de uso y ocupar menos peso visual que las acciones.
- Las descargas y el estado del proyecto deben ser accesibles, pero secundarios. Usar composición editorial, filas, divisores y bloques de distinto ancho; no repetir tarjetas de características.
- El contenido debe describir capacidades y limitaciones reales. No presentar la POC como servicio oficial ni afirmar validaciones no realizadas.
- Conservar exactamente los IDs y contratos consumidos por `web/main.js`: `create-room`, `join-room-form`, `room-code` y `room-error`.

## Reproductor — `web/player.html` y `web/player.css`

- El video es el centro visual y funcional. No debe quedar reducido por cabeceras, paneles o información secundaria.
- La búsqueda y la navegación deben ser compactas y subordinadas al reproductor.
- El chat es contextual: integrado visualmente con el área de reproducción, con controles claros para acceder a él y retirarlo del foco cuando corresponda. No debe parecer una tarjeta independiente pegada al costado.
- Catálogo y selección de episodios son herramientas auxiliares; presentar estados y opciones como controles y filas, no como tarjetas repetidas.
- Los ajustes, registros y estados técnicos deben conservar su función y legibilidad, sin competir con el video.
- Mantener el comportamiento de Solo vídeo y todos los IDs, formularios, atributos ARIA, eventos y selectores que consume el JavaScript existente.
- No cambiar contratos de reproducción, Shaka, extensión, sala, sincronización o chat como parte del rediseño.

## Tipografía, color y geometría

- Cargar Plus Jakarta Sans en los pesos indicados y aplicar la familia coherentemente a portada y reproductor. Mantener fuentes monoespaciadas solo para códigos, IDs y datos técnicos.
- Usar una base grafito casi negra, superficies adyacentes ligeramente diferenciadas y texto primario/secundario con contraste legible.
- Preferir líneas finas, cambios tonales y espacio negativo controlado a bordes alrededor de cada elemento.
- Radios moderados y consistentes; evitar que cada elemento tenga un contenedor redondeado propio.
- No introducir degradados, transparencias o sombras como decoración. Solo usarlos cuando mejoren la legibilidad de controles sobre el video.
- Mantener estados de foco visibles y respetar `prefers-reduced-motion`.

## Validación obligatoria

- Verificar que no existan cuadrículas de tres tarjetas simétricas ni patrones de sección duplicados.
- Verificar que Plus Jakarta Sans y sus pesos declarados estén cargados y aplicados.
- Verificar que portada y reproductor usen una paleta grafito coherente y jerarquía equilibrada.
- Verificar que todos los IDs funcionales existentes sigan presentes y sean únicos.
- Verificar que el chat contextual y el modo Solo vídeo no rompan la estructura funcional.
- Ejecutar las pruebas y validaciones estáticas disponibles. La inspección visual en navegadores reales debe declararse pendiente si no se ejecuta.
