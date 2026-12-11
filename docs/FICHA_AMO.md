# Borrador de ficha y notas para AMO

## Identidad

- Nombre: Crunchyroll Local Session Bridge (watchparty.)
- Resumen: Conecta el reproductor local de esta POC con la sesión de Crunchyroll del usuario en Firefox.
- Plataforma: Firefox Desktop 140 o posterior.
- Estado: Experimental; requiere la POC web local y una cuenta de Crunchyroll del usuario.
- Soporte: https://github.com/Bukaii/crunchyroll-watch-party-poc/issues
- Política de privacidad: https://github.com/Bukaii/crunchyroll-watch-party-poc/blob/main/docs/PRIVACIDAD_EXTENSION.md
- Código fuente e instrucciones: https://github.com/Bukaii/crunchyroll-watch-party-poc

## Descripción

Extensión experimental para conectar el reproductor del proyecto con la sesión de Crunchyroll abierta en el mismo perfil de Firefox. La POC permite buscar series, consultar temporadas y episodios, solicitar playback, reproducir contenido y sincronizar una sala.

Para funcionar, la extensión observa solicitudes autenticadas seleccionadas del sitio de Crunchyroll y procesa temporalmente encabezados Bearer y Basic. Dispone de mecanismos para renovar la sesión y solicitar catálogo, playback, recursos y licencias. Los tokens y credenciales temporales se mantienen en el almacenamiento de sesión del navegador.

En una sala, el servidor WebSocket configurado retransmite entre participantes desafíos y respuestas binarias de licencia, además de solicitudes y bytes de recursos multimedia codificados en Base64. Base64 no es cifrado: el servidor procesa temporalmente esos datos. Cada participante utiliza su propia sesión de Crunchyroll. El navegador puede adjuntar cookies a solicitudes dirigidas a Crunchyroll; la extensión no lee ni almacena sus valores.

El CDM Widevine del navegador procesa las licencias. El proyecto no extrae claves DRM ni almacena contenido descifrado. La caché local puede conservar temporalmente manifiestos y segmentos cifrados ya solicitados por el reproductor, con límites documentados en la política de privacidad.

Firefox solicita consentimiento para el manejo de datos durante la instalación. La descripción de la tienda, las categorías de datos y la política de privacidad deben mantenerse alineadas con el comportamiento real de la versión enviada.

Este proyecto es independiente y no oficial. No está afiliado, autorizado, patrocinado ni respaldado por Crunchyroll. El uso del servicio sigue sujeto a sus términos. La extensión no promete compatibilidad ni disponibilidad del servicio.

## Notas para el revisor

1. Usar Firefox Desktop 140 o posterior.
2. Servir la carpeta web desde http://localhost:8080 o http://127.0.0.1:8080 (también se admite el puerto 8081), por ejemplo con python -m http.server 8080 --bind 127.0.0.1 desde la raíz del repositorio.
3. Abrir el sitio oficial de Crunchyroll en el mismo perfil e iniciar sesión con una cuenta de prueba autorizada.
4. Abrir /web/player.html en el servidor local. El complemento solo se inyecta en esa ruta local.
5. Probar estado de sesión, búsqueda de catálogo y solicitud de playback. La reproducción y las salas pueden depender de la región, la cuenta, la disponibilidad del contenido y el endpoint WebSocket configurado.

No se proporcionan credenciales personales del desarrollador. Si AMO necesita una cuenta para ejercer el flujo de catálogo o playback, solicitar instrucciones al revisor sobre cómo documentar esa limitación; no compartir cuentas personales.
