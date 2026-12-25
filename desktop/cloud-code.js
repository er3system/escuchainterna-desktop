const query = new URLSearchParams(location.search);
const language = query.get('lang') === 'en' ? 'en' : 'es';
const purpose = ['new', 'view', 'enter'].includes(query.get('purpose')) ? query.get('purpose') : 'enter';
const TEXTS = {
  es: {
    showTitle: 'Tu hoja de recuperación', enterTitle: 'Escribe tu código de recuperación',
    showLead: 'Este código es la llave de tu copia en la nube. Lo necesitarás para abrir tu consulta en otra PC.',
    enterLead: 'Esta cuenta ya tiene una consulta guardada. El código está en la hoja que guardaste al conectar la nube por primera vez.',
    points: ['Guárdalo fuera de esta PC: impreso, o donde guardas tus contraseñas.', 'Si pierdes esta PC y también el código, nadie podrá abrir la copia. Tampoco Google, Microsoft o EscuchaInterna.', 'No lo compartas: quien lo tenga junto con tu cuenta puede leer tus expedientes.'],
    pdf: 'Guardar en PDF', print: 'Imprimir', savedOk: 'Hoja guardada', savedNo: 'No se pudo guardar. Prueba otra carpeta.', kept: 'Ya guardé el código en un lugar seguro',
    label: 'Código de recuperación', account: 'Cuenta: ', cancel: 'Cancelar', next: 'Continuar', close: 'Cerrar', lost: 'No tengo el código', short: 'El código tiene 30 letras y números, en 6 grupos.',
  },
  en: {
    showTitle: 'Your recovery sheet', enterTitle: 'Type your recovery code',
    showLead: 'This code is the key to your cloud copy. You will need it to open your practice on another PC.',
    enterLead: 'This account already has a saved practice. The code is on the sheet you kept when you first connected the cloud.',
    points: ['Keep it away from this PC: printed, or wherever you keep your passwords.', 'If you lose this PC and the code as well, nobody will be able to open the copy. Neither will Google, Microsoft or EscuchaInterna.', 'Do not share it: anyone who has it together with your account can read your records.'],
    pdf: 'Save as PDF', print: 'Print', savedOk: 'Sheet saved', savedNo: 'It could not be saved. Try another folder.', kept: 'I have kept the code somewhere safe',
    label: 'Recovery code', account: 'Account: ', cancel: 'Cancel', next: 'Continue', close: 'Close', lost: 'I do not have the code', short: 'The code has 30 letters and numbers, in 6 groups.',
  },
};
const texts = TEXTS[language];
const get = id => document.getElementById(id);
const showing = purpose !== 'enter';
document.documentElement.lang = language;
document.querySelector('h1').textContent = showing ? texts.showTitle : texts.enterTitle;
get('lead').textContent = showing ? texts.showLead : texts.enterLead;
get('account').textContent = query.get('account') ? texts.account + query.get('account') : '';
get('cancel').textContent = texts.cancel;
get('submit').textContent = purpose === 'view' ? texts.close : texts.next;
get('cancel').hidden = purpose === 'view';
get('error').textContent = (query.get('error') ?? '').slice(0, 300);
for (const id of ['sheet', 'points', 'keep']) get(id).hidden = !showing;
for (const point of texts.points) { const item = document.createElement('li'); item.textContent = point; get('points').append(item); }
get('pdf').textContent = texts.pdf;
get('print').textContent = texts.print;
get('sure').hidden = purpose !== 'new';
get('sure').querySelector('span').textContent = texts.kept;
get('submit').disabled = purpose === 'new';
get('kept').addEventListener('change', () => { get('submit').disabled = !get('kept').checked; });
get('entry').hidden = showing;
get('entry').querySelector('label').textContent = texts.label;
get('lost').hidden = query.get('restart') !== '1' || showing;
get('lost').textContent = texts.lost;
get('lost').addEventListener('click', () => window.cloudWindow.send('lost'));
get('pdf').addEventListener('click', () => window.cloudWindow.send('pdf'));
get('print').addEventListener('click', () => window.cloudWindow.send('print'));
get('cancel').addEventListener('click', () => window.cloudWindow.send('cancel'));
get('form').addEventListener('submit', event => {
  event.preventDefault();
  if (purpose === 'view') { window.cloudWindow.send('cancel'); return; }
  if (purpose === 'new') { if (get('kept').checked) window.cloudWindow.send('done'); return; }
  const value = get('value').value;
  if (value.replace(/[^a-z0-9]/gi, '').length !== 30) { get('error').textContent = texts.short; return; }
  window.cloudWindow.send('code', value);
});
window.cloudWindow.onCode(code => { get('code').textContent = code; });
window.cloudWindow.onSaved(ok => { get('saved').textContent = ok ? texts.savedOk : texts.savedNo; });
window.cloudWindow.send('ready');
if (!showing) get('value').focus();
