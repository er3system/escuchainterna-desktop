# Google Drive y OneDrive conectados desde el programa

La persona conecta su propia cuenta desde el navegador, sin instalar Drive para escritorio ni elegir una carpeta. No hay servidor del proyecto de por medio. La copia manual en una carpeta sigue disponible: `docs/desktop-sync.md`.

## Tres modos

| Modo | Dónde vive la consulta | Sin internet |
| --- | --- | --- |
| En esta PC y en la nube (`mixto`) | En la PC, con copia cifrada automática | Funciona; se sube al volver |
| Solo en la nube (`nube`) | En la nube; en la PC solo mientras está abierta | No abre |
| Solo en esta PC | En la PC; sin conexión con la nube | Funciona |

- Se copia a los 20 segundos de abrir, cada 10 minutos si algo cambió, con «Copiar ahora» y al cerrar.
- Al abrir, si la nube trae una continuación de la consulta y aquí no hay cambios propios, se trae sola.
- Si dos PCs escribieron a la vez, la persona elige una versión. Los expedientes no se combinan. Al traer la de la nube, la de la PC queda como consulta anterior.
- En «solo nube», la consulta se quita de la PC después de volver a descargar la última copia y comprobarla. Si algo falla, se queda en la PC y se dice. Si Windows se apaga con el programa abierto, también se queda y se sube la próxima vez. No es un borrado seguro del disco.
- Se conservan las 10 últimas copias, la última de cada día durante dos semanas y la última de cada semana durante dos meses.
- El límite es el de los respaldos: 256 MB de consulta.

## Cifrado

La llave es el código de recuperación (6 grupos de 5, unos 145 bits), creado en la PC. Windows lo guarda protegido en `cloud.bin` junto con el permiso de la cuenta. Nunca se envía. Sin él nadie puede abrir las copias.

`<nombre> <uuid>.eichannel` es el mismo archivo que usa la sincronización por carpeta. Cada `<nombre> <uuid>.eicloud` contiene `EICLOUD1`, la longitud (4 bytes), un encabezado AES-256-GCM y un respaldo `EIBACKUP1`. El encabezado lleva `{ format, id, channel, device, version, replaces, fingerprint, backupHash, createdAt }`. Las copias vigentes son las que ninguna otra incluye en `replaces`. Una PC con una versión anterior del programa no recibe copias de una más nueva.

El servicio ve el número de archivos, su tamaño y su fecha. No ve nombres, expedientes ni correos.

## Continuar con Google

Sirve para crear la cuenta y para entrar. La cuenta sigue siendo local: Google solo confirma quién es la persona.

- El programa abre el navegador (PKCE, `nonce`, vuelta a un puerto local), pide `openid email` y comprueba emisor, destinatario, vencimiento, `nonce` y correo verificado. Se guardan el identificador de la cuenta de Google y su correo, en `google_identities`.
- Al crear la cuenta se puede marcar «Guardar también una copia cifrada en mi Google Drive»: se pide además `drive.file` y la conexión reutiliza ese permiso, que solo vive en memoria 15 minutos y sirve una vez.
- Que el correo coincida no basta: una cuenta que ya existe pide su contraseña una vez antes de vincularse. También se vincula o se quita en Configuración → Seguridad.
- La contraseña de reserva es obligatoria: es la entrada sin internet. La verificación en dos pasos se sigue pidiendo.
- El programa entrega el resultado a la página firmado con `SESSION_SECRET`, con origen, vencimiento de 15 minutos y un solo uso (`google-identity.cjs`, `desktopGoogleIdentity.ts`).

OneDrive está programado pero aparcado: sin su identificador no se ofrece, y los textos de ayuda hablan solo de Google Drive.

## Registrar el programa (quien publica el instalador)

El repositorio no trae identificadores. Sin ellos el instalador se construye igual y no ofrece la conexión directa.

**Google** — en Google Cloud: crear un proyecto, habilitar *Google Drive API*, configurar *Google Auth Platform* con audiencia externa, añadir solo `openid`, `email` y `.../auth/drive.file`, y crear un cliente de tipo **Aplicación de escritorio**. Publicarlo «en producción»: en pruebas el permiso caduca a los siete días. Para que se vea el nombre del programa hace falta verificar la marca (página principal y política de privacidad en un dominio propio).

**Microsoft** — en Microsoft Entra: registrar una aplicación para «cuentas de cualquier directorio y cuentas personales», añadir la plataforma **Aplicaciones móviles y de escritorio** con `http://localhost`, permitir flujos de cliente público y añadir los permisos delegados `Files.ReadWrite.AppFolder`, `offline_access`, `openid`, `email` y `profile`. Algunas organizaciones bloquean programas de editores sin verificar.

Guardar como secretos del repositorio `ESCUCHAINTERNA_GOOGLE_CLIENT_ID`, `ESCUCHAINTERNA_GOOGLE_CLIENT_SECRET` y `ESCUCHAINTERNA_MICROSOFT_CLIENT_ID`. `npm run desktop:package` los escribe en `desktop/cloud-clients.json`, que está en `.gitignore`. En una aplicación de escritorio estos datos se pueden extraer del instalador y no protegen cuentas por sí solos; quedan fuera del repositorio para que otras compilaciones usen los suyos.

## Código y pruebas

`cloud-oauth.cjs` (permiso con PKCE y vuelta a un puerto local), `cloud-providers.cjs` (Drive y Graph), `cloud.cjs` (formato, versiones y limpieza), `cloud-desk.cjs` (abrir, trabajar y cerrar), `cloud-pack.cjs` (cifrado en otro proceso) y `cloud-window.cjs`. Las pruebas de `desktop/tests/cloud.test.cjs` usan un Google Drive y un OneDrive simulados. **Sin verificar:** las cuentas reales de Google y Microsoft, que requieren los identificadores.
