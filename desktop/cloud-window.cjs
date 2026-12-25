// Ventanas pequeñas del programa: la hoja con el código de recuperación, el aviso de espera y «Acerca de».
const { BrowserWindow, ipcMain, nativeTheme } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { SMALL_WINDOW_BACKGROUND } = require('./window-appearance.cjs');

const smallWindowBackground = () => nativeTheme.shouldUseDarkColors ? SMALL_WINDOW_BACKGROUND.dark : SMALL_WINDOW_BACKGROUND.light;

function smallWindow(file, { parent, width, height, title, query, closable = true }) {
  const view = new BrowserWindow({ ...(parent ? { parent, modal: true } : {}), show: false, width, height, useContentSize: true, resizable: false, minimizable: false, maximizable: false, closable, title, autoHideMenuBar: true, backgroundColor: smallWindowBackground(),
    webPreferences: { preload: path.join(__dirname, 'cloud-preload.cjs'), sandbox: true, nodeIntegration: false, contextIsolation: true, partition: 'nube-ventanas', webviewTag: false } });
  view.setMenu(null);
  view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  view.webContents.on('will-navigate', event => event.preventDefault());
  view.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  view.once('ready-to-show', () => { if (!view.isDestroyed()) view.show(); });
  view.loadFile(path.join(__dirname, file), { query }).catch(() => {});
  return view;
}

/** Mensajes de una ventana concreta; los de cualquier otra se ignoran. */
function listen(view, file, receive) {
  const expected = pathToFileURL(path.join(__dirname, file)).href;
  const listener = (event, message) => {
    if (view.isDestroyed() || event.sender !== view.webContents || event.senderFrame !== view.webContents.mainFrame || event.senderFrame.url.split('?')[0] !== expected) return;
    receive(message);
  };
  ipcMain.on('desktop:cloud-window', listener);
  view.once('closed', () => ipcMain.removeListener('desktop:cloud-window', listener));
}

/**
 * `new`: enseña el código por primera vez → 'done' o null. `view`: lo vuelve a enseñar.
 * `enter`: la persona escribe el suyo → el texto, 'lost' o null.
 */
function codeWindow({ purpose, code, account = '', canRestart = false, error = '', parent, language, dialog, labels }) {
  return new Promise(resolve => {
    const view = smallWindow('cloud-code.html', { parent, width: 600, height: purpose === 'enter' ? 430 : 640, title: 'EscuchaInterna', query: { purpose, lang: language, account, restart: canRestart ? '1' : '0', error } });
    listen(view, 'cloud-code.html', async message => {
      if (message?.type === 'ready' && code) view.webContents.send('desktop:cloud-code-value', code);
      else if (message?.type === 'done') { resolve('done'); view.close(); }
      else if (message?.type === 'lost' && canRestart) { resolve('lost'); view.close(); }
      else if (message?.type === 'code' && typeof message.value === 'string' && message.value.length <= 100) { resolve(message.value); view.close(); }
      else if (message?.type === 'print') view.webContents.print({ silent: false, printBackground: true });
      else if (message?.type === 'pdf') {
        const selected = await dialog.showSaveDialog(view, { title: labels.savePdf, defaultPath: labels.pdfName, filters: [{ name: labels.pdfFilter, extensions: ['pdf'] }] });
        if (selected.canceled || !selected.filePath) return;
        try { fs.writeFileSync(selected.filePath, await view.webContents.printToPDF({ printBackground: true, pageSize: 'A4' })); if (!view.isDestroyed()) view.webContents.send('desktop:cloud-code-saved', true); }
        catch { if (!view.isDestroyed()) view.webContents.send('desktop:cloud-code-saved', false); }
      } else if (message?.type === 'cancel') view.close();
    });
    view.once('closed', () => resolve(null));
  });
}

/** Aviso de espera. Solo aparece si la operación tarda; `pressed` se cumple al pulsar su botón. */
function waitWindow({ message, button = '', language, delay = 700 }) {
  let view, press;
  const pressed = new Promise(resolve => { press = resolve; });
  const timer = setTimeout(() => {
    view = smallWindow('cloud-wait.html', { width: 440, height: button ? 190 : 140, title: 'EscuchaInterna', query: { message, button, lang: language }, closable: false });
    listen(view, 'cloud-wait.html', value => { if (value?.type === 'skip' && button) press(); });
  }, delay);
  return { pressed, close: () => { clearTimeout(timer); if (view && !view.isDestroyed()) view.destroy(); } };
}

/** «Acerca de»: versión y carpeta de datos. `texts` son las frases ya en el idioma del programa. */
function aboutWindow({ parent, language, texts, openFolder }) {
  const view = smallWindow('acerca.html', { parent, width: 520, height: 470, title: texts.title, query: { lang: language, ...texts } });
  listen(view, 'acerca.html', message => {
    if (message?.type === 'folder') openFolder();
    else if (message?.type === 'cancel') view.close();
  });
}

const RETURN_TEXTS = {
  es: { ok: ['Listo', 'Tu cuenta ya dio permiso. Cierra esta pestaña y vuelve a EscuchaInterna.'], no: ['No se dio el permiso', 'Tu consulta no cambió. Vuelve a EscuchaInterna si quieres intentarlo otra vez.'] },
  en: { ok: ['Done', 'Your account gave permission. Close this tab and go back to EscuchaInterna.'], no: ['Permission was not given', 'Your practice did not change. Go back to EscuchaInterna if you want to try again.'] },
};
/** Lo que ve la persona en su navegador al terminar. */
function returnPage(ok, language) {
  const [title, text] = RETURN_TEXTS[language === 'en' ? 'en' : 'es'][ok ? 'ok' : 'no'];
  return `<!doctype html><html lang="${language === 'en' ? 'en' : 'es'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title} · EscuchaInterna</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f8f3;color:#1b2a3d;font-family:'Segoe UI',system-ui,sans-serif;color-scheme:light dark}main{max-width:440px;margin:24px;padding:36px;border:1px solid #d3dad2;border-radius:8px;background:#fff}h1{font:400 32px/1.2 Rosarivo,Georgia,serif;margin:0 0 12px}p{font-size:18px;line-height:1.5;margin:0;color:#4c5a6b}@media(prefers-color-scheme:dark){body{background:#141a1e;color:#eceff1}main{background:#1d252b;border-color:#36424a}p{color:#b1bcc4}}</style></head><body><main><h1>${title}</h1><p>${text}</p></main></body></html>`;
}

module.exports = { smallWindowBackground, codeWindow, waitWindow, aboutWindow, returnPage };
