// La página trae el español; aquí se aplican el propósito (respaldo o sincronización) y el idioma del programa.
const query = new URLSearchParams(location.search);
const confirming = query.get('confirm') === '1';
const language = query.get('lang') === 'en' ? 'en' : 'es';
const TEXTS = {
  es: {
    cancel: 'Cancelar', submit: 'Continuar', tooShort: 'Usa al menos 12 caracteres.', repeat: 'Escríbela otra vez', different: 'Las dos contraseñas no coinciden.',
    backup: { title: 'Contraseña del respaldo', heading: 'Protege tu respaldo', label: 'Contraseña del respaldo',
      lead: 'Incluye expedientes, archivos y claves de cifrado. Usa una contraseña de al menos 12 caracteres. Necesitarás esta misma contraseña para restaurarlo.' },
    restore: { title: 'Contraseña del respaldo', heading: 'Abre tu respaldo', label: 'Contraseña del respaldo',
      lead: 'Escribe la contraseña con la que creaste este respaldo.' },
    sync: { title: 'Contraseña de sincronización', heading: 'Conecta tus equipos', label: 'Contraseña de sincronización',
      lead: 'Usa la misma contraseña en todas tus PCs. Los archivos de Drive se cifran antes de salir de la consulta. Elige al menos 12 caracteres y consérvala: no se puede recuperar.' },
  },
  en: {
    cancel: 'Cancel', submit: 'Continue', tooShort: 'Use at least 12 characters.', repeat: 'Type it again', different: 'The two passwords do not match.',
    backup: { title: 'Backup password', heading: 'Protect your backup', label: 'Backup password',
      lead: 'It includes records, files and encryption keys. Use a password of at least 12 characters. You will need this same password to restore it.' },
    restore: { title: 'Backup password', heading: 'Open your backup', label: 'Backup password',
      lead: 'Type the password you created this backup with.' },
    sync: { title: 'Sync password', heading: 'Connect your computers', label: 'Sync password',
      lead: 'Use the same password on all your PCs. The files in Drive are encrypted before they leave your practice. Choose at least 12 characters and keep it safe: it cannot be recovered.' },
  },
};
const texts = TEXTS[language];
const purpose = { sync: texts.sync, restore: texts.restore }[query.get('purpose')] ?? texts.backup;
document.documentElement.lang = language;
document.title = purpose.title;
document.querySelector('h1').textContent = purpose.heading;
document.querySelector('main > p').textContent = purpose.lead;
document.querySelector('label').textContent = purpose.label;
document.querySelector('label[for=confirmation]').textContent = texts.repeat;
document.getElementById('repeat').hidden = !confirming;
document.getElementById('confirmation').required = confirming;
document.getElementById('cancel').textContent = texts.cancel;
document.querySelector('button[type=submit]').textContent = texts.submit;
document.getElementById('password-form').addEventListener('submit', event => {
  event.preventDefault();
  const password = document.getElementById('password').value;
  if (password.length < 12) { document.getElementById('error').textContent = texts.tooShort; return; }
  if (confirming && document.getElementById('confirmation').value !== password) { document.getElementById('error').textContent = texts.different; return; }
  window.backupPassword.submit(password);
});
document.getElementById('cancel').addEventListener('click', () => window.backupPassword.cancel());
