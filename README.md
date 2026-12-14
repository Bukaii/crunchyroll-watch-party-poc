# watchparty.

Proyecto experimental para ver Crunchyroll en salas compartidas. Cada participante abre el reproductor y utiliza su propia cuenta y su propia extensión; el servidor coordina la sala y retransmite solicitudes entre participantes cuando hace falta. No aloja episodios ni sustituye el servicio de Crunchyroll.

## Estado del proyecto

Los estados de esta tabla tienen un significado único:

- **Implementado:** existe en el código; no implica que se haya validado en navegadores reales.
- **Verificado (automatizado):** hay pruebas automatizadas que cubren el comportamiento indicado.
- **Pendiente de validación real:** falta comprobar el flujo completo con navegadores, cuentas y sesiones reales.

| Área | Estado | Alcance |
| --- | --- | --- |
| Reproductor y catálogo | Implementado | Búsqueda de series, temporadas y episodios; reproducción con Shaka Player; selección de audio, subtítulos y calidad. |
| Extensión Firefox | Implementado | Conecta el reproductor con la sesión propia de Crunchyroll y gestiona las solicitudes que necesita el playback. |
| Extensión Chrome | Implementado | Port basado en Manifest V3 con el mismo contrato funcional del puente Firefox. |
| Panel lateral y detección nativa | Implementado | Panel lateral para Firefox y Chrome; detecta el video, episodio y estado básico en páginas de Crunchyroll sin modificar su interfaz. Pendiente de validación real en ambos navegadores. |
| Salas, presencia y chat | Verificado (automatizado) | Crear o unirse mediante un código, registrar participantes, compartir mensajes y mantener el estado de la sala. |
| Sincronización de reproducción | Verificado (automatizado) | Distribución de acciones de reproducción y preferencias de subtítulos y calidad. |
| Relay de licencias y recursos | Verificado (automatizado) | Reenvío de challenges y respuestas entre participantes con extensión registrada; incluye pruebas de ida y vuelta de recursos. |
| Flujo completo entre navegadores reales | Pendiente de validación real | Las pruebas del servidor no sustituyen una sesión de reproducción compartida en Firefox y Chrome reales. |
| Despliegue y disponibilidad del servidor de salas | Pendiente de validación real | El cliente permite configurar el endpoint WebSocket; la publicación de archivos estáticos en GitHub Pages no demuestra que el servicio WebSocket esté disponible. |

La verificación automatizada cubre el protocolo y el comportamiento del backend aislado. No debe interpretarse como prueba de reproducción DRM de extremo a extremo ni como certificación de compatibilidad de Chrome o Firefox.

## Cómo usarlo

### Requisitos

- Firefox o Chrome actualizado.
- Una cuenta propia de Crunchyroll con acceso al episodio.
- La extensión correspondiente instalada y activada en cada participante.
- Un endpoint WebSocket de Watch Party accesible por todos los participantes. En páginas HTTPS debe ser `wss://`.

### Acceso

La página publicada está en:

- [watchparty. en GitHub Pages](https://bukaii.github.io/crunchyroll-watch-party-poc/)

Para entrar en una sala, una persona crea una sala y comparte el código de seis caracteres. Los demás introducen ese código para unirse. Cada participante debe abrir el reproductor con su propia sesión y extensión.

El cliente permite indicar el endpoint WebSocket mediante el parámetro `ws` de la URL o mediante `window.WATCHPARTY_WS_URL`. Si no se configura, utiliza `ws://127.0.0.1:8787/watchparty/ws` en desarrollo local y `wss://bukaii.github.io/watchparty/ws` desde una página HTTPS. La URL predeterminada no garantiza por sí sola que el servicio esté desplegado o disponible.

## Desarrollo local

1. Clona el repositorio y carga la extensión temporal correspondiente:
   - Firefox: abre `about:debugging#/runtime/this-firefox` y carga `extension/firefox/manifest.json`.
   - Chrome: abre `chrome://extensions`, activa el modo para desarrolladores y carga sin empaquetar el directorio `extension/chrome/`.
2. Desde la raíz del repositorio, inicia el servidor estático:

   ```powershell
   python -m http.server 8080 --bind 127.0.0.1
   ```

3. Inicia el backend WebSocket de salas en otra terminal:

   ```powershell
   node -e "require('./diagnostics/watchparty-room-backend/watchparty-ws-server.cjs').startWatchpartyServer({host:'127.0.0.1',port:8787}).listen()"
   ```

4. Abre <http://localhost:8080/>. Para desarrollo local, el reproductor usa el WebSocket de `127.0.0.1:8787` por defecto.

El backend de salas mantiene el estado en memoria y elimina las salas diez minutos después de quedar sin participantes. No es un servicio persistente ni un despliegue multiinstancia.

## Arquitectura

- `web/`: página de salas, reproductor Shaka, controles, catálogo, chat, sincronización y registros técnicos.
- `extension/firefox/`: extensión Firefox (Manifest V3) y puente con el reproductor.
- `extension/chrome/`: extensión Chrome (Manifest V3) y puente equivalente.
- `extension/shared/`: textos, metadatos, panel lateral y monitor de Crunchyroll compartidos entre navegadores.
- `diagnostics/watchparty-room-backend/`: servidor WebSocket y almacenamiento en memoria de las salas.
- `diagnostics/watchparty-room-tests/`: pruebas del estado de sala, sincronización, chat y relay.
- `diagnostics/firefox-extension-tests/`: pruebas automatizadas del comportamiento del puente Firefox.
- `docs/ACTIONS.md`: workflows de CI y publicación.
- `docs/LOGGING.md`: contrato de los registros técnicos.
- `docs/PRIVACIDAD_EXTENSION.md`: tratamiento de datos y permisos de las extensiones.

### Flujo de reproducción y sala

1. Cada extensión observa solicitudes concretas de Crunchyroll y conserva temporalmente las credenciales necesarias en el almacenamiento de sesión del navegador. No las entrega a la página del reproductor.
2. El reproductor solicita catálogo y datos de playback a través de la extensión.
3. En la modalidad nativa, un monitor separado observa el elemento `video` de Crunchyroll y envía solo metadatos de reproducción al background de la extensión. No inserta controles, no modifica la página y no solicita credenciales ni recursos multimedia.
4. El panel lateral consulta ese estado por pestaña. Esta fase no controla el reproductor ni sincroniza salas nativas.
5. Shaka Player utiliza el CDM Widevine del navegador para el procesamiento DRM. El proyecto no extrae ni almacena claves DRM.
6. Los participantes se conectan al servidor WebSocket con un código de sala. El servidor mantiene presencia, catálogo compartido, estado de reproducción y metadatos multimedia.
7. Las solicitudes de licencia y recursos que requieren una sesión de Crunchyroll se retransmiten a un participante con extensión registrada. Cada participante necesita su propia extensión y sesión.
8. El progreso de reproducción se sincroniza con la cuenta de Crunchyroll mediante la extensión, respetando los intervalos y límites implementados.

## Pruebas y validación

Las pruebas automatizadas se ejecutan con Node.js, sin dependencias externas para los tests `.cjs` de las carpetas indicadas:

- `diagnostics/firefox-extension-tests/`
- `diagnostics/watchparty-room-tests/`

La validación de CI también comprueba la sintaxis de JavaScript, los manifiestos de ambos navegadores, la coherencia de versiones, la integridad de recursos web y los archivos necesarios para Pages.

Para ejecutar localmente la validación completa definida por el repositorio, usa en PowerShell el comando de **Validación obligatoria antes de finalizar** de [AGENTS.md](AGENTS.md). Ese comando es la referencia; no mantengas una lista manual de pruebas distinta en este README.

## GitHub Actions y versiones

Los workflows propios siguen los prefijos `CI | acción` y `Release | acción`:

- **CI | Validar y desplegar GitHub Pages:** valida el código y publica el reproductor estático.
- **Release | Enviar versiones de Firefox a Mozilla AMO:** envía en orden las versiones que AMO todavía no recibió y comprueba su estado.
- **Release | Publicar versiones aprobadas en GitHub:** recupera las versiones públicas de AMO, crea o completa sus GitHub Releases y conserva el XPI firmado.

Los disparadores, intervalos, secretos y condiciones de publicación están documentados en [docs/ACTIONS.md](docs/ACTIONS.md). Una versión enviada a AMO no equivale a una versión aprobada y pública. Las descargas oficiales se encuentran en [GitHub Releases](https://github.com/Bukaii/crunchyroll-watch-party-poc/releases/latest); para Firefox, utiliza el XPI adjunto a una versión publicada.

## Seguridad y privacidad

- Cada participante debe usar su propia cuenta y su propia extensión.
- No se deben guardar en el repositorio tokens Bearer, cookies, credenciales Basic, challenges, respuestas de licencia, manifiestos firmados ni segmentos.
- Las credenciales observadas permanecen en el almacenamiento de sesión del navegador; los registros técnicos no deben incluir credenciales ni material DRM.
- No se extraen, almacenan ni reproducen claves DRM ni contenido protegido.
- Los destinos de red y permisos de las extensiones se limitan a los servicios de Crunchyroll, licencias, CDN y recursos necesarios para el playback.
- Consulta [docs/PRIVACIDAD_EXTENSION.md](docs/PRIVACIDAD_EXTENSION.md) y [docs/LOGGING.md](docs/LOGGING.md) para los detalles.

### Seguridad, privacidad y auditoría

La implementación procesa temporalmente credenciales de sesión de Crunchyroll para realizar solicitudes de catálogo, playback, recursos y licencias. Los detalles técnicos, límites, destinatarios y riesgos conocidos están documentados aquí:

- [Modelo de seguridad](docs/SECURITY_MODEL.md): límites de confianza, datos sensibles, almacenamiento y permisos.
- [Flujo de datos](docs/DATA_FLOW.md): recorrido de datos entre Crunchyroll, la extensión, el reproductor y los participantes.
- [Auditoría estática](docs/SECURITY_AUDIT.md): hallazgos comprobables del código, impacto, controles existentes y cuestiones pendientes.
- [Revisión de dependencias](docs/DEPENDENCY_REVIEW.md): función de cada mecanismo sensible, qué depende de él y qué mejoras no requieren eliminarlo.
- [Política de privacidad](docs/PRIVACIDAD_EXTENSION.md): datos procesados, destinatarios y controles disponibles.

La auditoría es una revisión estática del código del repositorio; no constituye una prueba de penetración, una certificación ni una validación de seguridad de Crunchyroll. Las funciones de autenticación, licencias y relay se mantienen documentadas mientras se evalúan sus dependencias y alternativas. No se han retirado como parte de esta revisión.

## Flujo de contribución y Pull Requests

Cada tarea debe realizarse mediante **una única rama temporal y un único Pull Request hacia `main`**:

1. Actualizá la referencia de `main` y creá una sola rama `feat/<tema>`, `fix/<tema>` o `chore/<tema>`.
2. Abrí un único Pull Request hacia `main`. No edites `main` directamente.
3. Si aparecen errores, fallan los checks, hay conflictos o hacen falta ajustes, agregá commits a esa misma rama y actualizá el mismo PR con `git push`. Está prohibido cerrar ese PR para abrir otro por la misma tarea.
4. Mantené el PR abierto hasta que todos los checks de CI y las validaciones locales exigidas por `AGENTS.md` estén aprobados. No declares una validación ejecutada si no la corriste.
5. Si `main` avanza durante la tarea, integrá `origin/main` en la misma rama (mediante merge o rebase) y actualizá el mismo PR. Nunca crees una segunda rama o un segundo PR para continuar esa tarea.
6. Fusioná exclusivamente mediante **Squash merge**, para consolidar los cambios de la rama en un único commit de `main`. No uses merge commit ni rebase como estrategia de fusión.
7. Después del merge, verificá que el PR esté cerrado y fusionado, y eliminá la rama temporal tanto del remoto como del entorno local.

No se considera terminada la tarea mientras el PR siga abierto, los checks requeridos estén fallando o la rama temporal continúe existiendo.

## Licencia y marcas

Proyecto independiente, no afiliado, autorizado ni respaldado por Crunchyroll. Crunchyroll, sus marcas y su contenido pertenecen a sus respectivos titulares. El proyecto no aloja episodios ni ofrece una biblioteca propia. La licencia [MIT](LICENSE) cubre únicamente el código y la documentación originales de este repositorio, no las marcas, servicios, contenido ni dependencias de terceros.
