# DESIGN.md — watchparty.

## Objetivo

Definir una interfaz de extensión compacta, clara y orientada a la acción. El panel lateral debe sentirse como una herramienta de producto terminada, no como una página de diagnóstico ni una documentación incrustada.

## Auditoría del diseño existente

### Estructura actual

- Encabezado con marca y versión.
- Sección de sesión con indicador, dos párrafos de estado y una etiqueta redundante de credenciales.
- Un desplegable de privacidad largo, ubicado antes de las acciones.
- Dos botones con etiquetas extensas que pueden saltar de línea.
- Sección de Crunchyroll nativo compuesta por texto y una lista de tres propiedades.
- Sección de Watch Party externo que solo explica que la modalidad sigue disponible.
- Footer en el flujo normal del documento, sin anclaje inferior.
- El reproductor no tiene representación visual, portada, barra de progreso ni jerarquía entre título, estado y metadatos.

### Problemas detectados

- Jerarquía débil: títulos, estados, explicaciones y acciones compiten por atención.
- Demasiado texto secundario y repetición de información.
- Los botones se envuelven por falta de prioridad, ancho y etiquetas concisas.
- El apartado de privacidad no parece interactivo y aparece antes de las acciones principales.
- El bloque de reproductor no se percibe como reproductor: solo muestra texto y filas.
- La sección de modalidad externa no aporta una acción dentro de este panel.
- El footer no queda al final cuando el contenido es corto.
- La interfaz no distingue suficientemente datos principales, metadatos y estados.

## Dirección visual

### Referencias estudiadas

- Linear ([actualización de interfaz](https://linear.app/changelog/2026-03-12-ui-refresh) y [proceso de rediseño](https://linear.app/now/behind-the-latest-design-refresh)): reducción de ruido visual, jerarquía consistente, navegación y controles compactos, superficies menos prominentes que el contenido principal.
- Vercel Geist ([sistema](https://vercel.com/geist/introduction) y [tipografía](https://vercel.com/geist/typography)): escala tipográfica pequeña pero legible, títulos con peso, metadatos diferenciados y números alineados.
- shadcn/ui ([sidebar](https://ui.shadcn.com/docs/components/base/sidebar)): estructura de sidebar con encabezado, contenido y footer separados; el contenido puede crecer sin empujar el footer fuera de su lugar.
- Raycast ([preferencias de interfaz](https://manual.raycast.com/settings)): densidad configurable y presentación compacta de controles y resultados.

Estas referencias inspiran principios, no una copia literal de sus marcas ni componentes.

### Principios obligatorios

1. **Primero la acción:** el estado de sesión y sus controles deben entenderse de inmediato.
2. **Una jerarquía por nivel:** marca, sección, estado/título, metadatos. No usar el mismo peso para todo.
3. **Densidad útil:** quitar frases que repiten lo que la interfaz ya demuestra. No dejar huecos ni rellenarlos con texto explicativo.
4. **Controles en una línea:** etiquetas cortas, botones de altura consistente y distribución flexible sin saltos evitables.
5. **El reproductor debe parecer un reproductor:** portada o arte visual, título, estado, barra de progreso y tiempos. No simular controles de reproducción que no existen.
6. **Estado real, no decorativo:** la barra representa currentTime/duration; si no hay video o duración, mostrar estado vacío y progreso indeterminado/oculto.
7. **Privacidad secundaria pero accesible:** aviso completo dentro de un disclosure claramente reconocible, con icono, indicador de expansión y foco visible. Nunca intercalarlo entre el estado y sus acciones.
8. **Footer persistente:** layout vertical con contenido flexible y footer empujado al borde inferior; el contenido principal puede desplazarse.
9. **Color con significado:** naranja para la acción primaria/activo; verde para conexión o reproducción confirmada; rojo solo para error/destructivo. El resto es neutral.
10. **Superficies planas:** separar mediante espaciado y líneas suaves. Evitar tarjetas anidadas, bordes en cada fila y sombras decorativas.
11. **Accesibilidad:** controles nativos, nombres accesibles, foco visible, contraste suficiente, aria-live para estados y role=progressbar para progreso.
12. **No añadir copy de marketing ni explicaciones de arquitectura al panel.**

## Estructura objetivo del panel

1. **Header:** marca a la izquierda, versión discreta a la derecha.
2. **Sesión:** estado compacto en una fila; detalle breve debajo solo si aporta información. Acción primaria Activar/Desactivar y acción secundaria Limpiar datos, en una sola línea.
3. **Reproductor:** estado en una etiqueta; bloque visual con portada del reproductor cuando exista, fallback gráfico local, título/ID, progreso y tiempos. Resolución y velocidad como metadatos discretos.
4. **Privacidad:** disclosure al final del contenido. El contenido legal sigue completo, pero cerrado por defecto y con altura de lectura controlada.
5. **Footer:** aviso de no afiliación, código fuente y versión, siempre abajo.

No mostrar una sección que únicamente informe que Watch Party externo sigue disponible. La modalidad externa continúa en su página propia.

## Comportamiento del reproductor

- Detectar rutas de episodio con y sin prefijo de idioma, por ejemplo /watch/ID/slug y /es-419/watch/ID/slug.
- Leer solo propiedades estándar del elemento video: estado, posición, duración, velocidad, dimensiones y portada declarada.
- No leer currentSrc, encabezados, cookies, tokens, licencias ni URLs de segmentos.
- La portada solo se usa en el panel local; validar HTTPS y host Crunchyroll antes de guardarla.
- No insertar controles en Crunchyroll ni llamar a play(), pause() o cambiar currentTime.
- Si no hay reproductor, mostrar un estado vacío claro; nunca inventar un título, una duración o un progreso.

## Tokens visuales

- Fondo: grafito casi negro, no negro absoluto.
- Superficie: una variación leve del fondo para el reproductor.
- Borde: gris de bajo contraste, usado para separar grupos.
- Texto primario: alto contraste.
- Texto secundario: gris legible, no lavado.
- Acento: naranja existente de watchparty.
- Tipografía: system UI; números de progreso con cifras tabulares.
- Radio: 6–8 px en controles y superficies; evitar píldoras excesivas.
- Movimiento: transiciones cortas y discretas; respetar prefers-reduced-motion.

## Fuera de alcance

- No rediseñar la página web externa ni el reproductor Shaka.
- No añadir controles de reproducción remotos.
- No alterar autenticación, licencias, recursos, caché, progreso o protocolo de salas.
- No agregar frameworks, dependencias ni fuentes remotas.
- No convertir el panel en una página de marketing.
- No diseñar una variante móvil independiente sin solicitud expresa.

## Validación de diseño

- Firefox y Chrome deben renderizar el mismo contenido y estilos compartidos.
- A 280–360 px de ancho, los botones principales permanecen en una línea.
- El footer queda abajo con poco contenido y sigue accesible al desplazar contenido largo.
- El aviso de privacidad se identifica visualmente como desplegable y conserva el texto completo.
- El progreso coincide con currentTime / duration; al no detectar video, la barra no muestra valores ficticios.
- Probar estado sin video, video en pausa, reproducción, finalizado, portada ausente y navegación SPA localizada.
- Ejecutar las pruebas CJS y la validación completa definida en AGENTS.md.
