# DESIGN.md — Watch Party

## Propósito y alcance

Este documento es la fuente de verdad visual del proyecto. Se consulta antes de cambiar web/index.html, web/home.css, web/player.html, web/player.css o el panel de la extensión. Registra las referencias investigadas, las decisiones vigentes y los patrones que no deben reaparecer.

Las tres superficies tienen trabajos distintos:

- **Portada (web/index.html) — Persuade / explicar:** explicar qué resuelve Watch Party, qué necesita cada participante y cómo empezar. Debe presentar un proyecto real, no simular una página de marketing de una plataforma comercial.
- **Reproductor (web/player.html) — Operate / usar:** elegir contenido, reproducirlo, coordinar la sesión y conversar. El video y el estado de la sala son prioritarios.
- **Panel de extensión — Operate / conectar:** mostrar sesión, acciones, reproductor y privacidad sin competir con el navegador ni con el video.

## Verdad del producto

Watch Party coordina varias sesiones individuales de Crunchyroll dentro de una sala. Cada participante:

- usa su propia cuenta y navegador;
- necesita acceso al episodio;
- reproduce el contenido desde Crunchyroll;
- conserva el control de su sesión.

La sala comparte estado de reproducción y mensajes. No aloja episodios, no reemplaza Crunchyroll y no debe presentarse como una biblioteca o un servicio de streaming propio. Las extensiones Firefox y Chrome tienen procesos de distribución diferentes; Chrome requiere carga manual mientras no exista publicación en Chrome Web Store.

## Dirección visual vigente

### Tesis

**La sala alinea sesiones independientes sobre un mismo punto de reproducción.** La identidad visual nace de esa coordinación temporal, no de una plantilla SaaS, una colección de tarjetas ni una estética elegida por gusto supuesto del usuario.

El sistema gráfico toma como material la línea de tiempo de edición y la notación de sincronización audiovisual: pistas paralelas, marcas de tiempo, un cabezal de reproducción común y estados legibles. El elemento distintivo es el mismo punto de avance representado sobre varias sesiones.

No se debe convertir el sitio en un panel de control técnico. La línea de tiempo explica el mecanismo; el texto explica el producto; la interfaz real sigue siendo el centro del reproductor.

### Personalidad

- Precisa, audiovisual y directa.
- Contemporánea sin parecer una plantilla de startup.
- La riqueza visual vive en la representación del producto y en el contenido, no en los bordes, brillos o fondos de cada bloque.
- El sistema debe reconocerse por la coordinación de pistas y el uso consistente del tiempo, incluso sin el logotipo.

### Paleta

| Token | Valor | Uso |
|---|---|---|
| Fondo | #101b1e | Fondo general, con tinte frío muy bajo |
| Superficie | #172629 | Menús y superficies funcionales |
| Superficie elevada | #203337 | Selección y controles que requieren separación |
| Línea | #34484a | Separación estructural |
| Texto principal | #e8eee9 | Títulos y contenido |
| Texto secundario | #b1bfba | Descripciones y controles |
| Texto discreto | #879994 | Metadatos y notas |
| Acento | #f47521 | Acción primaria y cabezal de reproducción |
| Estado positivo | #9bb9aa | Conexión o reproducción activa, acompañado de texto |

El naranja no se usa como decoración de etiquetas. El acento identifica acciones o el punto de sincronización. Los estados nunca dependen solo del color.

### Tipografía

No usar system-ui como decisión tipográfica ni una sola familia genérica para todo.

- **Titulares y títulos de sección:** Bahnschrift, con Arial Narrow y Segoe UI como fallback. Peso 500; la jerarquía se logra con tamaño y espacio, no con peso 800.
- **Texto y controles:** Aptos, Segoe UI Variable, Segoe UI. Peso 400–500; cuerpo normal de 16px, interlineado aproximado 1.6.
- **Tiempo y valores temporales:** Cascadia Code, Consolas, con cifras tabulares. Usar mono solo para datos temporales o identificadores, no como disfraz de “tecnología”.
- Los titulares deben ajustar su escala al espacio disponible. El cuerpo debe conservar una medida de lectura cómoda (aprox. 60–70 caracteres por línea en columnas largas).
- No cargar fuentes externas ni añadir dependencias de tipografía sin una decisión y licencia documentadas. Los fallbacks deben ser legibles en Windows, macOS y Linux.

### Composición y ritmo

- Portada: composición asimétrica, titular y explicación a la izquierda; diagrama de sincronización amplio a la derecha. No usar un hero centrado apilado con blobs o una ventana flotante decorativa.
- Acceso a salas: dos acciones alternativas dentro de una misma banda editorial, separadas por espacio y una línea; no dos tarjetas independientes.
- Cómo funciona: secuencia vertical de tres filas conectadas por orden de lectura. Los números solo aparecen porque la secuencia sí importa.
- Capacidades: filas editoriales con títulos y descripciones. No convertir cada capacidad en una tarjeta idéntica.
- Descargas: filas por navegador con distribución y acción claramente diferenciadas. No tarjetas con icono circular, título y botón repetidos.
- Estado del proyecto: texto informativo sin contenedor de tarjeta.
- Separar grupos con espacio y líneas finas. Los contenedores solo se usan cuando aportan una relación funcional, no para encerrar cada fragmento de contenido.
- El espacio interior de un grupo es menor que el espacio entre grupos. No repetir el mismo layout en todas las secciones.
- Radios discretos en controles. No redondear toda la estructura.

### Portada

La portada debe responder, en este orden:

1. Qué hace Watch Party y qué mantiene independiente cada participante.
2. Cómo iniciar una sala o unirse a una existente.
3. Qué tiene que hacer cada participante para empezar.
4. Qué coordina la sala: selección de episodio, reproducción y chat.
5. Dónde descargar e instalar la extensión de cada navegador.
6. Qué está implementado y qué sigue siendo experimental.

El diagrama principal es conceptual y debe identificarse como tal. Tres pistas paralelas muestran sesiones independientes alineadas a un mismo punto. No debe sugerir que hay tres usuarios reales conectados ni que los datos son en vivo. La línea naranja y el cabezal son el único momento de color intenso.

### Reproductor

- El video ocupa la mayor parte del ancho útil y es el elemento dominante.
- Catálogo a la izquierda y chat a la derecha, sin tarjetas de fondo. Las líneas verticales separan áreas; no se dibuja un marco alrededor de cada panel.
- El catálogo usa selectores discretos y una lista compacta de episodios. Los números no deben parecer una cuadrícula de botones cuadrados: la selección se marca con línea y color, no con una caja independiente por episodio.
- El chat se lee como una conversación, no como una pila de tarjetas.
- La cabecera y la navegación son secundarias. La búsqueda sigue siendo fácil de encontrar.
- El estado de reproducción y los registros conservan sus contratos funcionales y sus identificadores.
- El modo Solo vídeo debe seguir ocultando la interfaz sin alterar el estado de reproducción.

### Extensión

- Mantener la marca tipográfica watchparty. en el encabezado propio del panel.
- No duplicar el nombre en el título de sidebar del navegador.
- Sesión, acciones, reproductor, privacidad y footer mantienen la jerarquía compacta ya implementada.
- No cambiar autenticación, renovación, relay de licencia/recursos, sincronización de progreso ni caché como parte de un rediseño visual.

## Prohibiciones visuales

No volver a introducir:

- Tres o más tarjetas iguales como estructura principal de una sección.
- La fórmula repetida «etiqueta en mayúsculas + título + párrafo + tarjeta» en cada bloque.
- Una cuadrícula de icono, título y descripción para enumerar funciones.
- Tarjetas anidadas o fondos distintos para cada pequeño grupo.
- Etiquetas de sección en mayúsculas con tracking amplio encima de todos los títulos.
- Una sección “Cómo funciona” construida con tres cuadrados sueltos.
- El mismo diseño repetido debajo del hero cambiando únicamente el texto.
- Gradientes decorativos, halos, glows, blobs, orbes, bordes de neón o sombras grandes.
- Placeholders que parecen capturas reales, datos de sala inventados presentados como actividad real o testimonios no verificados.
- Tipografía de sistema elegida por defecto, titulares excesivamente pesados o tracking negativo en texto pequeño.
- Emojis usados como iconos, badges decorativos o números que no expresen una secuencia.
- Movimiento de entrada en cada sección, parallax o animaciones que no expliquen un cambio real.

Las tarjetas no están prohibidas cuando una colección de objetos comparables realmente necesita contención. No son el layout predeterminado.

## Referencias investigadas

Estas referencias se leyeron a nivel de documentación, instrucciones y ejemplos disponibles. Se registran para mantener continuidad y no repetir una investigación superficial en cada sesión.

### 1. Unslop — Damir Sokolovsky

- Repositorio: https://github.com/heydamir/unslop
- Skill: https://github.com/heydamir/unslop/blob/main/skills/unslop/SKILL.md
- Referencias leídas: references/signs.md, references/tokens.md, references/visuals.md, references/refs.md y references/effects.md.
- Aportes: auditar antes de editar; definir una dirección desde el producto; trabajar por pasadas; dar el color y el detalle a uno o dos momentos reales; mantener el resto del chrome tranquilo; eliminar etiquetas, brillos, iconos y layouts repetidos; comprobar el render y no solo el código.
- Aplicación aquí: la línea de tiempo compartida es el momento visual principal; navegación, controles y textos secundarios quedan sobrios.
- Licencia: CC BY 4.0. Cualquier adaptación directa de material del skill debe conservar el crédito a Damir Sokolovsky y el enlace al repositorio. Este documento resume criterios, no copia su implementación.

### 2. MindStudio — evitar AI slop con un sistema de diseño

- Artículo: https://www.mindstudio.ai/blog/claude-design-avoid-ai-slop-design-system
- Aportes: declarar familias tipográficas, roles de color, espaciado, tratamiento de componentes, layouts y personalidad con valores concretos; definir explícitamente qué no se debe usar; probar primero una pieza pequeña; mantener un documento vivo y un changelog.
- Hallazgo especialmente relevante: un color diferente o una fuente distinta no corrigen un layout genérico. La estructura debe cambiar antes que la decoración.
- Aplicación aquí: se documentan tipografías, paleta, composición y prohibiciones; la portada deja de repetir grillas de tarjetas.

### 3. AI Parabellum — evaluación de Hallmark anti-slop

- Artículo: https://aiparabellum.com/hallmark-anti-ai-slop-skill-claude-code/
- Aportes: auditar una página existente antes de rediseñarla; conservar contenido y enlaces útiles; usar material visual real y no placeholders vacíos; no inventar datos; revisar el resultado en más de un tamaño.
- Limitaciones documentadas por el artículo: el resultado del checker no equivale a calidad de diseño; algunas reglas producen falsos positivos; una skill puede elegir una tipografía o tema que no corresponda; la mejora puede exigir más iteraciones y recursos.
- Aplicación aquí: se conserva la verdad del producto y los enlaces de descarga; el diagrama se etiqueta como conceptual; no se importa un tema externo ni se instala Hallmark.

### 4. Impeccable — diseño, crítica y auditoría

- Repositorio: https://github.com/pbakaus/impeccable
- Skill: https://github.com/pbakaus/impeccable/blob/main/.agents/skills/impeccable/SKILL.md
- Referencias leídas: critique.md, critique-rubric.md, typeset.md, layout.md, distill.md, craft-floor.md, new-work.md y new-work-world.md.
- Aportes: distinguir páginas de persuasión de interfaces de operación; evaluar la especificidad del diseño, la jerarquía, la carga cognitiva y los diez heurísticos de usabilidad; agrupar por proximidad antes de añadir contenedores; eliminar tarjetas que no expresan una relación real; fijar roles tipográficos y comprobar texto largo, responsive, foco y estados.
- Advertencia útil: la variación visual no es un objetivo por sí misma. La repetición sirve cuando ayuda a reconocer elementos; se rompe cuando el contenido o la prioridad cambian.
- Aplicación aquí: la portada usa composición editorial asimétrica; el reproductor mantiene una estructura predecible y funcional.

### 5. UI/UX Pro Max — inteligencia de diseño por producto y stack

- Repositorio: https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
- Skill: https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/main/.claude/skills/ui-ux-pro-max/SKILL.md
- Aportes: buscar sistemas de diseño según tipo de producto y stack detectado; usar guías específicas para accesibilidad, interacción, tipografía, color, responsive, formularios y navegación; verificar que una recomendación corresponda al producto y a la tecnología antes de aplicarla.
- Aplicación aquí: se conserva HTML/CSS/JS nativo, se priorizan etiquetas y controles accesibles y no se añade un framework para resolver un problema de composición.
- Alcance de la investigación: se leyó la skill y su flujo de trabajo; no se instaló ni ejecutó su CLI ni se copiaron datasets.

### 6. Grill Me / Grilling — entrevista de decisiones

- Skill: https://github.com/mattpocock/skills/tree/main/skills/productivity/grill-me
- Implementación: https://github.com/mattpocock/skills/blob/main/skills/productivity/grilling/SKILL.md
- Aportes: separar hechos verificables de decisiones del usuario; mapear decisiones dependientes y preguntar por rondas solo cuando una decisión pendiente bloquea las siguientes.
- Aplicación aquí: no se usa para interrogar al usuario sobre decisiones ya expresadas. Se consulta solo si una futura decisión de producto no puede resolverse con hechos del repositorio o del brief.

## Protocolo de trabajo visual

1. Leer este documento y AGENTS.md antes de tocar la UI.
2. Identificar si la superficie es Persuade, Operate o Read y auditar el render y el código existentes.
3. Escribir la tesis visual a partir del mecanismo real del producto; no elegir una tendencia ni inferir gustos del usuario.
4. Cambiar estructura antes de ajustar detalles: orden de lectura, agrupación, ritmo, tipografía, color, controles y estados.
5. Conservar IDs, formularios, enlaces, eventos, contratos y comportamiento funcional.
6. Revisar el resultado en escritorio y tamaños intermedios/móviles, además de teclado, zoom, textos largos, estados vacíos y errores.
7. Ejecutar pruebas estáticas y CI. No declarar comprobación visual real si no se abrió el sitio en un navegador y se inspeccionó el render.
8. Actualizar este documento cuando cambien la dirección, los tokens o las reglas. Registrar fecha y motivo.

## Validación de esta dirección

- La portada no contiene steps-grid, feature-grid, download-grid, room-panel ni download-card.
- “Cómo funciona” es una secuencia de filas, no tres tarjetas.
- Capacidades y descargas se presentan como filas editoriales con separadores.
- El hero explica el mecanismo de sincronización con tres pistas alineadas y un aviso de que es una ilustración conceptual.
- La página no depende de fuentes, imágenes o scripts externos para su identidad visual.
- Los formularios create-room, join-room-form, room-code y room-error conservan sus IDs y comportamiento.
- El reproductor conserva sus IDs y sus contratos; solo cambia presentación y jerarquía.
- El video continúa siendo el elemento dominante.
- Los estados, registros, modo Solo vídeo y accesibilidad por teclado siguen disponibles.

## Registro de cambios

- 2026-12-12: reemplazada la composición repetitiva de tarjetas por un sistema visual basado en pistas de sincronización audiovisual. Se documentaron seis referencias y sus límites. Se diferenció la portada (Persuade) del reproductor (Operate), se definieron roles tipográficos y se añadieron prohibiciones explícitas contra layouts genéricos.
