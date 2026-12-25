const { contextBridge, ipcRenderer } = require('electron');
// Avisos de este puente en el idioma de la consulta (`<html lang>`).
const invalid = (es, en) => Promise.reject(new Error(document.documentElement.lang === 'en' ? en : es));
contextBridge.exposeInMainWorld('escuchaDesktop', Object.freeze({
  savePdf: name => name === undefined || (typeof name === 'string' && name.length <= 240) ? ipcRenderer.invoke('desktop:save-pdf', name) : invalid('Nombre de documento inválido.', 'Invalid document name.'),
  recoverLocalAccount: email => typeof email === 'string' && email.length <= 254 ? ipcRenderer.invoke('desktop:recover-account', email) : invalid('Correo inválido.', 'Invalid email.'),
  // «Continuar con Google» para entrar, crear la cuenta o vincularla.
  googleAvailable: () => ipcRenderer.invoke('desktop:google-available'),
  identifyWithGoogle: files => ipcRenderer.invoke('desktop:google-identify', files === true),
  cancelGoogle: () => ipcRenderer.invoke('desktop:google-cancel'),
  saveInGoogleDrive: () => ipcRenderer.invoke('desktop:google-save'),
  driveStatus: () => ipcRenderer.invoke('desktop:drive-status'),
  chooseConsentFolder: owner => typeof owner === 'string' && owner.length === 36 ? ipcRenderer.invoke('desktop:consent-folder', owner) : invalid('Cuenta inválida.', 'Invalid account.'),
  synchronizationStatus: () => ipcRenderer.invoke('desktop:sync-status'),
  connectSynchronization: () => ipcRenderer.invoke('desktop:sync-connect'),
  // Recorrido de bienvenida: crea «EscuchaInterna» dentro de la única Mi unidad y la conecta.
  connectDriveSynchronization: () => ipcRenderer.invoke('desktop:sync-connect-drive'),
  openSynchronizationFolder: () => ipcRenderer.invoke('desktop:sync-open-folder'),
  publishSynchronization: () => ipcRenderer.invoke('desktop:sync-publish'),
  receiveSynchronization: id => typeof id === 'string' && id.length === 36 ? ipcRenderer.invoke('desktop:sync-receive', id) : invalid('Versión inválida.', 'Invalid version.'),
  disconnectSynchronization: () => ipcRenderer.invoke('desktop:sync-disconnect'),
  // Google Drive y OneDrive conectados desde el navegador.
  cloudSummary: () => ipcRenderer.invoke('desktop:cloud-summary'),
  cloudStatus: () => ipcRenderer.invoke('desktop:cloud-status'),
  connectCloud: (provider, mode) => ipcRenderer.invoke('desktop:cloud-connect', { provider: String(provider), mode: String(mode) }),
  cancelCloud: () => ipcRenderer.invoke('desktop:cloud-cancel'),
  reconnectCloud: () => ipcRenderer.invoke('desktop:cloud-reconnect'),
  setCloudMode: mode => ipcRenderer.invoke('desktop:cloud-mode', String(mode)),
  syncCloud: () => ipcRenderer.invoke('desktop:cloud-sync'),
  chooseCloudCopy: id => ipcRenderer.invoke('desktop:cloud-choose', String(id)),
  disconnectCloud: () => ipcRenderer.invoke('desktop:cloud-disconnect'),
  showCloudCode: () => ipcRenderer.invoke('desktop:cloud-code'),
}));

// La barra de la ventana sigue el tema de la consulta: modo (Día/Noche/automático) y colores de la paleta.
function reportAppearance() {
  try {
    const root = document.documentElement;
    const style = getComputedStyle(root);
    const color = name => style.getPropertyValue(name).trim();
    const mode = /(?:^|;\s*)ei-theme=(light|dark)(?:;|$)/.exec(document.cookie)?.[1] ?? 'system';
    ipcRenderer.send('desktop:appearance', { mode, dark: root.classList.contains('dark'), bar: color('--ei-sidebar'), surface: color('--color-surface'),
      bg: color('--color-bg'), ink: color('--color-ink'), inkSoft: color('--color-ink-soft'), line: color('--color-line'), accent: color('--color-accent') });
  } catch { /* La barra conserva los últimos colores válidos. */ }
}
// Los menús y diálogos de Windows siguen el idioma de la consulta.
function reportLanguage() {
  const language = document.documentElement.lang;
  if (language === 'es' || language === 'en') ipcRenderer.send('desktop:language', language);
}
window.addEventListener('DOMContentLoaded', () => {
  reportAppearance();
  reportLanguage();
  new MutationObserver(reportAppearance).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-palette', 'style'] });
  new MutationObserver(reportLanguage).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
});
window.addEventListener('load', reportAppearance);
