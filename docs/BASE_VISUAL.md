# Base visual para la watch party

Revisión del 1 de diciembre de 2026. Las observaciones proceden de páginas y guías públicas de los proyectos; no son una auditoría de sus interfaces internas ni una copia de sus diseños.

| Proyecto | Patrón útil | Decisión para esta POC |
| --- | --- | --- |
| [Teleparty](https://www.teleparty.org/support/index.html) | El chat lateral puede ocultarse; cada participante necesita acceso al servicio de streaming. | Reservar en el futuro un panel secundario opcional. El video debe seguir siendo el foco. |
| [Watch2Gether](https://community.w2g.tv/t/how-to-use-watch2gether/736) | Sala con video central, chat y lista de reproducción; controles compartidos de play, pausa y búsqueda. | Mantener los controles del reproductor próximos al video; no mostrar aún controles de sala que esta etapa no implementa. |
| [Kosmi](https://kosmi.io/) | Entrada ligera a una sala desde un enlace y conversación junto al video. | Priorizar el acceso rápido y evitar formularios largos cuando se implemente la invitación. |
| [Hyperbeam](https://watch.hyperbeam.com/) | Navegador compartido, posibilidad de pasar el control, chat y enlaces de invitación. | Tratar quién controla la reproducción como una decisión funcional futura, sin introducir ahora botones inactivos. |

## Jerarquía aplicada

1. Video grande y controles nativos, sin elementos que compitan por atención.
2. Estado breve y visible debajo del video.
3. Carga de episodio con una acción primaria.
4. Audio, subtítulos y calidad inmediatamente accesibles.
5. Conexión, borrado de sesión y diagnóstico en un panel desplegable; el panel se abre automáticamente al fallar una operación.

Se mantuvieron el fondo oscuro, el acento naranja y la tipografía del sistema de la POC anterior. La nueva disposición usa variables semánticas para los colores y una composición fluida que apila los controles en ventanas estrechas. No se agregaron sala, sincronización, chat, avatares ni contenido ficticio.

## Límite de la comprobación

La investigación describe patrones de producto a partir de documentación pública. La funcionalidad de playback sigue en `web/player.js`; este cambio reordena el HTML y CSS y añade un resumen visible del estado. Se comprobó la disposición estática en Firefox a 1365 × 900 y 390 × 844: la acción de reproducir queda visible y no aparece desplazamiento horizontal. Una prueba real en Firefox con la extensión sigue pendiente para verificar la disposición durante reproducción y subtítulos activos.
