# Política de privacidad — watchparty.

Última actualización: 11 de diciembre de 2026

watchparty. es un proyecto independiente que conecta un reproductor experimental con la sesión propia del usuario en Crunchyroll. No está afiliado, autorizado ni respaldado por Crunchyroll.

Esta política describe el comportamiento observado en el código de esta versión. No sustituye las políticas de Crunchyroll, del navegador ni del proveedor del servidor WebSocket utilizado.

## Datos que procesa la extensión

Al activarse, la extensión observa solicitudes concretas de Crunchyroll en pestañas del navegador y procesa temporalmente encabezados de autenticación Bearer y Basic. Los utiliza para solicitar catálogo, datos de reproducción, recursos multimedia y licencias. La captura está limitada por el código a rutas específicas de Crunchyroll y solo se realiza cuando el complemento está activado.

La implementación actual conserva temporalmente credenciales Bearer y Basic en el almacenamiento de sesión del navegador. También puede abrir una pestaña de Crunchyroll en segundo plano para observar una nueva solicitud de autenticación. Además, existe un mecanismo de renovación directa que reutiliza el encabezado Basic observado y las cookies que el navegador adjunta a una solicitud a Crunchyroll. La extensión no lee ni extrae los valores de las cookies.

La extensión procesa identificadores de episodios, metadatos de catálogo, manifiestos, URLs de recursos, rangos HTTP, subtítulos, desafíos de licencia Widevine y respuestas binarias de licencia. El CDM Widevine del navegador procesa la licencia. El proyecto no implementa extracción de claves DRM ni descifrado del video.

Cuando el complemento está activado y se abre una página de episodio de Crunchyroll, un monitor local observa el título del documento, el identificador del episodio de la ruta y propiedades del elemento de video: posición, duración, estado de reproducción, velocidad, dimensiones y la URL de portada declarada por el elemento de video. Estos datos permiten mostrar el estado y la imagen del episodio en el panel lateral. La portada solo se acepta mediante HTTPS desde dominios de Crunchyroll y se carga directamente en el panel; no se envía al servidor de salas. El monitor no lee URLs de reproducción, encabezados, cookies, tokens ni datos de licencia. No controla el reproductor ni modifica la página.

El snapshot se mantiene temporalmente en el almacenamiento de sesión del navegador, asociado a la pestaña activa. No se envía al servidor WebSocket ni a otros participantes. La observación comienza solo después de que el usuario activa el complemento. Al limpiar los datos temporales, desactivar el complemento o abandonar la página, el snapshot se elimina.

La actividad de reproducción necesaria para sincronizar el progreso se envía a la cuenta de Crunchyroll del propio usuario. Esto puede actualizar la posición y el estado de finalización del episodio en esa cuenta.

## Datos que circulan por una sala

Cuando se utiliza una sala, el reproductor mantiene una conexión WebSocket con el endpoint configurado. El servidor recibe y retransmite mensajes de sala. Según el flujo implementado, estos mensajes pueden incluir:

- Código de sala, identificadores temporales de cliente, presencia y estado de reproducción.
- El identificador UUID de la sesión de playback que devuelve la extensión al reproductor y que este envía como sessionToken para registrar la disponibilidad del proveedor. El servidor calcula y conserva su hash en memoria; no es el Bearer de Crunchyroll.
- Desafíos binarios de licencia Widevine codificados en Base64 y respuestas binarias de licencia también codificadas en Base64.
- Solicitudes de recursos multimedia con URL de destino, tipo de recurso y encabezados permitidos; y respuestas con metadatos y bytes del recurso codificados en Base64.
- Metadatos de catálogo, pistas de audio y subtítulos necesarios para sincronizar el reproductor.

Base64 es una codificación, no cifrado. El servidor WebSocket procesa el contenido de esos mensajes para retransmitirlo al participante correspondiente. El código del backend mantiene el estado de sala y las solicitudes pendientes en memoria; esta revisión no encontró escritura de esos mensajes a archivos en el backend inspeccionado. El operador del endpoint y la infraestructura de transporte deben considerarse destinatarios técnicos de los datos que atraviesan el servidor.

El backend comprueba el origen WebSocket contra una lista permitida, pero el registro REGISTER_SESSION no demuestra criptográficamente que el emisor sea una extensión instalada. Por tanto, el indicador de extensión verificada es una señal declarativa del protocolo, no una atestación de identidad. Este límite está registrado en la auditoría de seguridad.

## Destinatarios

Las solicitudes de autenticación, catálogo, reproducción, recursos y licencias se envían a los endpoints de Crunchyroll y a los hosts CDN que el flujo de reproducción autoriza.

En una sala, el endpoint WebSocket configurado recibe los mensajes de coordinación y retransmite los desafíos, respuestas y recursos descritos arriba entre participantes. Debe utilizarse un endpoint de confianza y, fuera del desarrollo local, transporte seguro wss://. No se debe asumir que el servidor es incapaz de ver los datos que retransmite.

La página web descarga Shaka Player 5.3.6 desde cdnjs.cloudflare.com. GitHub aloja el código fuente y la página pública del reproductor. El complemento Firefox distribuido mediante addons.mozilla.org consulta a Mozilla para actualizaciones. Esos servicios pueden procesar los metadatos técnicos normales de sus solicitudes según sus propias políticas.

No se describe en el código inspeccionado un servicio de analítica o publicidad. Esta afirmación no implica que los proveedores de Crunchyroll, CDN, alojamiento, navegador o servidor WebSocket carezcan de sus propios registros operativos.

## Almacenamiento y controles

- Las credenciales temporales y el progreso pendiente se guardan en el almacenamiento de sesión del navegador y en memoria durante el uso.
- El catálogo, términos de búsqueda y tiempos de reintento pueden guardarse en almacenamiento local.
- La caché multimedia local conserva bytes originales de manifiestos y segmentos cifrados ya solicitados por el reproductor. Está limitada por sesión de reproducción, episodio, URL y rango, con TTL de 5 minutos, máximo de 256 MB y 256 entradas.
- La caché local se purga mediante una alarma periódica, al iniciar la extensión y al borrar datos. Las alarmas pueden retrasarse mientras el equipo está suspendido.
- Las solicitudes de recursos de sala desactivan expresamente esa caché local y devuelven los bytes al flujo de relay.
- La extensión se instala desactivada. El aviso de uso de datos aparece antes de activar el complemento e informa también del monitor local del reproductor.
- Pausar y borrar datos temporales elimina las credenciales y los datos temporales que administra la extensión, además de desactivar el complemento. No cierra la sesión oficial de Crunchyroll ni revoca tokens en los servidores de Crunchyroll.

El almacenamiento de sesión reduce la persistencia frente al almacenamiento permanente, pero no convierte las credenciales en datos inocuos: otros componentes con privilegios suficientes dentro del navegador o del perfil podrían acceder a ellas.

## Seguridad y limitaciones conocidas

La revisión estática del 11 de diciembre de 2026 identificó áreas que requieren especial cuidado: captura de encabezados Bearer y Basic, renovación directa de autenticación, retransmisión de material binario de licencia y recursos por WebSocket, y registro declarativo de extensiones en el backend. No se han retirado esas funciones en esta revisión porque forman parte de flujos existentes y sus dependencias deben evaluarse antes de cualquier cambio.

Consulta SECURITY_MODEL.md, DATA_FLOW.md y SECURITY_AUDIT.md. La auditoría es estática y no constituye una prueba de penetración, una certificación ni una validación de comportamiento en navegadores reales.

## Cambios y contacto

Los cambios a esta política se publicarán en el repositorio junto con las versiones pertinentes. Para consultas, utiliza la sección Issues del repositorio y no publiques tokens, cookies, credenciales Basic, desafíos o respuestas de licencia, URLs firmadas, archivos HAR ni otros datos de sesión.

Repositorio: https://github.com/Bukaii/crunchyroll-watch-party-poc
