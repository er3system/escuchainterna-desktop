# Actualizaciones del programa

El programa mira si hay una versión nueva unos segundos después de abrirse, y cuando se pide desde **Ayuda › Buscar actualizaciones…**. Siempre pregunta antes de descargar y antes de instalar. «Más tarde» aplaza el aviso un día. La búsqueda al abrir se apaga en **Ayuda › Buscar actualizaciones al abrir**.

La consulta de versión es una petición sin cookies ni identificadores: no envía ningún dato de la cuenta ni de los pacientes. El servidor de descargas ve la dirección IP, como cualquier web. Sin internet, el programa funciona igual.

Las versiones anteriores a la 0.9.2 no llevan actualizador: hay que instalar una vez la 0.9.2 o posterior a mano.

## Qué pasa con las cuentas y los datos

Los datos viven en `%APPDATA%\escuchainterna-desktop`, fuera de la carpeta del programa; el instalador no la toca (`desktop/data-location.cjs`). Al pulsar «Instalar ahora», y en este orden:

1. Se guarda lo que haya escrito en pantalla. Si no se puede, se pregunta.
2. Se para el servidor local y se comprueba la base de datos.
3. Se copia la consulta (base, claves y archivos de pacientes) en `antes-de-actualizar\<versión>-<fecha>`. Solo se conserva la última copia completa. La biblioteca no se copia.
4. Se comprueba otra vez la huella del instalador y se ejecuta. El programa se abre solo al terminar.

Si algo falla antes del paso 4, la consulta se vuelve a abrir como estaba.

**Volver a la copia:** cierra el programa, cambia el nombre de `workspace` (por ejemplo, a `workspace.dañada`), copia la carpeta de `antes-de-actualizar` con el nombre `workspace` y mueve a ella `biblioteca` si existía. Solo funciona con el mismo usuario de Windows. Si la versión nueva cambió el formato de los datos, instala también la versión que da nombre a la copia. No sustituye al respaldo cifrado.

## Cómo se confía en una versión

`version.txt` lleva la versión, el tamaño, la huella SHA-256 y las novedades, firmados con Ed25519. La clave pública va dentro del programa (`desktop/update-channel.json`); la privada la guarda solo quien mantiene el proyecto, fuera del repositorio, de GitHub y de Cloudflare. Quien controle el servidor de descargas no puede hacer que se instale otra cosa, y nunca se instala una versión anterior.

Si se pierde la clave privada, los programas instalados dejan de aceptar versiones y hay que instalar a mano una con otra clave.

## El servidor de descargas

`descargas/` es un proyecto de Cloudflare Pages que entrega lo guardado en el depósito R2 `escuchainterna-descargas`:

| Dirección | Qué da |
| --- | --- |
| `/version.txt` | El aviso firmado que leen los programas |
| `/EscuchaInterna-X.Y.Z-Windows-x64.exe` | Ese instalador |
| `/ultima` | Lleva al instalador más reciente. Es el enlace de la web |

Se despliega desde `descargas/` con `npx wrangler@4 pages deploy --project-name escuchainterna --branch main`. Solo hace falta si cambia ese código, no en cada versión. No cambies su dirección: va escrita dentro de los programas instalados.

## Publicar una versión

1. Sube el número en `package.json`, `package-lock.json` y `desktop/package.json`, y espera a que pase la comprobación de Windows. `scripts/desktop-update-smoke.mjs` instala la versión que ya tiene la gente, crea una cuenta y un paciente ficticios y actualiza dos veces.
2. Descarga el instalador de esa ejecución (`EscuchaInterna-Windows-x64`).
3. Escribe las novedades en un JSON: `{ "es": ["…"], "en": ["…"] }`.
4. Con la sesión de Cloudflare iniciada en `wrangler`:

```powershell
node scripts/desktop-publish.mjs publicar --instalador RUTA.exe --clave RUTA\clave-privada.pem --novedades novedades.json --ensayo
```

`--ensayo` solo enseña lo que se firmaría. Sin él, sube el instalador, comprueba que se descarga idéntico y cambia el aviso al final. Una versión publicada no se reemplaza por otra con el mismo número.
