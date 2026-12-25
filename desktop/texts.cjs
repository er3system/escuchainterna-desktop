// Textos de la parte nativa del programa (menús, diálogos de Windows y avisos de error),
// en español e inglés. La consulta informa su idioma (`<html lang>`) y la ventana lo sigue.
// Una prueba comprueba que los dos idiomas tienen las mismas claves y que todo error que
// lanza la parte nativa tiene traducción.

const LANGUAGES = ['es', 'en'];
const LANGUAGE_COOKIE = 'ei-lang';

function parseLanguage(value) {
  return LANGUAGES.includes(value) ? value : null;
}

/** Primer idioma del sistema que sea español o inglés; si no hay ninguno, español. */
function systemLanguage(locales) {
  for (const locale of Array.isArray(locales) ? locales : []) {
    const language = parseLanguage(String(locale).toLowerCase().split(/[-_]/)[0]);
    if (language) return language;
  }
  return 'es';
}

const TEXTS = {
  es: {
    menuBarLabel: 'Menú del programa',
    cancel: 'Cancelar',
    busy: 'Hay otra operación de datos en curso.',
    busyOther: 'Hay otra operación en curso. Espera a que termine.',
    startFailed: 'No se pudo iniciar EscuchaInterna',
    external: { title: 'Abrir enlace externo', message: host => `Abrir ${host} en tu navegador`, open: 'Abrir navegador' },
    unsaved: {
      title: 'Hay texto sin guardar', message: 'No se pudo guardar lo último que escribiste.',
      detail: 'Quédate para copiarlo o volver a intentarlo. Si sales ahora, esos cambios se pierden.', stay: 'Quedarme', leave: 'Salir sin guardar',
    },
    server: {
      title: 'EscuchaInterna se detuvo', message: 'La parte del programa que guarda tus datos se cerró y no se pudo volver a abrir.',
      detail: 'Lo que ya estaba guardado se conserva. Vuelve a intentarlo o cierra el programa y ábrelo de nuevo.', retry: 'Volver a intentar', quit: 'Cerrar el programa',
    },
    previous: {
      title: 'Consultas anteriores', none: 'No hay consultas anteriores guardadas.', onlyLatest: 'Solo se conserva la consulta anterior más reciente.',
      latestDetail: latest => `Se guarda por si necesitas volver a ella: ${latest}`,
      question: (count, megabytes) => `¿Mover ${count === 1 ? 'una consulta anterior' : `${count} consultas anteriores`} a la Papelera de reciclaje? ${count === 1 ? 'Ocupa' : 'Ocupan'} unos ${megabytes} MB.`,
      detail: latest => `Son copias completas que el programa guardó al restaurar o recibir otra consulta. Contienen expedientes. Tu consulta actual no cambia y la copia más reciente se conserva: ${latest}. Vacía la Papelera cuando estés seguro de que no las necesitas.`,
      confirm: 'Mover a la Papelera', done: count => count === 1 ? 'La consulta anterior está en la Papelera de reciclaje.' : `Las ${count} consultas anteriores están en la Papelera de reciclaje.`,
      failed: 'No se pudieron mover todas las consultas anteriores. Las que quedan siguen en la carpeta de datos.',
    },
    password: { restoreTitle: 'Restaurar respaldo', createTitle: 'Crear respaldo' },
    menu: {
      file: 'Archivo', dataFolder: 'Abrir carpeta de datos', catalogsFolder: 'Abrir carpeta de catálogos', sync: 'Respaldo y sincronización…', prepareDrive: 'Preparar carpeta en Mi unidad…',
      createBackup: 'Crear respaldo cifrado…', restoreBackup: 'Restaurar respaldo…', previousWorkspaces: 'Consultas anteriores…', savePdf: 'Guardar PDF…', print: 'Imprimir…', quit: 'Salir',
      edit: 'Edición', undo: 'Deshacer', redo: 'Rehacer', cut: 'Cortar', copy: 'Copiar', paste: 'Pegar', selectAll: 'Seleccionar todo',
      view: 'Vista', reload: 'Recargar', actualSize: 'Tamaño original', zoomIn: 'Acercar', zoomOut: 'Alejar', fullScreen: 'Pantalla completa',
      help: 'Ayuda', guide: 'Guía de uso en PC', support: 'Apoyar a Laroc en Ko-fi', source: 'Código y contribuciones en GitHub', checkUpdates: 'Buscar actualizaciones…', automaticUpdates: 'Buscar actualizaciones al abrir', about: 'Acerca de EscuchaInterna',
    },
    update: {
      title: 'Actualizaciones', latest: version => `Ya tienes la última versión (${version}).`, available: version => `Hay una versión nueva: ${version}`,
      availableDetail: megabytes => `Son unos ${megabytes} MB. Puedes seguir trabajando mientras se descarga. Tus cuentas, pacientes y archivos se quedan en esta PC.`,
      later: 'Más tarde', download: 'Descargar', ready: version => `La versión ${version} está lista para instalar`,
      readyDetail: 'El programa guardará lo que tengas escrito, hará una copia de tu consulta y se cerrará. Se vuelve a abrir solo al terminar, en uno o dos minutos.', install: 'Instalar ahora',
      failed: 'No se pudo actualizar', failedDetail: 'Tu consulta sigue como estaba. Comprueba la conexión a internet y vuelve a intentarlo desde Ayuda › Buscar actualizaciones.',
    },
    about: {
      version: version => `Versión ${version}`, close: 'Cerrar',
      lead: 'Un programa libre para llevar tu consulta. Todo se guarda en esta PC y las actualizaciones no lo mueven.',
      where: workspace => `Tu consulta está en ${workspace}`,
      previous: (count, latest) => `\nTambién se ${count === 1 ? 'conserva una consulta anterior' : `conservan ${count} consultas anteriores`} (la más reciente: ${latest}).`,
    },
    pdf: { title: 'Guardar PDF', failed: 'No se pudo guardar el PDF. Inténtalo de nuevo.', filter: 'Documento PDF' },
    connect: {
      pickerTitle: 'Crea o selecciona EscuchaInterna en Mi unidad · disponible sin conexión',
      noSingleDrive: 'No se encontró una única Mi unidad de Google Drive en esta PC. Elige la carpeta a mano.',
    },
    useDrive: {
      noSingle: 'No se encontró una única Mi unidad.',
      noSingleDetail: 'Inicia sesión en Drive para escritorio. Si usas una carpeta reflejada o varias cuentas, selecciónala desde Respaldo y sincronización.',
      reconnect: 'Vuelve a conectar la carpeta desde Respaldo y sincronización.',
      reconnectDetail: 'Windows no pudo leer la configuración guardada. Tu consulta se conserva.',
      title: 'Usar Mi unidad', message: '¿Preparar tu carpeta de sincronización en Google Drive?',
      detail: destination => `Se copiarán solo las versiones cifradas a:\n${destination}\n\nLa carpeta original se conserva y se reutiliza tu contraseña guardada. Marca la carpeta nueva disponible sin conexión en Drive. Después publica los cambios guardados de la consulta.`,
      confirm: 'Usar Mi unidad', errorTitle: 'Preparar Drive', failed: 'No se pudo preparar la carpeta. La consulta se conserva.',
    },
    sync: {
      title: 'Sincronización cifrada',
      receiveQuestion: '¿Usar en esta PC la versión seleccionada de Drive?', publishQuestion: '¿Publicar tu consulta completa en la carpeta de Drive?',
      localChanges: 'Este equipo contiene cambios propios. ',
      receiveDetail: 'Se reemplazará el espacio completo, incluidas todas las cuentas, expedientes y archivos. La consulta actual se conservará íntegra en una carpeta anterior. Las versiones de Drive se conservan; no se combinan expedientes automáticamente. Guarda cualquier formulario antes de continuar.',
      publishDetail: 'Se copiarán todas las cuentas, expedientes, archivos y claves dentro de un archivo cifrado. Guarda primero tus formularios. Espera a que Google Drive termine de subirlo antes de continuar en otra PC.',
      receiveConfirm: 'Conservar copia y recibir', publishConfirm: 'Publicar versión cifrada',
      received: 'La consulta recibida está lista.', unchanged: 'No hay cambios nuevos que publicar.', published: 'Versión cifrada guardada en la carpeta.',
      receivedDetail: previous => `La consulta anterior se conserva en:\n${previous}\n\nUsa la cuenta de la consulta recibida para iniciar sesión.`,
      publishedDetail: 'Google Drive realiza la subida. Comprueba su estado y espera a que termine; EscuchaInterna no confirma la entrega a la nube.',
      errorTitle: 'No se pudo sincronizar', failed: 'Los datos de la consulta se conservan.',
      onlySyncScreen: 'Esta operación solo está disponible en la pantalla de sincronización del programa.',
      disconnectTitle: 'Desconectar sincronización', disconnectQuestion: '¿Desconectar esta PC de la carpeta?',
      disconnectDetail: 'La consulta local y las versiones cifradas en Drive se conservan.', disconnectConfirm: 'Desconectar',
      noFolder: 'Conecta primero una carpeta de sincronización.',
    },
    cloud: {
      later: 'Ahora no', packFailed: 'No se pudo preparar la copia. Tu consulta se conserva y se volverá a intentar.',
      savePdf: 'Guardar hoja de recuperación', pdfName: 'EscuchaInterna - hoja de recuperación.pdf', pdfFilter: 'Documento PDF',
      opening: {
        bringing: 'Trayendo tu consulta de la nube…', failed: 'No se pudo abrir tu consulta',
        detail: 'En el modo «Solo en la nube» el programa necesita internet para abrir. Tu copia sigue en tu cuenta.',
        again: 'Puedes empezar otra vez y conectar tu cuenta con tu código de recuperación. Las copias de la nube no cambian.',
        quit: 'Cerrar', retry: 'Volver a intentar', reconnect: 'Conectar mi cuenta', restart: 'Empezar otra vez',
      },
      closing: {
        saving: 'Guardando tu copia en la nube…', skip: 'Cerrar sin esperar', title: 'La consulta sigue en esta PC', message: 'No se pudo dejar tu consulta en la nube.',
        detail: 'Si cierras ahora, tu consulta se queda guardada en esta PC para no perder nada. Se subirá la próxima vez que abras el programa con internet.', leave: 'Cerrar y dejarla en esta PC', retry: 'Volver a intentar',
      },
      onlyCloud: {
        title: 'Solo en la nube', message: '¿Guardar tu consulta solo en la nube?',
        detail: 'Al cerrar, el programa sube tu consulta, comprueba la copia y la quita de esta PC. Para abrirla necesitarás internet y tu cuenta: si pierdes el acceso a ella o tu código de recuperación, pierdes los expedientes. Mientras trabajas hay una copia en esta PC.',
        previous: count => `\n\nEn esta PC quedan consultas anteriores (${count}). Puedes retirarlas desde Archivo › Consultas anteriores.`, confirm: 'Usar solo la nube',
      },
      disconnect: {
        title: 'Trabajar solo en esta PC', message: '¿Desconectar esta PC de la nube?',
        detail: 'Tu consulta se queda en esta PC y deja de copiarse. Las copias que ya están en tu cuenta no se borran: puedes quitarlas tú desde tu nube.', confirm: 'Desconectar',
      },
      chooseLocal: {
        title: 'Elegir versión', message: '¿Seguir con la consulta que tienes abierta en esta PC?',
        detail: 'Reemplazará a la otra versión en todas tus PCs. Lo que se escribió solo en la otra versión no se combina; esa copia se conserva un tiempo en tu nube.', confirm: 'Seguir con la de esta PC',
      },
      chooseCloud: {
        title: 'Elegir versión', message: '¿Traer a esta PC la versión de la nube?',
        detail: 'Lo que se escribió solo en esta PC no se combina. Tu consulta actual se guarda completa como consulta anterior, por si necesitas mirar algo.',
        simple: 'El programa se cierra unos segundos y vuelve a abrirse con la consulta al día.', confirm: 'Traer la de la nube',
      },
      lostCode: {
        title: 'Sin el código', message: '¿Empezar una copia nueva en esta cuenta?',
        detail: 'Sin su código, la copia que ya está en la cuenta no se puede abrir, y nadie puede recuperarla. La copia nueva se hará con la consulta de esta PC y tendrá otro código.', confirm: 'Empezar una copia nueva',
      },
      arrived: { title: 'Hay cambios de otra PC', message: 'Tu consulta tiene una versión más nueva en la nube.', detail: 'Ábrela en Respaldo y sincronización antes de seguir escribiendo aquí.', open: 'Ver ahora' },
    },
    consent: { onlyConsentScreen: 'Selecciona la carpeta desde Consentimientos.', pickerTitle: 'Carpeta privada de recepción de consentimientos · distinta de los respaldos' },
    backup: {
      restorePicker: 'Restaurar consulta', savePicker: 'Guardar respaldo cifrado', filter: 'Respaldo cifrado EscuchaInterna',
      outsideData: 'Guarda y abre respaldos fuera de la carpeta de datos de la aplicación.', tooLarge: 'El archivo supera el tamaño máximo de respaldo.',
      restoreTitle: 'Restaurar consulta', restoreMessage: 'Se reemplazará tu consulta por el respaldo seleccionado.',
      restoreDetail: 'La consulta actual se conservará completa en una carpeta anterior. Cierra los formularios sin guardar antes de continuar.', restoreConfirm: 'Restaurar consulta',
      createTitle: 'Crear respaldo completo', createMessage: 'La consulta se cerrará brevemente para copiarla completa.',
      createDetail: 'Guarda primero los formularios que tengas abiertos.', createConfirm: 'Crear respaldo',
      restoredTitle: 'Consulta restaurada', savedTitle: 'Respaldo guardado', restored: 'El respaldo se restauró completo.', saved: 'El respaldo cifrado está listo.',
      restoredDetail: previous => `La consulta anterior se conserva en: ${previous}`,
      savedDetail: 'Guarda este archivo y su contraseña por separado. Incluye tus archivos y claves para poder restaurar en otra PC.',
      errorTitle: 'Respaldo de la consulta', failed: 'No se pudo completar la operación. Los datos se conservan.',
    },
    recovery: { onlyLogin: 'La recuperación solo está disponible desde el inicio de sesión del programa.' },
    google: { onlyAccount: 'Continuar con Google solo está disponible al entrar, al crear tu cuenta o en Seguridad.' },
    invalidPdfName: 'Nombre de documento inválido.',
    pdfOnlyMain: 'Guarda el PDF desde la ventana principal de EscuchaInterna.',
  },
  en: {
    menuBarLabel: 'Program menu',
    cancel: 'Cancel',
    busy: 'Another data operation is in progress.',
    busyOther: 'Another operation is in progress. Wait for it to finish.',
    startFailed: 'EscuchaInterna could not start',
    external: { title: 'Open external link', message: host => `Open ${host} in your browser`, open: 'Open browser' },
    unsaved: {
      title: 'There is unsaved text', message: 'The last thing you typed could not be saved.',
      detail: 'Stay to copy it or try again. If you leave now, those changes are lost.', stay: 'Stay', leave: 'Leave without saving',
    },
    server: {
      title: 'EscuchaInterna stopped', message: 'The part of the program that saves your data closed and could not be reopened.',
      detail: 'Everything already saved is kept. Try again, or close the program and open it once more.', retry: 'Try again', quit: 'Close the program',
    },
    previous: {
      title: 'Earlier practices', none: 'There are no earlier practices kept.', onlyLatest: 'Only the most recent earlier practice is kept.',
      latestDetail: latest => `It is kept in case you need to go back to it: ${latest}`,
      question: (count, megabytes) => `Move ${count === 1 ? 'one earlier practice' : `${count} earlier practices`} to the Recycle Bin? ${count === 1 ? 'It takes' : 'They take'} up about ${megabytes} MB.`,
      detail: latest => `They are full copies the program kept when restoring or receiving another practice. They contain records. Your current practice does not change and the most recent copy is kept: ${latest}. Empty the Recycle Bin once you are sure you do not need them.`,
      confirm: 'Move to Recycle Bin', done: count => count === 1 ? 'The earlier practice is in the Recycle Bin.' : `The ${count} earlier practices are in the Recycle Bin.`,
      failed: 'Not all earlier practices could be moved. The remaining ones are still in the data folder.',
    },
    password: { restoreTitle: 'Restore backup', createTitle: 'Create backup' },
    menu: {
      file: 'File', dataFolder: 'Open data folder', catalogsFolder: 'Open catalogs folder', sync: 'Backup and sync…', prepareDrive: 'Prepare folder in My Drive…',
      createBackup: 'Create encrypted backup…', restoreBackup: 'Restore backup…', previousWorkspaces: 'Earlier practices…', savePdf: 'Save PDF…', print: 'Print…', quit: 'Exit',
      edit: 'Edit', undo: 'Undo', redo: 'Redo', cut: 'Cut', copy: 'Copy', paste: 'Paste', selectAll: 'Select all',
      view: 'View', reload: 'Reload', actualSize: 'Actual size', zoomIn: 'Zoom in', zoomOut: 'Zoom out', fullScreen: 'Full screen',
      help: 'Help', guide: 'Guide to using the PC program', support: 'Support Laroc on Ko-fi', source: 'Source code and contributions on GitHub', checkUpdates: 'Check for updates…', automaticUpdates: 'Check for updates on startup', about: 'About EscuchaInterna',
    },
    update: {
      title: 'Updates', latest: version => `You already have the latest version (${version}).`, available: version => `A new version is available: ${version}`,
      availableDetail: megabytes => `It is about ${megabytes} MB. You can keep working while it downloads. Your accounts, patients and files stay on this PC.`,
      later: 'Later', download: 'Download', ready: version => `Version ${version} is ready to install`,
      readyDetail: 'The program will save what you have typed, make a copy of your practice and close. It reopens by itself when it finishes, in a minute or two.', install: 'Install now',
      failed: 'The update could not be completed', failedDetail: 'Your practice is unchanged. Check your internet connection and try again from Help › Check for updates.',
    },
    about: {
      version: version => `Version ${version}`, close: 'Close',
      lead: 'A free program for running your practice. Everything is stored on this PC and updates do not move it.',
      where: workspace => `Your practice is in ${workspace}`,
      previous: (count, latest) => `\n${count === 1 ? 'One earlier practice is' : `${count} earlier practices are`} kept as well (the latest: ${latest}).`,
    },
    pdf: { title: 'Save PDF', failed: 'The PDF could not be saved. Please try again.', filter: 'PDF document' },
    connect: {
      pickerTitle: 'Create or select EscuchaInterna in My Drive · available offline',
      noSingleDrive: 'A single Google Drive “My Drive” was not found on this PC. Choose the folder by hand.',
    },
    useDrive: {
      noSingle: 'A single My Drive was not found.',
      noSingleDetail: 'Sign in to Drive for desktop. If you use a mirrored folder or several accounts, select it from Backup and sync.',
      reconnect: 'Connect the folder again from Backup and sync.',
      reconnectDetail: 'Windows could not read the saved settings. Your practice is kept.',
      title: 'Use My Drive', message: 'Prepare your sync folder in Google Drive?',
      detail: destination => `Only the encrypted versions will be copied to:\n${destination}\n\nThe original folder is kept and your saved password is reused. Mark the new folder as available offline in Drive. Then publish the saved changes of your practice.`,
      confirm: 'Use My Drive', errorTitle: 'Prepare Drive', failed: 'The folder could not be prepared. Your practice is kept.',
    },
    sync: {
      title: 'Encrypted sync',
      receiveQuestion: 'Use the selected Drive version on this PC?', publishQuestion: 'Publish your whole practice to the Drive folder?',
      localChanges: 'This computer has changes of its own. ',
      receiveDetail: 'The whole workspace will be replaced, including all accounts, records and files. The current practice will be kept intact in an earlier folder. The Drive versions are kept; records are not merged automatically. Save any open form before continuing.',
      publishDetail: 'All accounts, records, files and keys will be copied into one encrypted file. Save your forms first. Wait for Google Drive to finish uploading it before continuing on another PC.',
      receiveConfirm: 'Keep a copy and receive', publishConfirm: 'Publish encrypted version',
      received: 'The received practice is ready.', unchanged: 'There are no new changes to publish.', published: 'Encrypted version saved in the folder.',
      receivedDetail: previous => `The earlier practice is kept in:\n${previous}\n\nSign in with the account of the received practice.`,
      publishedDetail: 'Google Drive does the upload. Check its status and wait until it finishes; EscuchaInterna does not confirm delivery to the cloud.',
      errorTitle: 'Sync failed', failed: 'Your practice data is kept.',
      onlySyncScreen: 'This operation is only available on the sync screen of the program.',
      disconnectTitle: 'Disconnect sync', disconnectQuestion: 'Disconnect this PC from the folder?',
      disconnectDetail: 'The local practice and the encrypted versions in Drive are kept.', disconnectConfirm: 'Disconnect',
      noFolder: 'Connect a sync folder first.',
    },
    cloud: {
      later: 'Not now', packFailed: 'The copy could not be prepared. Your practice is kept and it will be tried again.',
      savePdf: 'Save recovery sheet', pdfName: 'EscuchaInterna - recovery sheet.pdf', pdfFilter: 'PDF document',
      opening: {
        bringing: 'Bringing your practice from the cloud…', failed: 'Your practice could not be opened',
        detail: 'In “Cloud only” mode the program needs internet to open. Your copy is still in your account.',
        again: 'You can start again and connect your account with your recovery code. The copies in the cloud do not change.',
        quit: 'Close', retry: 'Try again', reconnect: 'Connect my account', restart: 'Start again',
      },
      closing: {
        saving: 'Saving your copy to the cloud…', skip: 'Close without waiting', title: 'Your practice is still on this PC', message: 'Your practice could not be left in the cloud.',
        detail: 'If you close now, your practice stays saved on this PC so nothing is lost. It will be uploaded the next time you open the program with internet.', leave: 'Close and leave it on this PC', retry: 'Try again',
      },
      onlyCloud: {
        title: 'Cloud only', message: 'Keep your practice only in the cloud?',
        detail: 'When you close, the program uploads your practice, checks the copy and removes it from this PC. You will need internet and your account to open it: if you lose access to that account or your recovery code, you lose the records. While you work there is a copy on this PC.',
        previous: count => `\n\nEarlier practices remain on this PC (${count}). You can remove them from File › Earlier practices.`, confirm: 'Use the cloud only',
      },
      disconnect: {
        title: 'Work on this PC only', message: 'Disconnect this PC from the cloud?',
        detail: 'Your practice stays on this PC and is no longer copied. The copies already in your account are not deleted: you can remove them yourself from your cloud account.', confirm: 'Disconnect',
      },
      chooseLocal: {
        title: 'Choose a version', message: 'Continue with the practice open on this PC?',
        detail: 'It will replace the other version on all your PCs. What was written only in the other version is not merged; that copy is kept for a while in your cloud.', confirm: 'Continue with this PC',
      },
      chooseCloud: {
        title: 'Choose a version', message: 'Bring the cloud version to this PC?',
        detail: 'What was written only on this PC is not merged. Your current practice is kept in full as an earlier practice, in case you need to check something.',
        simple: 'The program closes for a few seconds and opens again with your practice up to date.', confirm: 'Bring the cloud version',
      },
      lostCode: {
        title: 'Without the code', message: 'Start a new copy in this account?',
        detail: 'Without its code, the copy already in the account cannot be opened, and nobody can recover it. The new copy will be made from the practice on this PC and will have a different code.', confirm: 'Start a new copy',
      },
      arrived: { title: 'There are changes from another PC', message: 'Your practice has a newer version in the cloud.', detail: 'Open it in Backup and sync before you keep writing here.', open: 'See it now' },
    },
    consent: { onlyConsentScreen: 'Select the folder from the Consent screen.', pickerTitle: 'Private folder for receiving consent forms · separate from backups' },
    backup: {
      restorePicker: 'Restore practice', savePicker: 'Save encrypted backup', filter: 'EscuchaInterna encrypted backup',
      outsideData: 'Save and open backups outside the application data folder.', tooLarge: 'The file exceeds the maximum backup size.',
      restoreTitle: 'Restore practice', restoreMessage: 'Your practice will be replaced by the selected backup.',
      restoreDetail: 'The current practice will be kept in full in an earlier folder. Close any unsaved form before continuing.', restoreConfirm: 'Restore practice',
      createTitle: 'Create full backup', createMessage: 'The practice will close briefly to copy it in full.',
      createDetail: 'Save any open form first.', createConfirm: 'Create backup',
      restoredTitle: 'Practice restored', savedTitle: 'Backup saved', restored: 'The backup was restored in full.', saved: 'The encrypted backup is ready.',
      restoredDetail: previous => `The earlier practice is kept in: ${previous}`,
      savedDetail: 'Keep this file and its password in separate places. It includes your files and keys so it can be restored on another PC.',
      errorTitle: 'Practice backup', failed: 'The operation could not be completed. Your data is kept.',
    },
    recovery: { onlyLogin: 'Recovery is only available from the sign-in screen of the program.' },
    google: { onlyAccount: 'Continue with Google is only available when signing in, creating your account or in Security.' },
    invalidPdfName: 'Invalid document name.',
    pdfOnlyMain: 'Save the PDF from the main EscuchaInterna window.',
  },
};

// Avisos de error que lanzan los módulos nativos (en español en el código) y su versión en
// inglés. La clave es el texto exacto del `new Error('…')` de origen.
const ERRORS_EN = {
  // storage.cjs
  'Las claves de esta instalación no son válidas. Restaura un respaldo completo.': 'The keys of this installation are not valid. Restore a full backup.',
  'Windows no pudo proteger las claves de la consulta.': 'Windows could not protect the keys of your practice.',
  'No se pueden abrir las claves de esta instalación. Usa el mismo usuario de Windows o restaura un respaldo completo.': 'The keys of this installation cannot be opened. Use the same Windows user or restore a full backup.',
  'La base de datos existe sin sus claves. Restaura un respaldo completo.': 'The database exists without its keys. Restore a full backup.',
  'Ruta inválida en el respaldo.': 'Invalid path in the backup.',
  'Archivo no permitido en el respaldo.': 'File not allowed in the backup.',
  'Usa una contraseña de al menos 12 caracteres.': 'Use a password of at least 12 characters.',
  'El respaldo no admite enlaces simbólicos.': 'The backup does not accept symbolic links.',
  'La consulta supera el límite de respaldo portátil de 256 MB. Una copia manual de la carpeta completa, con la aplicación cerrada, solo funciona bajo el mismo usuario de Windows.': 'The practice exceeds the 256 MB limit for a portable backup. A manual copy of the whole folder, with the application closed, only works under the same Windows user.',
  'Tipo de archivo no permitido en el respaldo.': 'File type not allowed in the backup.',
  'Este archivo no es un respaldo válido de EscuchaInterna.': 'This file is not a valid EscuchaInterna backup.',
  'Usa la contraseña completa del respaldo.': 'Use the full password of the backup.',
  'Formato inválido.': 'Invalid format.',
  'Archivo inválido.': 'Invalid file.',
  'Falta la base de datos.': 'The database is missing.',
  'Contraseña incorrecta o respaldo dañado. La consulta actual se conserva.': 'Wrong password or damaged backup. The current practice is kept.',
  'La restauración necesita verificar la integridad de SQLite.': 'Restoring needs to verify the integrity of SQLite.',
  'El respaldo no contiene una base de datos.': 'The backup does not contain a database.',
  'No se pudo recuperar la consulta anterior.': 'The earlier practice could not be recovered.',
  // synchronization.cjs
  'La carpeta contiene una versión incompleta, dañada o incompatible. Espera a que Drive termine de sincronizar. No se han reemplazado tus datos.': 'The folder contains an incomplete, damaged or incompatible version. Wait for Drive to finish syncing. Your data has not been replaced.',
  'La consulta no admite enlaces simbólicos al sincronizar.': 'The practice does not accept symbolic links when syncing.',
  'Archivo no admitido en la consulta.': 'File not accepted in the practice.',
  'Windows no pudo abrir la configuración de sincronización. Vuelve a conectar la carpeta; tu consulta se conserva.': 'Windows could not open the sync settings. Connect the folder again; your practice is kept.',
  'Windows no pudo proteger la contraseña de sincronización.': 'Windows could not protect the sync password.',
  'Selecciona una carpeta disponible en este equipo.': 'Select a folder that is available on this computer.',
  'Selecciona una carpeta de Drive separada de los datos y la configuración del programa.': 'Select a Drive folder that is separate from the data and settings of the program.',
  'Conecta primero una carpeta de sincronización.': 'Connect a sync folder first.',
  'Usa una carpeta independiente de la original.': 'Use a folder that is independent of the original one.',
  'La carpeta destino contiene otros archivos. Usa una carpeta vacía para esta consulta.': 'The destination folder contains other files. Use an empty folder for this practice.',
  'Hay más de una consulta en esta carpeta. Usa una carpeta independiente para cada consulta.': 'There is more than one practice in this folder. Use a separate folder for each practice.',
  'La contraseña de esta carpeta no coincide. La consulta actual se conserva.': 'The password of this folder does not match. The current practice is kept.',
  'Esta carpeta supera las 1.000 versiones. Conserva una copia completa y configura una carpeta nueva.': 'This folder exceeds 1,000 versions. Keep a full copy and set up a new folder.',
  'Hay versiones divergentes. Recibe y elige la versión que quieres continuar; todas las versiones se conservarán.': 'There are diverging versions. Receive and choose the version you want to continue with; all versions will be kept.',
  'Hay cambios de otra PC pendientes. Recíbelos antes de publicar para conservar ambas consultas.': 'There are pending changes from another PC. Receive them before publishing to keep both practices.',
  'Selecciona una versión válida.': 'Select a valid version.',
  'La versión ha cambiado. Actualiza el estado antes de recibir.': 'The version has changed. Refresh the status before receiving.',
  // cloud-oauth.cjs, cloud-providers.cjs, cloud.cjs, cloud-desk.cjs
  'No se dio el permiso. Tu consulta no cambió.': 'Permission was not given. Your practice did not change.',
  'La cuenta ya no autoriza a EscuchaInterna. Vuelve a conectarla.': 'The account no longer authorizes EscuchaInterna. Connect it again.',
  'No hay conexión con la nube. Tu consulta se conserva y se volverá a intentar.': 'The cloud cannot be reached. Your practice is kept and it will be tried again.',
  'La nube respondió algo inesperado. Tu consulta se conserva.': 'The cloud gave an unexpected answer. Your practice is kept.',
  'Falta marcar el permiso para guardar archivos. Vuelve a conectar y acéptalo.': 'The permission to save files was not ticked. Connect again and accept it.',
  'No queda espacio en tu nube. Libera espacio y la copia se subirá sola.': 'Your cloud is out of space. Free some space and the copy will upload by itself.',
  'La copia de la nube está incompleta o dañada. No se han reemplazado tus datos.': 'The cloud copy is incomplete or damaged. Your data has not been replaced.',
  'La copia de la nube es de una versión más nueva de EscuchaInterna. Actualiza el programa en esta PC para traerla.': 'The cloud copy is from a newer version of EscuchaInterna. Update the program on this PC to bring it.',
  'Hay cambios de otra PC. Elige con cuál versión quieres seguir.': 'There are changes from another PC. Choose which version you want to continue with.',
  'Windows no pudo abrir la conexión con la nube. Vuelve a conectar tu cuenta; las copias se conservan.': 'Windows could not open the cloud connection. Connect your account again; the copies are kept.',
  'Windows no pudo proteger la conexión con la nube.': 'Windows could not protect the cloud connection.',
  'Esta versión del programa no puede conectarse a esa nube.': 'This version of the program cannot connect to that cloud.',
  'En esa cuenta no está tu consulta. Entra con la misma cuenta que usaste al conectar.': 'Your practice is not in that account. Sign in with the same account you used when connecting.',
  'Ese código no abre la copia de esta cuenta. Revísalo en tu hoja de recuperación.': 'That code does not open the copy in this account. Check it on your recovery sheet.',
  'Ya hay una conexión abierta en tu navegador.': 'A connection is already open in your browser.',
  'Elige Google Drive u OneDrive.': 'Choose Google Drive or OneDrive.',
  'Esta PC ya está conectada a una nube. Desconéctala antes de usar otra.': 'This PC is already connected to a cloud. Disconnect it before using another.',
  'En esa cuenta no hay una consulta guardada. Crea primero tu cuenta de EscuchaInterna y conecta la nube después.': 'There is no saved practice in that account. Create your EscuchaInterna account first and connect the cloud afterwards.',
  'Elige cómo quieres trabajar.': 'Choose how you want to work.',
  'No encontramos tu consulta en la nube. Revisa si sus archivos están en la papelera de tu cuenta.': 'We did not find your practice in the cloud. Check whether its files are in the trash of your account.',
  'La copia de la nube todavía no se pudo comprobar.': 'The cloud copy could not be checked yet.',
  // runtime.cjs
  'La base de datos del respaldo está dañada o no pertenece a EscuchaInterna. La consulta actual se conserva.': 'The database of the backup is damaged or does not belong to EscuchaInterna. The current practice is kept.',
  'No se pudo comprobar el estado local de la consulta.': 'The local state of the practice could not be checked.',
  'Faltan recursos del servidor. Ejecuta npm run desktop:build antes de iniciar.': 'Server resources are missing. Run npm run desktop:build before starting.',
  'El servidor local no pudo iniciarse. Los datos de la consulta se conservan.': 'The local server could not start. Your practice data is kept.',
  'El servidor local tardó demasiado en iniciar. Los datos de la consulta se conservan.': 'The local server took too long to start. Your practice data is kept.',
  // updates.cjs
  'Versión inválida.': 'Invalid version.',
  'El aviso de versión no es válido.': 'The version notice is not valid.',
  'La firma de la actualización no es válida.': 'The update signature is not valid.',
  'No se pudo consultar si hay una versión nueva.': 'Could not check whether there is a new version.',
  'No se pudo descargar la actualización.': 'The update could not be downloaded.',
  'La descarga no coincide con la versión firmada.': 'The download does not match the signed version.',
  // data-location.cjs, consent-folder.cjs
  'No se pudo ubicar la carpeta de datos de Windows.': 'The Windows data folder could not be located.',
  'Cuenta inválida.': 'Invalid account.',
  // pdf-export.cjs
  'Abre el documento en EscuchaInterna antes de guardarlo.': 'Open the document in EscuchaInterna before saving it.',
  'La página cambió. Vuelve al documento y pulsa Guardar PDF.': 'The page changed. Go back to the document and press Save PDF.',
  'Guarda el documento con la extensión .pdf.': 'Save the document with the .pdf extension.',
  // account-recovery.cjs
  'Escribe el correo de tu cuenta local.': 'Type the email of your local account.',
  'No hay una cuenta local con ese correo en esta PC.': 'There is no local account with that email on this PC.',
  'No se pudo preparar la recuperación local. Inténtalo de nuevo.': 'Local recovery could not be prepared. Please try again.',
  'Enlace de recuperación inválido.': 'Invalid recovery link.',
};

function nativeTexts(language) {
  return TEXTS[parseLanguage(language) ?? 'es'];
}

/** El aviso de error en el idioma del programa; si no hay traducción, queda el original. */
function translateError(message, language) {
  return language === 'en' && typeof message === 'string' ? ERRORS_EN[message] ?? message : message;
}

module.exports = { LANGUAGES, LANGUAGE_COOKIE, TEXTS, ERRORS_EN, parseLanguage, systemLanguage, nativeTexts, translateError };
