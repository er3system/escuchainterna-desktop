import { translations } from '@/shared/domain/language';

interface Guide { title: string; text: string; label?: string }

/** Ayuda del programa de PC: cabecera, guía de uso y apoyo al proyecto. */
export const desktopGuideTexts = translations(
  {
    pageTitle: 'Ayuda · EscuchaInterna',
    title: 'Ayuda',
    subtitle: 'Respaldo, sincronización, lecturas y atajos para tu consulta local.',
    guideTitle: 'Guía de uso en PC',
    // El recorrido de bienvenida remite a esta tarjeta por su nombre: «Recorrido de bienvenida».
    tour: { title: 'Recorrido de bienvenida', text: 'El paso a paso de la primera vez: elegir idioma, preparar Google Drive, crear la carpeta y guardar tu primera copia cifrada. Puedes repetirlo cuando quieras; no cambia nada hasta que tú lo confirmas.', label: 'Abrir el recorrido' } as Guide,
    guides: {
      offline: { title: 'Trabajar sin conexión', text: 'Agenda, pacientes, expedientes, pagos y lecturas instaladas funcionan en esta PC. Puedes seguir trabajando aunque se corte Internet.' },
      backup: { title: 'Crear un respaldo', text: 'En el menú superior, usa Archivo → Crear respaldo cifrado. Guarda el archivo y su contraseña en un lugar seguro. Archivo → Restaurar respaldo permite recuperarlo; revisa la confirmación antes de reemplazar una consulta.' },
      pdf: { title: 'Guardar un documento en PDF', text: 'Abre el consentimiento, expediente, reporte o mapa familiar y pulsa Guardar PDF. Elige dónde guardar el archivo. También está en Archivo → Guardar PDF (Ctrl+Shift+S). Imprimir (Ctrl+P) abre por separado el selector de impresoras. Funciona sin Internet y sin impresora virtual.' },
      otherPc: { title: 'Continuar en otra PC', text: 'En Ajustes › Respaldo y sincronización puedes conectar tu Google Drive o tu OneDrive: la copia se actualiza sola y en la otra PC solo entras con la misma cuenta y tu código de recuperación. Si usas una carpeta: En Ajustes › Respaldo y sincronización, publica una versión cifrada. En la otra PC, conecta la misma carpeta de Drive y contraseña, y recibe esa versión. Espera a que Drive termine de transferirla. Trabaja en una PC a la vez: recibir reemplaza la consulta local; no combina cambios.', label: 'Abrir sincronización' },
      books: { title: 'Instalar tus lecturas', text: 'Archivo → Abrir carpeta de catálogos abre su ubicación. Copia tus libros a biblioteca, reinicia y pulsa Actualizar índice en Libros de esta PC. Los libros se copian aparte en cada equipo; el respaldo de la consulta no los incluye.', label: 'Ver libros de esta PC' },
      connections: { title: 'Activar una conexión', text: 'La IA, el correo y Google Calendar son opcionales: necesitan Internet, tu propia clave o cuenta y tu autorización para enviar los datos indicados. Se activan en Ajustes › Conexiones. Con una clave de IA aparece «Asistente» en el menú. Todo lo demás funciona sin ellas.', label: 'Abrir conexiones' },
      keyboard: { title: 'Moverte más rápido', text: 'Ctrl+K abre un buscador de secciones y acciones, como Nuevo paciente o Conexiones. Tab recorre los controles, Enter abre y Esc cierra. Ctrl+P imprime; Ctrl+Shift+S guarda un PDF. En Vista puedes ajustar el tamaño del texto y activar pantalla completa.', label: 'Ajustar colores y movimiento' },
    } as Record<'offline' | 'backup' | 'pdf' | 'otherPc' | 'books' | 'connections' | 'keyboard', Guide>,
    tutorialsTitle: 'Tutoriales de consulta',
    support: {
      title: 'Ayuda a que EscuchaInterna siga creciendo',
      text: 'El código es abierto y el programa no requiere suscripción. Puedes apoyar a Laroc en Ko-fi o contribuir en GitHub.',
      kofi: 'Apoyar en Ko-fi',
    },
  },
  {
    pageTitle: 'Help · EscuchaInterna',
    title: 'Help',
    subtitle: 'Backup, sync, reading and shortcuts for your local practice.',
    guideTitle: 'Guide to using the PC program',
    tour: { title: 'Welcome tour', text: 'The first-time walkthrough: choose a language, set up Google Drive, create the folder and save your first encrypted copy. You can repeat it whenever you like; nothing changes until you confirm it.', label: 'Open the tour' },
    guides: {
      offline: { title: 'Working offline', text: 'Calendar, patients, records, payments and the reading you have installed work on this PC. You can keep working even if the internet goes down.' },
      backup: { title: 'Creating a backup', text: 'In the top menu, use File → Create encrypted backup. Keep the file and its password in a safe place. File → Restore backup brings it back; read the confirmation before replacing a practice.' },
      pdf: { title: 'Saving a document as PDF', text: 'Open the consent form, record, report or family map and press “Guardar PDF” (Save PDF). Choose where to save the file. It is also in File → Save PDF (Ctrl+Shift+S). Print (Ctrl+P) opens the printer chooser separately. It works without the internet and without a virtual printer.' },
      otherPc: { title: 'Continuing on another PC', text: 'In Settings › Backup and sync you can connect your Google Drive or OneDrive: the copy updates by itself, and on the other PC you just sign in with the same account and your recovery code. If you use a folder: In Settings › Backup and sync, publish an encrypted version. On the other PC, connect the same Drive folder and password, and receive that version. Wait for Drive to finish transferring it. Work on one PC at a time: receiving replaces the local practice; it does not merge changes.', label: 'Open sync' },
      books: { title: 'Installing your reading', text: 'File → Open catalogs folder opens its location. Copy your books into “biblioteca”, restart and press “Actualizar índice” (update index) in the books section of the Library. Books are copied separately on each computer; the practice backup does not include them.', label: 'See the books on this PC' },
      connections: { title: 'Turning on a connection', text: 'AI, email and Google Calendar are optional: they need the internet, your own key or account, and your permission to send the data shown. You turn them on in Settings › Connections. With an AI key, “Assistant” appears in the menu. Everything else works without them.', label: 'Open connections' },
      keyboard: { title: 'Getting around faster', text: 'Ctrl+K opens a search for sections and actions, such as New patient or Connections. Tab moves through the controls, Enter opens and Esc closes. Ctrl+P prints; Ctrl+Shift+S saves a PDF. In View you can change the text size and go full screen.', label: 'Adjust colors and motion' },
    },
    tutorialsTitle: 'Practice tutorials · in Spanish for now',
    support: {
      title: 'Help EscuchaInterna keep growing',
      text: 'The code is open and the program needs no subscription. You can support Laroc on Ko-fi or contribute on GitHub.',
      kofi: 'Support on Ko-fi',
    },
  },
);
