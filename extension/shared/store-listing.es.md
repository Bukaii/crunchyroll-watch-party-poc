# Textos para las fichas de las tiendas

La fuente canónica de nombre, descripción corta, justificaciones de permisos y categorías de datos es extension/shared/copy.es.json. La descripción larga y el enlace a la política también están en ese archivo para copiarse al panel de cada tienda.

## Nombre

watchparty. Puente local de Crunchyroll

## Descripción corta

Conecta tu sesión de Crunchyroll con watchparty y sincroniza el progreso. Proyecto independiente, sin afiliación ni respaldo.

## Descripción larga

watchparty. conecta el reproductor local del proyecto con una sesión propia de Crunchyroll. El complemento solicita catálogo y datos de reproducción, procesa licencias Widevine mediante el CDM del navegador y sincroniza con la cuenta del usuario la posición y finalización de episodios. Observa solicitudes concretas de Crunchyroll y procesa temporalmente encabezados de autenticación Bearer y Basic; también dispone de mecanismos de renovación de sesión. Las credenciales y el progreso pendiente permanecen en el almacenamiento de sesión del navegador. En una sala, el servidor WebSocket configurado retransmite entre participantes desafíos y respuestas binarias de licencia, además de solicitudes y bytes de recursos multimedia codificados en Base64. Base64 no es cifrado: el servidor procesa temporalmente esos datos. Los manifiestos y segmentos cifrados solicitados fuera del relay pueden conservarse temporalmente en CacheStorage local por hasta 5 minutos y con un límite de 256 MB. No se almacenan claves DRM ni contenido descifrado. El navegador puede adjuntar cookies a solicitudes a Crunchyroll; el complemento no lee ni guarda sus valores. Proyecto independiente, sin afiliación ni respaldo de Crunchyroll.

## Política de privacidad

https://github.com/Bukaii/crunchyroll-watch-party-poc/blob/main/docs/PRIVACIDAD_EXTENSION.md

## Revisión antes de enviar

- En Chrome Web Store, completa los tipos de datos del panel de privacidad y usa las justificaciones de permisos de extension/shared/copy.es.json; enlaza la política pública.
- En AMO, conserva las categorías de browser_specific_settings.gecko.data_collection_permissions.required. Firefox 140+ muestra su consentimiento integrado durante la instalación.
- Revisa la descripción, capturas, permisos, aviso previo a la activación y paquete generado en el panel de cada tienda. La ficha debe describir el relay WebSocket de desafíos, respuestas de licencia y recursos; no reutilices una declaración anterior que afirme que esos datos no se comparten.
- Genera los archivos de la extensión con node extension/build.cjs antes de empaquetar o validar una variante.
- Los requisitos de formulario y decisión de revisión son propios de cada tienda; estos textos no garantizan aprobación.
