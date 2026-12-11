# Política de privacidad — watchparty.

Última actualización: 2 de diciembre de 2026

Esta extensión independiente conecta el reproductor del proyecto con una sesión propia del usuario en Crunchyroll. No está afiliada, autorizada ni respaldada por Crunchyroll.

## Datos que procesa

Al activarla, la extensión observa solicitudes seleccionadas de Crunchyroll y procesa temporalmente encabezados de autenticación Bearer y Basic para solicitar catálogo y reproducción. También puede procesar identificadores de episodios, manifiestos, URLs de recursos, solicitudes y respuestas de licencia Widevine, subtítulos y los datos necesarios para cargar los recursos del video. El CDM Widevine del navegador procesa la licencia; la extensión no extrae claves ni descifra el video.

La extensión procesa los términos que el usuario escribe al buscar series y la actividad de reproducción necesaria para sincronizar el progreso. Durante la reproducción envía a la cuenta de Crunchyroll del propio usuario la posición del episodio periódicamente y su estado de finalización cuando corresponde. Esto actualiza el progreso de esa cuenta.

La extensión no lee la contraseña ni inspecciona el valor de las cookies. Para una solicitud de renovación a Crunchyroll, el navegador puede adjuntar cookies según sus reglas; sus valores no se exponen ni guardan por la extensión.

## Destinatarios

Las solicitudes de catálogo, autenticación, reproducción, licencias, subtítulos y recursos se envían directamente a Crunchyroll y a los servicios o CDN necesarios para las URLs anunciadas por la reproducción. Los términos de búsqueda se envían a la búsqueda de Crunchyroll. El progreso se envía directamente a la cuenta Crunchyroll del usuario. La página web también descarga Shaka Player 5.3.6 desde cdnjs.cloudflare.com; ese servicio recibe la solicitud normal del navegador y sus metadatos técnicos, pero no recibe credenciales de Crunchyroll ni desafíos o respuestas de licencia por esa descarga. GitHub aloja el código fuente y la página pública del reproductor. El complemento Firefox distribuido mediante addons.mozilla.org consulta a Mozilla las actualizaciones; GitHub, Mozilla y Cloudflare pueden procesar metadatos técnicos normales de esas solicitudes según sus propias políticas.

El uso de los datos que procesa la extensión se limita a conectar la sesión propia del usuario con el reproductor y sincronizar el progreso con su cuenta. No se venden ni se usan para publicidad, perfilado o fines no relacionados con esas funciones. No se envían al desarrollador; solo se transmiten a Crunchyroll/CDN cuando es necesario para las funciones descritas. Las divulgaciones de cada navegador deben reflejar estos usos y destinatarios.

## Almacenamiento y controles

Los tokens y credenciales temporales, así como el progreso pendiente de envío, se mantienen en el almacenamiento de sesión del navegador y en memoria durante el uso. El almacenamiento de sesión se elimina al terminar la sesión del navegador. La caché del catálogo, los términos de búsqueda cacheados y los tiempos de reintento se guardan en almacenamiento local.

Durante la reproducción, la extensión conserva en CacheStorage de su propio perfil los bytes originales de manifiestos y segmentos cifrados que el reproductor ya solicitó. La caché sirve únicamente para reutilizar esos mismos recursos si se vuelven a pedir durante una recarga de la misma sesión local. No descarga episodios por adelantado, no guarda contenido ya descifrado, desafíos, respuestas de licencia ni claves DRM, y no comparte esos bytes ni los envía al servidor de la sala. Cada entrada queda aislada por sesión de playback, episodio, URL y rango, vence a los 5 minutos y la caché tiene un máximo de 256 MB y 256 entradas. Una alarma de la extensión la purga periódicamente mientras el navegador está activo; también se purga al iniciar la extensión y al borrar los datos temporales. El navegador puede retrasar alarmas mientras el equipo está suspendido; al reanudarse o al volver a iniciar la extensión se ejecuta la limpieza.

La extensión se instala desactivada. La explicación de datos se muestra antes del botón **Acepto y activar**. Tanto al pausar como al pulsar **Borrar datos temporales**, la extensión borra las credenciales, el progreso pendiente, la caché del catálogo y la caché multimedia temporal de CacheStorage que administra. Pausar también desactiva la función. Estas acciones no cierran la sesión oficial de Crunchyroll ni eliminan los tiempos de reintento que puedan seguir vigentes.

Firefox 140 y posteriores también muestran las categorías de datos declaradas en el diálogo de instalación requerido por Firefox. En Chrome, la ficha de la tienda debe describir los datos y enlazar esta política, además del aviso y activación explícitos dentro de la extensión. Cada tienda puede requerir campos o revisiones adicionales; esta política no garantiza la aceptación de la ficha.

## Cambios y contacto

Los cambios a esta política se publicarán en el repositorio junto con las versiones pertinentes. Para consultas, utiliza la sección Issues del repositorio y no publiques tokens, cookies, licencias, URLs firmadas, archivos HAR ni otros datos de sesión.

Repositorio: <https://github.com/Bukaii/crunchyroll-watch-party-poc>
