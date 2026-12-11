# Google Calendar en la aplicación de PC

Agenda y Servicios opcionales enlazan a `/configuracion/google-calendar`. La pantalla está pensada para una persona que trabaja sola y no es técnica: dice de un vistazo qué está conectado, ofrece una **forma sencilla** sin cuentas de desarrollador y deja la sincronización automática como paso opcional. Un cliente OAuth guardado o el estado simulado de la web nunca cuentan como conexión de escritorio. Todo lo de esta página existe solo en la edición de PC.

Capturas con datos ficticios: [`docs/ui-notes/notas-calendario/`](ui-notes/notas-calendario/README.md).

## Dos caminos, combinables

| | Forma sencilla (recomendada) | Cuenta de Google (opcional) |
|---|---|---|
| Qué hay que hacer | Pegar una dirección de Google Calendar y, si se quiere, importar un archivo `.ics` | Crear una vez un cliente OAuth propio en Google Cloud e importarlo |
| Leer compromisos personales | Sí, con la «dirección secreta en formato iCal» | Sí, con el permiso `calendar.freebusy` |
| Llevar las sesiones a Google | A mano: «Descargar mi agenda (.ics)» e importarla en Google | Sola, mientras el programa está abierto (si se activa) |
| Qué se guarda | La dirección, cifrada | Cliente y permisos, cifrados |

### Forma sencilla

1. **Ver tus compromisos personales en la Agenda.** En Google Calendar → Configuración → *Configuración de mis calendarios* → el calendario → *Integrar el calendario* → copiar la **«dirección secreta en formato iCal»** y pegarla. Solo se acepta `https://calendar.google.com/calendar/ical/<id>/(private-…|public)/basic.ics`; cualquier otra dirección se rechaza sin salir a la red. La dirección es una llave de lectura del calendario: se guarda cifrada, nunca se muestra de nuevo ni se escribe en mensajes de error o registros. Si se restablece en Google, hay que pegar la nueva.
2. **Llevar tus sesiones a Google Calendar.** «Descargar mi agenda (.ics)» genera un archivo con la última semana y los próximos 110 días. Se importa en Google desde *Importar y exportar*. Es una copia de ese momento: al cambiar la agenda se descarga e importa otra vez. Los eventos llevan identificador estable, `LAST-MODIFIED` y `SEQUENCE` creciente para que Google reconozca los que ya tenía; las sesiones canceladas aquí hay que borrarlas en Google a mano.

### Cuenta de Google en tres pasos

1. **Importa tu cliente de Google.** En Google Cloud: elegir o crear un proyecto, habilitar *Google Calendar API*, configurar *Google Auth Platform* (si la audiencia queda «en pruebas», añadir el propio correo como usuario de prueba) y crear un cliente OAuth de tipo **Aplicación de escritorio**. Se importa su JSON (o se escriben los datos a mano). No sirve una API key, un cliente web ni una cuenta de servicio.
2. **Autoriza tu cuenta.** El programa abre Google en el navegador del sistema; la pantalla se actualiza sola al volver. La solicitud vence en cinco minutos.
3. **Activa la publicación automática** (opcional, con consentimiento explícito). Desde entonces, al crear, mover o cancelar una sesión el calendario «EscuchaInterna» de Google se actualiza solo.

Google requiere registrar un cliente. Este repositorio no incluye credenciales, tokens ni un proyecto compartido. Con la audiencia «en pruebas», Google puede pedir renovar el permiso cada siete días: **«Volver a autorizar» es un solo clic** (reutiliza el cliente guardado) y está tanto en el paso 2 como en la tarjeta de la Agenda. La verificación pública de Google es un proceso independiente de publicar el código MIT.

Fuentes oficiales: [OAuth para aplicaciones instaladas](https://developers.google.com/identity/protocols/oauth2/native-app), [alcances de Calendar](https://developers.google.com/workspace/calendar/api/auth).

## Uso diario

- **Sincronización de fondo mientras el programa está abierto**: al abrirlo, cada 10 minutos, al volver a la ventana y en cuanto cambia la agenda. No hay tareas con el programa cerrado. Entre pasadas automáticas se respeta un mínimo de 60 segundos; «Sincronizar ahora» y los cambios de agenda lo saltan.
- **Tarjeta en la Agenda**: estado («Al día · revisado a las HH:mm»), cruces con enlace al día afectado, «Sincronizar ahora» y, si Google lo pide, «Volver a autorizar». Sin nada conectado, la tarjeta invita a conectar.
- **Ocupaciones personales en la rejilla**: bloques ámbar de solo lectura con el texto «Ocupado» en Mes, Semana y Día. No se pueden editar ni quitar desde la app, no estiran el horario visible y se descuentan de los «huecos libres de hoy».
- **Avisos de cruce**: antes de guardar («Nueva reservación» avisa si la hora pisa el calendario personal, sin bloquear) y después (lista de sesiones futuras que coinciden, en la tarjeta y en Configuración). Un aviso emergente aparece solo cuando hay cruces nuevos o hace falta reautorizar; nunca por estar sin internet.
- **Sin conexión**: la agenda sigue funcionando, se conservan las últimas ocupaciones conocidas y se reintenta sola. Nada de Google modifica la agenda local.

## Contrato de privacidad

- **A Google solo llegan horarios**: título genérico **Sesión de consulta**, inicio y fin. Nunca nombres, correos, teléfonos, notas, motivos, ubicaciones ni invitados. Esto vale igual para la publicación (manual o automática) y para el archivo `.ics`. Los eventos son privados, no envían invitaciones y sus identificadores son hashes que no revelan los ids locales.
- **De Google solo se lee cuándo hay algo**: intervalos ocupados del calendario principal (free/busy) o las horas de los eventos del feed iCal. Los títulos, descripciones y participantes no se leen ni se guardan. Los eventos marcados como «disponible» y los cancelados se ignoran.
- **Las ocupaciones personales viven solo en memoria** mientras el programa está abierto: no se escriben en la base de datos, en respaldos ni en registros, y la respuesta de la sincronización al navegador no las incluye (la rejilla las recibe ya recortadas desde el servidor local).
- **Las propias sesiones no cuentan como cruce**: una ocupación que una o varias sesiones seguidas cubren *exactamente* se considera la propia agenda (la persona la anotó o la importó) y se descarta. Límite conocido: un compromiso ajeno con el mismo horario exacto que una sesión no se avisa.
- **La publicación automática es opt-in** y está apagada en las conexiones anteriores a esta versión. Solo se publica cuando cambió algo; los eventos sin cambios no se reescriben.
- **Credenciales**: cliente, tokens y dirección iCal se cifran por dueño (AES-256-GCM) y entran en los respaldos cifrados. «Quitar» elimina lo guardado en la consulta; el calendario y los eventos siguen en Google y la revocación global se hace desde la cuenta de Google (puede afectar a otras apps del mismo proyecto, por eso no se ejecuta en silencio).

## Comportamiento técnico

- OAuth Authorization Code con PKCE S256, estado aleatorio de un solo uso y cinco minutos de vigencia, ligado al dueño de la sesión local y al origen `http://127.0.0.1:<puerto>` del programa. El navegador del sistema devuelve el resultado a `/api/desktop/google-calendar/callback`; no se piden códigos pegados. Al completarse se sincroniza de inmediato.
- Alcances: `openid`, `email`, `calendar.app.created` y `calendar.freebusy`. Se crea un calendario secundario llamado **EscuchaInterna**; al reautorizar el mismo cliente y cuenta se conserva, junto con la preferencia de publicación automática.
- Publicación: ventana de ayer a 60 días (automática) o de hasta 120 días y 500 sesiones (manual, en «Opciones avanzadas»). Actualiza horarios existentes, añade los nuevos y retira eventos gestionados por esta cuenta que ya no correspondan. Conserva eventos ajenos. IDs deterministas y un sello por evento permiten reintentar sin duplicar ni reescribir lo que no cambió. Ante un fallo puede haber avances parciales; la huella de «publicado» solo se guarda al terminar.
- Un `401` de Google o un `invalid_grant` al renovar marca la conexión como «necesita reautorización»; un fallo de red la marca como «sin conexión». En ambos casos se conservan las últimas ocupaciones conocidas.
- Lectura iCal: solo `calendar.google.com`, sin seguir redirecciones, 15 s de espera y 5 MB como máximo. Se expanden las recurrencias habituales (`RRULE` diaria/semanal/mensual/anual, `EXDATE`, zonas horarias) dentro de la ventana.
- Rutas locales: `POST /api/calendario/sincronizar` (sesión iniciada, origen y `Host` del propio programa y cabecera `x-escucha-calendar-sync`) y `GET /api/calendario/exportar` (descarga `text/calendar`). Asistentes y profesores no tienen acceso.
- Las operaciones se serializan por dueño para impedir que una renovación concurrente reintroduzca credenciales tras desconectar. Los endpoints de Google son fijos; los errores no muestran cuerpos del proveedor, códigos, tokens ni la dirección iCal.

## Persistencia

Sin cambios de esquema. La cuenta de Google reutiliza la fila `integration_connections` del proveedor `google_calendar` (contrato `desktop_oauth: v1`, ahora con `auto_publish` y la huella de lo publicado); la dirección iCal usa una fila del proveedor `google_calendar_ical`. Ambas filtradas por `owner_user_id` y con `config_json` cifrado con AAD por fila/proveedor/dueño. Solo el resumen (cuenta, fechas, si hay dirección) pasa a la UI.

## Código

Dominio y casos de uso en `src/contexts/practitioner/` (`sync-personal-calendar`, `connect-calendar-feed`, `export-agenda-calendar`, `google-calendar`), con puertos `GoogleCalendarGateway`, `CalendarFeedReader`, `CalendarFeedRepository` y `CalendarSyncJournal` y sus adaptadores en `infrastructure/`. Interfaz en `src/app/(app)/configuracion/google-calendar/`, `src/components/calendar-sync/` y `src/app/(app)/agenda/`.

## Verificación

- Pruebas unitarias: PKCE/estado/expiración/replay/origen, consentimiento, reautorización, cifrado por dueño, proyección mínima de horarios, errores opacos, publicación idempotente y sin reescrituras, lectura iCal (recurrencias, zonas, eventos propios), validación de la dirección, archivo `.ics` sin datos de pacientes, sincronización (ventana, intervalo mínimo, cruces, fallos de red, propias sesiones) y bloques de la Agenda.
- E2E de escritorio (`npm run desktop:e2e`): entrada desde Servicios y Agenda, rechazo de una dirección que no es la de Google, descarga `.ics`, rechazo de la sincronización sin la cabecera propia, formulario OAuth, limpieza del secreto, URL de autorización y callback cancelado, sin llamar a Google.
- Prueba manual con un Google **simulado** (sin cuentas reales): conexión iCal, autorización, publicación automática al crear una cita, cruces, reautorización en un clic, modo sin conexión, temas Día y Noche.
- **Sin verificar**: el comportamiento real de Google al reimportar un `.ics` (si actualiza o duplica según la cuenta), la autorización con un cliente y una cuenta reales, y los diálogos de Electron al abrir Google o guardar el `.ics`. Requieren la cuenta de su propietario.
