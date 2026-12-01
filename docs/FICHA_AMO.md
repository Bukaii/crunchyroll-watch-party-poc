# Borrador de ficha y notas para AMO

## Identidad

- Nombre: Crunchyroll Local Session Bridge (watchparty.)
- Resumen: Conecta el reproductor local de esta POC con la sesión de Crunchyroll del usuario en Firefox.
- Plataforma: Firefox Desktop 140 o posterior.
- Estado: Experimental; requiere la POC web local y una cuenta de Crunchyroll del usuario.
- Soporte: <https://github.com/Bukaii/crunchyroll-watch-party-poc/issues>
- Política de privacidad: <https://github.com/Bukaii/crunchyroll-watch-party-poc/blob/main/docs/PRIVACIDAD_EXTENSION.md>
- Código fuente e instrucciones: <https://github.com/Bukaii/crunchyroll-watch-party-poc>

## Descripción

Extensión experimental para conectar la POC de reproducción servida localmente en `localhost` o `127.0.0.1` con la sesión de Crunchyroll abierta en el mismo perfil de Firefox. La POC permite buscar series, consultar temporadas y episodios, y solicitar playback al servicio.

Para funcionar, la extensión observa solicitudes autenticadas seleccionadas del sitio de Crunchyroll y procesa encabezados de sesión. Envía solicitudes de búsqueda, catálogo, playback, recursos, subtítulos y licencias a los servicios de Crunchyroll y a sus hosts CDN. Firefox solicita consentimiento para el manejo de estos datos al instalar. Los tokens se mantienen temporalmente en el almacenamiento de sesión del navegador y se pueden borrar con «Olvidar sesión».

No se envían tokens al desarrollador. No se incluyen episodios, claves de descifrado ni credenciales en el complemento. La reproducción depende de los servicios oficiales de Crunchyroll, de una cuenta del usuario y de Widevine en Firefox; el acceso a contenidos puede requerir una suscripción según el contenido y la región.

Este proyecto es independiente y no oficial. No está afiliado, autorizado, patrocinado ni respaldado por Crunchyroll. El uso del servicio sigue sujeto a sus términos. La extensión no promete compatibilidad ni disponibilidad del servicio.

## Notas para el revisor

1. Usar Firefox Desktop 140 o posterior.
2. Servir la carpeta `web/` desde `http://localhost:8080` o `http://127.0.0.1:8080` (también se admite el puerto 8081), por ejemplo con `python -m http.server 8080 --bind 127.0.0.1` desde la raíz del repositorio.
3. Abrir el sitio oficial de Crunchyroll en el mismo perfil e iniciar sesión con una cuenta de prueba autorizada.
4. Abrir `/web/player.html` en el servidor local. El complemento solo se inyecta en esa ruta local.
5. Probar estado de sesión, búsqueda de catálogo y solicitud de playback. La reproducción puede depender de la región, la cuenta y la disponibilidad del contenido.

No se proporcionan credenciales personales del desarrollador. Si AMO necesita una cuenta para ejercer el flujo de catálogo o playback, solicitar instrucciones al revisor sobre cómo documentar esa limitación; no compartir cuentas personales.
