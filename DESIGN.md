# DESIGN.md — watchparty.

## Objetivo

Definir una experiencia coherente para tres superficies distintas: la página pública de presentación, el reproductor de salas y el panel lateral de la extensión. Cada superficie tiene una función y una jerarquía propias; no deben competir entre sí ni repetir títulos del navegador.

## Auditoría anterior

- La portada solo mostraba crear sala y unirse con código; no explicaba qué era el proyecto, qué necesitaba cada participante ni dónde descargar la extensión.
- La portada tenía una altura cercana al viewport y no ofrecía contenido útil después de las dos acciones.
- No había navegación entre portada, reproductor, descargas, documentación y código fuente.
- La página del reproductor concentraba todas las funciones, pero carecía de una navegación de producto que permitiera volver a la portada o consultar la instalación.
- El nombre de marca se repetía en los metadatos del complemento y en el encabezado HTML del panel lateral.
- Firefox añadía un título de sidebar independiente del encabezado tipográfico interno.

## Referencias web estudiadas

Se revisaron más de tres sitios y patrones actuales de presentación de software:

- **Raycast** ([sitio de producto](https://www.raycast.com/)): hero con una propuesta concreta, CTA de descarga, demostración visual del producto, bloques de funciones, showcase de extensiones y CTA final. Se toma la estructura narrativa y la demostración, no sus efectos ni su identidad.
- **Linear** ([página principal](https://linear.app/homepage) y [proceso de rediseño](https://linear.app/now/behind-the-latest-design-refresh)): secciones de capacidades diferenciadas, copy breve y jerarquía que permite entender el producto sin convertir cada elemento en una tarjeta.
- **Obsidian** ([descargas en español](https://obsidian.md/es/download)): accesos visibles y separados por plataforma, con enlaces directos a los canales de instalación.
- **1Password** ([descarga de extensiones](https://1password.com/downloads/browser-extension)): página específica de extensiones con navegadores compatibles, descargas diferenciadas y explicación de funciones.
- **Mozilla Add-ons** ([información de AMO](https://addons.mozilla.org/en-US/about)): contexto de qué es una extensión, descubrimiento y distribución mediante el catálogo del navegador.
- **Chrome Web Store Help** ([instalación y permisos](https://support.google.com/chrome_webstore/answer/2664769)): pasos de instalación y claridad sobre permisos y control del usuario.

### Decisiones derivadas

- La portada necesita un hero que defina el producto, un acceso directo a las salas, una explicación de uso, capacidades, descargas por navegador y estado real del proyecto.
- Las descargas deben indicar claramente si son paquetes publicados o instalación manual. No presentar Chrome como publicado en Web Store si no existe esa publicación.
- El reproductor conserva el video como centro; la navegación se mantiene secundaria y no invade controles ni estados.
- La extensión mantiene el panel compacto. El título generado por el navegador no debe duplicar la marca estilizada que ya está dentro del panel. En Firefox, el valor debe ser un espacio y no una cadena vacía: una cadena vacía vuelve a mostrar el nombre de la extensión como fallback.

## Portada web — `web/index.html` y `web/home.css`

### Orden de contenido

1. Navegación: marca, anclas de explicación/descargas y enlace a GitHub.
2. Hero: qué hace el proyecto, quién necesita una extensión y CTA hacia el flujo de sala.
3. Acceso a salas: crear código o unirse con código.
4. Cómo funciona: extensión y sesión propia, elección del episodio y código compartido.
5. Funciones: reproductor, sincronización, chat y conexión mediante extensión.
6. Descargas: Firefox XPI publicado en GitHub Releases y ZIP de código para instalación manual en Chrome.
7. Estado y limitaciones: separar funciones implementadas, pruebas automatizadas y validación real pendiente.
8. Footer: código, versiones, privacidad y aviso legal.

### Criterios visuales

- Fondo grafito, tipografía de sistema y naranja existente como acento.
- Hero con jerarquía tipográfica clara y una ilustración HTML/CSS estática del producto; no depender de imágenes remotas.
- Secciones largas con ritmo, separadores y superficies limitadas; no convertir cada párrafo en una tarjeta.
- Los CTA deben llevar a acciones reales. El botón crear sala y el formulario de unión conservan los IDs y contratos que consume `web/main.js`.
- Las tarjetas de descarga distinguen Firefox (XPI en Releases) de Chrome (ZIP del repositorio y carga manual).
- El texto debe ser informativo y preciso: la sala no aloja episodios ni reemplaza Crunchyroll; cada participante utiliza su propia cuenta.
- La portada debe tener scroll real y contenido sustantivo más allá del primer viewport.

## Reproductor — `web/player.html` y `web/player.css`

- El video sigue siendo el elemento visual dominante.
- La cabecera incorpora navegación secundaria a Inicio, Extensión y GitHub.
- La búsqueda permanece en la cabecera y conserva su formulario, IDs y comportamiento.
- La columna central recibe un encabezado discreto que identifica el contexto de sala.
- Catálogo, episodios, chat, ajustes, registros y controles conservan sus IDs, eventos y estructura funcional.
- En anchos menores, las columnas pasan a una secuencia vertical sin ocultar controles ni alterar la lógica del reproductor.
- El modo Solo vídeo continúa ocultando cabecera, laterales y footer según las reglas existentes.

## Panel lateral de la extensión

- Encabezado interno tipográfico `watchparty.` y versión discreta.
- La marca solo aparece en el encabezado estilizado del HTML.
- El nombre de producto del manifiesto es descriptivo (`Watch Party para Crunchyroll`); el título del sidebar Firefox queda vacío para no duplicar la marca sobre el encabezado.
- Sesión, acciones, reproductor, privacidad y footer mantienen la jerarquía compacta ya definida.
- No se altera autenticación, renovación, relay de licencia/recursos, sincronización de progreso ni caché.

## Tokens y comportamiento

- Fondo: grafito casi negro; superficie: variación leve del fondo.
- Borde: gris de bajo contraste para separar grupos.
- Texto primario: alto contraste; secundario: gris legible.
- Acento: naranja existente de watchparty; estados positivos/errores usan sus colores semánticos.
- Tipografía: system UI; números técnicos con cifras tabulares.
- Radios discretos de 5–8 px en controles y superficies.
- Transiciones cortas y respeto por `prefers-reduced-motion`.
- No añadir frameworks, dependencias, fuentes ni recursos remotos.
- Mantener el aviso de no afiliación en la portada y el reproductor.

## Validación

- `web/main.js` conserva los IDs `create-room`, `join-room-form`, `room-code` y `room-error`; solo hay una instancia de cada uno.
- Los enlaces de descargas distinguen con precisión XPI de Firefox y ZIP para instalación manual en Chrome.
- Los IDs y formularios del reproductor no cambian; solo se añade navegación y estructura visual.
- El modo Solo vídeo sigue ocultando la interfaz completa.
- Los dos manifiestos mantienen el mismo nombre de producto, tooltip y configuración de sidebar equivalente.
- El panel lateral mantiene un solo encabezado visible de marca.
- Ejecutar validaciones CJS y comprobar sintaxis/estructura estática; la prueba visual final requiere cargar la extensión y las páginas en los navegadores reales.
