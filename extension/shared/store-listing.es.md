# Textos para las fichas de las tiendas

La fuente canónica de nombre, descripción corta, justificaciones de permisos y categorías de datos es `copy.es.json`. La descripción larga y el enlace a la política también están en ese archivo para copiarse al panel de cada tienda.

## Nombre

watchparty. Puente local de Crunchyroll

## Descripción corta

Conecta tu sesión de Crunchyroll con watchparty y sincroniza el progreso. Proyecto independiente, sin afiliación ni respaldo.

## Descripción larga

watchparty. conecta el reproductor local del proyecto con una sesión propia de Crunchyroll. El complemento solicita catálogo y datos de reproducción, procesa la licencia Widevine con el CDM del navegador y sincroniza con la cuenta del usuario la posición y finalización de episodios. Observa solicitudes concretas de Crunchyroll y procesa temporalmente encabezados de autenticación. Las credenciales y el progreso pendiente permanecen en el almacenamiento de sesión del navegador; la caché del catálogo y los tiempos de reintento se guardan localmente. El navegador puede adjuntar cookies a una solicitud de renovación; el complemento no las lee ni guarda. No se envían datos al desarrollador. Proyecto independiente, sin afiliación ni respaldo de Crunchyroll.

## Política de privacidad

https://github.com/Bukaii/crunchyroll-watch-party-poc/blob/main/docs/PRIVACIDAD_EXTENSION.md

## Revisión antes de enviar

- En Chrome Web Store, completa los tipos de datos del panel de privacidad y usa las justificaciones de permisos de `copy.es.json`; enlaza la política pública.
- En AMO, conserva las categorías de `browser_specific_settings.gecko.data_collection_permissions.required`. Firefox 140+ muestra su consentimiento integrado durante la instalación.
- Revisa la descripción, capturas, permisos y el paquete generado en el panel de cada tienda. Los requisitos de formulario y decisión de revisión son propios de cada tienda; estos textos no garantizan aprobación.
- Genera los archivos de la extensión con `node extension/build.cjs` antes de empaquetar o validar una variante.
