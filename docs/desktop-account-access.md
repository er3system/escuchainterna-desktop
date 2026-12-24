# Acceso local, cuenta recordada y ubicación de la consulta

En el inicio de sesión, «Recordar cuenta en esta PC» conserva únicamente el correo en una cookie HttpOnly de 30 días y hace persistente la cookie de sesión durante ese mismo plazo. Las cookies pertenecen al host local y siguen disponibles cuando el servidor arranca en otro puerto. La firma, el plazo y el epoch se verifican en el servidor. La elección se incluye en el reto firmado del segundo factor; recordar una cuenta nunca lo omite.

Sin marcar la casilla, la sesión utiliza una cookie de sesión. Cerrar sesión elimina la autorización y conserva el correo recordado. Para olvidarlo, inicia sesión con la casilla desmarcada. No se guarda la clave ni un token en localStorage.

## Recuperar una cuenta

Escribe el correo local y pulsa «¿Olvidaste tu contraseña?» dentro de la aplicación de Windows. El proceso nativo abre la pantalla para crear la nueva clave. Esta operación confía en el acceso al perfil de Windows, igual que los datos y respaldos locales: no verifica la propiedad de una cuenta Google ni recupera una cuenta del sitio web. En equipos compartidos utiliza perfiles de Windows distintos y bloquea tu sesión cuando te ausentes.

La contraseña nueva debe tener al menos 10 caracteres con letras y números, o ser una frase de 14 caracteres o más; se rechazan claves comunes. El enlace dura una hora y solo puede usarse una vez. El cambio, el consumo del token, la invalidación de sesiones y la limpieza del bloqueo por intentos se confirman juntos en una transacción. Los expedientes, archivos, catálogos y claves de cifrado permanecen iguales.

## Dónde vive tu consulta (y por qué una actualización no la pierde)

La consulta completa —base de datos, adjuntos y las claves de cifrado selladas para tu usuario de Windows (`installation-keys.bin`)— vive siempre en `%APPDATA%\escuchainterna-desktop\workspace`. Esa ubicación está fijada en `desktop/data-location.cjs` y **no depende del nombre del paquete, del producto ni de la versión**: instalar una versión nueva, cambiar la carpeta de instalación o desinstalar el programa no la mueve ni la borra. Una prueba (`desktop/tests/data-location.test.cjs`) impide cambiar esos nombres por accidente; si alguna vez hiciera falta mover los datos, tendría que ser con una migración explícita que conserve la carpeta anterior.

- **Ayuda → Acerca de EscuchaInterna** muestra la carpeta de datos y cuántas consultas anteriores se conservan junto a ella.
- Cada vez que se restaura un respaldo o se recibe una versión de Drive, la consulta que había queda intacta en `workspace.previous-<fecha>`, al lado de la actual. **Archivo → Consultas anteriores…** manda las más antiguas a la Papelera de Windows; la más reciente siempre se conserva.
- Las claves están ligadas a tu usuario de Windows. Copiar la carpeta a otro usuario u otra PC no sirve: para eso están **Archivo → Crear respaldo cifrado…** y la sincronización con Drive, que llevan las claves dentro del archivo protegido por contraseña.

## Si el programa abre sin tu cuenta

Cuando la instalación no tiene ninguna cuenta, el inicio de sesión lo dice («Esta instalación todavía no tiene cuentas») en lugar de responder «correo o contraseña incorrectos». Los datos no se borran solos; lo habitual es que estén en otro sitio:

1. **Otro usuario de Windows u otra PC**: cada perfil tiene su propia consulta. Tráela con un respaldo cifrado o con Drive.
2. **Otro programa**: la primera aplicación «Escucha Interna» (junio de 2026, con espacio en el nombre) es distinta, guarda en `%APPDATA%\escuchainterna` y no tiene cuentas ni expedientes.
3. **La versión local de desarrollo** (la carpeta del proyecto, `data/escuchainterna.db`, que se abre en `localhost`): es otra base y, además, cifra con otra clave (ver abajo).
4. **Una consulta anterior conservada**: revisa las carpetas `workspace.previous-<fecha>` desde **Archivo → Abrir carpeta de datos**.

## Traer una consulta desde la versión local de desarrollo

No basta con copiar el archivo. En desarrollo, sin `DATA_ENCRYPTION_KEY`, los campos clínicos se cifran con una clave derivada de `SESSION_SECRET`; el programa usa la clave propia de su instalación. Copiar la base tal cual dejaría los expedientes ilegibles. El traslado tiene que volver a cifrar, con la clave del programa:

- cada valor `enc:v1:` de cualquier tabla (`FieldEncryption`),
- el índice ciego del documento (`patients.document_hash`), recalculado desde el documento en claro,
- las configuraciones `enc:cfg:v1:` de `integration_connections` (llevan la fila, el proveedor y el dueño como datos autenticados; el programa las valida al arrancar y no inicia si alguna no abre),
- los adjuntos con cabecera `encb1:` en `uploads/`.

Y debe hacerse con el programa cerrado, sobre una copia consistente de la base (`VACUUM INTO` desde una conexión de solo lectura, que incluye lo pendiente en el WAL), construyendo el espacio nuevo en una carpeta aparte y conservando el anterior como `workspace.previous-<fecha>`. La comprobación que da confianza es una huella lógica por tabla en la que los valores cifrados cuentan por su texto en claro: origen y destino deben coincidir en todas las tablas, y ningún valor debe abrir ya con la clave antigua. Las cuentas de demostración del entorno de desarrollo (dominio `.test`, contraseña pública) deben quedar suspendidas en el destino, y la cuenta principal debe estrenar contraseña con «¿Olvidaste tu contraseña?» si aún usaba la de demostración.

## Frontera nativa

- IPC `desktop:recover-account(email)`: solo el WebContents principal, su frame principal y la ruta `/login` del origen local exacto. El preload expone `recoverLocalAccount(email)`; el token no se devuelve al renderer de login.
- `POST /api/desktop/account-recovery`: cuerpo `{ email }`, cabecera `X-Desktop-Recovery`. La prueba HMAC, con propósito separado, vincula correo, origen, fecha y nonce. Dura 30 segundos y se consume una sola vez. Se rechazan cabeceras Origin, peticiones sin firma, otros puertos, cuerpos grandes y la edición web.
- Se reutiliza `RequestPasswordReset` con el adaptador `DesktopPasswordResetNotifier`: la entrega ocurre abriendo el enlace desde el proceso nativo, sin correo, outbox ni proveedor externo. El guardado reutiliza `ResetPassword` y el hash scrypt.
- El ejecutable admite `--recover-local-account=correo` para abrir esta misma recuperación al arrancar; no recibe contraseñas por argumentos. Esto tampoco cambia la clave hasta que la persona complete el formulario.
- La recuperación pública `/recuperar` conserva su política: el enlace no se devuelve a un navegador anónimo de producción.

## Comprobar

`npm run desktop:test` cubre la ubicación fija de la consulta y `npm run desktop:e2e` el aviso de instalación vacía (aparece sin cuentas y desaparece al crear la primera). Además ejecuta `npm run typecheck`, `npm test`, `npm run build`, `npm run desktop:build`, `npm run desktop:dir`, `npm run desktop:smoke` y `node scripts/desktop-account-smoke.mjs`. El último script crea cuentas ficticias en una carpeta aislada: comprueba recuperación, rechazo de pruebas repetidas y anónimas, invalidación de sesiones, ausencia de envíos externos, correo al cambiar de puerto y cookies con/sin persistencia. Nunca usa la base instalada del usuario.
