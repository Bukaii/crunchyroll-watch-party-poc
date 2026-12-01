# Política de privacidad — Crunchyroll Local Session Bridge

Última actualización: 1 de diciembre de 2026

Este complemento independiente conecta una página de reproducción servida localmente por el usuario con los servicios de Crunchyroll. No está afiliado, autorizado ni respaldado por Crunchyroll.

## Datos que procesa

Cuando el usuario usa la POC, el complemento observa solicitudes seleccionadas del sitio oficial de Crunchyroll para obtener encabezados de autorización necesarios para playback. Puede procesar:

- Información de autenticación: encabezados Bearer y, si el navegador los expone en una solicitud oficial de renovación, el encabezado Basic del cliente web.
- Datos de solicitudes y respuestas necesarios para playback, manifiestos, recursos, licencias Widevine y subtítulos; esto puede incluir identificadores de episodios, tokens temporales, URLs de recursos y el desafío Widevine cifrado.
- URL y actividad limitada a las rutas de Crunchyroll que el complemento necesita observar para la función descrita.
- El texto de búsqueda de series que el usuario escribe en el selector de contenido de la POC.

El complemento no lee la contraseña del usuario ni extrae claves Widevine o descifra el video. En la renovación directa, puede pedir al navegador que adjunte las cookies permitidas por sus reglas; el complemento no lee ni guarda el valor de esas cookies.

## Dónde se envían los datos

Los datos de sesión, el texto de búsqueda y las solicitudes de reproducción se envían directamente desde el navegador a los endpoints oficiales de Crunchyroll y a los hosts CDN necesarios para entregar el contenido. El texto de búsqueda se envía a la API de búsqueda de Crunchyroll. El desafío y la respuesta de licencia Widevine se transportan entre el navegador, los servicios de Crunchyroll y el CDM Widevine del navegador.

El desarrollador de esta POC no opera un servidor que reciba credenciales, tokens, historial de reproducción ni diagnósticos. No se incluyen telemetría, analítica ni publicidad. GitHub aloja el código, el feed de actualización y los paquetes públicos; Firefox consulta esos recursos para descargar actualizaciones. GitHub puede procesar los metadatos técnicos normales de esas solicitudes según sus propias políticas.

## Almacenamiento y controles

Los encabezados y tokens temporales se mantienen en `browser.storage.session` y en memoria del proceso de extensión durante el uso. Firefox los elimina al finalizar la sesión del navegador o al desinstalar la extensión. El usuario también puede pulsar **Olvidar sesión** en el popup. No se guardan en el repositorio ni se envían al servidor del desarrollador.

La extensión requiere que el usuario acepte la declaración de datos de Firefox durante la instalación. Si el usuario no la acepta, no debe instalar ni usar el complemento.

## Cambios y contacto

Los cambios a esta política se publicarán en el repositorio público junto con las versiones pertinentes del complemento. Para consultas, utiliza la sección Issues del repositorio, sin publicar tokens, cookies, licencias, URLs firmadas, archivos HAR ni otros datos de sesión.

Repositorio: <https://github.com/Bukaii/crunchyroll-watch-party-poc>
