# Contrato de registros técnicos

## Formato visible

Cada evento ocupa una línea:

`[HH:mm:ss] [LEVEL] [CATEGORY] Mensaje impersonal.`

La exportación conserva el timestamp ISO 8601, el identificador del evento y los detalles estructurados:

`[2026-12-11T18:30:00.000Z] [ERROR] [DRM] [LICENSE_REQUEST_FAILED] La solicitud de licencia falló. · {"httpStatus":403}`

## Niveles

- `INFO`: operación iniciada, espera o información.
- `SUCCESS`: operación completada correctamente.
- `WARNING`: condición anómala recuperable o espera no habitual.
- `ERROR`: operación fallida que requiere atención.

## Categorías

- `CONEXIÓN`: WebSocket, transporte y reconexión.
- `EXTENSIÓN`: detección y disponibilidad de la extensión.
- `SESIÓN`: creación, registro y renovación de sesiones.
- `REPRODUCCIÓN`: carga, inicio, pausa y errores de reproducción.
- `MANIFIESTO`: recepción y análisis del manifiesto.
- `AUDIO`: selección y cambio de pistas de audio.
- `SUBTÍTULOS`: carga y selección de subtítulos.
- `DRM`: solicitudes y respuestas de licencia, sin incluir su contenido.
- `SALA`: participantes, presencia y disponibilidad de medios.
- `SINCRONIZACIÓN`: sincronización de estado y posición.
- `CATÁLOGO`: búsqueda y carga de temporadas y episodios.
- `SISTEMA`: eventos generales que no encajan en otra categoría.

## Reglas

1. Usa español neutro, voz impersonal y sin dirigirte al usuario en segunda persona.
2. Escribe una frase breve para el resultado y coloca los datos técnicos en `details`.
3. No concatenes registros anteriores. Cada llamada crea un evento independiente.
4. Usa identificadores estables en mayúsculas con guion bajo, por ejemplo `MANIFEST_READY`.
5. No incluyas tokens, cookies, encabezados de autorización, secretos Basic, challenges, respuestas de licencia, claves DRM, manifiestos firmados ni URLs con credenciales. El sanitizador debe ocultar credenciales y valores de query sensibles también en mensajes de error.
6. No añadas diagnósticos automáticos de cambio de foco, pestañas ocultas ni referencias a Discord.
7. No uses el texto visible para inferir el estado del reproductor; usa campos estructurados.
8. El botón **Copiar registros** exporta el historial cronológico como texto plano, con timestamps ISO 8601 para su análisis por otra IA.

## API

```js
appendLog({
  level: 'SUCCESS',
  category: 'MANIFIESTO',
  event: 'MANIFEST_READY',
  message: 'Manifiesto recibido y procesado.',
  details: { audioVersions: 11, externalSubtitleTracks: 0 },
});
```

La interfaz muestra la hora local `HH:mm:ss`; la exportación conserva el timestamp completo.
