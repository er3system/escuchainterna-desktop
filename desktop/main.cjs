const { app, BrowserWindow, Menu, dialog, shell, safeStorage, ipcMain, utilityProcess, session: electronSession } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawn, spawnSync } = require('node:child_process');
const { startServer, stopServer, onUnexpectedExit, validateDatabase, databaseFingerprint, snapshotDatabase, countAccounts } = require('./runtime.cjs');
const { isConsultationSender, isLocalUrl, isAllowedRendererRequest, externalWebsite, isSynchronizationSender } = require('./security.cjs');
const { loadSecrets, encodeBackup, decodeBackup, restoreBackup, rollbackRestoration, writeAtomicFile } = require('./storage.cjs');
const { FolderSynchronization, workspaceFingerprint, hasChannel } = require('./synchronization.cjs');
const { driveFolders } = require('./drive.cjs');
const { CloudConsultation } = require('./cloud.cjs');
const { CloudDesk } = require('./cloud-desk.cjs');
const { cloudClients } = require('./cloud-clients.cjs');
const { smallWindowBackground, codeWindow, waitWindow, aboutWindow, returnPage } = require('./cloud-window.cjs');
const { randomUUID } = require('node:crypto');
const { isConsentFolderSender, signConsentFolderSelection } = require('./consent-folder.cjs');
const { isAccountRecoverySender, requestAccountRecovery } = require('./account-recovery.cjs');
const { isGoogleIdentitySender, signGoogleIdentity } = require('./google-identity.cjs');
const { isPdfExportSender, savePagePdf } = require('./pdf-export.cjs');
const { dataDirectory, workspaceDirectory, previousWorkspaces, removableWorkspaces } = require('./data-location.cjs');
const { flushPendingWork } = require('./pending-work.cjs');
const { createRestartBudget } = require('./server-recovery.cjs');
const { createConsultationWindow } = require('./window-chrome.cjs');
const { TITLE_BAR_HEIGHT } = require('./window-appearance.cjs');
const { INSTALLER_ARGUMENTS, UpdatePreferences, findUpdate, requireSignedFile, downloadUpdate, cleanDownloads, copyBeforeUpdate } = require('./updates.cjs');
const updateChannel = require('./update-channel.json');
const { LANGUAGE_COOKIE, parseLanguage, systemLanguage, nativeTexts, translateError, ERRORS_EN } = require('./texts.cjs');

const exportSmoke = process.argv.includes('--desktop-export-smoke');
const smoke = process.argv.includes('--desktop-smoke') || exportSmoke;
const smokeArgument = process.argv.find(value => value.startsWith('--desktop-smoke-dir='));
if (smoke) {
  if (!smokeArgument) throw new Error('La verificación necesita una carpeta temporal vacía.');
  const directory = smokeArgument.slice('--desktop-smoke-dir='.length);
  if (!path.isAbsolute(directory) || !fs.existsSync(directory) || fs.readdirSync(directory).length) throw new Error('La carpeta de verificación debe estar vacía.');
  app.setPath('userData', directory);
  // La verificación dibuja la ventana fuera de la pantalla; sin esto Windows la da por tapada y no hay capturas.
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
}
// La consulta se busca siempre en la misma carpeta, aunque cambie el nombre del paquete o del producto.
else app.setPath('userData', dataDirectory(app.getPath('appData')));
app.enableSandbox();
// `window` es la ventana; `contents`, la página de la consulta; `chrome`, la barra que las acompaña.
let window, contents, chrome, server, workspace, resources, secrets, synchronization, receptionDeviceId;
let quitting = false, busy = false;
// Cierre ya confirmado (todo guardado o la persona aceptó perderlo) y salida de página sin guardar aceptada.
let closing = null, closeConfirmed = false, discardAccepted = false;
let recovering = null;
let updatePreferences, updating = false;
let desk, leaving = false, installing = false;
const restartBudget = createRestartBudget();
// Idioma de menús y diálogos: lo informa la consulta (`<html lang>`); hasta entonces, el recordado o el de Windows.
let language = 'es';
const t = () => nativeTexts(language);
const said = (error, fallback) => translateError(error?.message, language) || fallback;
const lock = app.requestSingleInstanceLock();
if (!lock) app.quit();
app.on('second-instance', () => { if (window) { if (window.isMinimized()) window.restore(); window.show(); window.focus(); } });
// Al abrir y al cerrar hay avisos de espera sin ventana principal: su cierre no termina el programa.
app.on('window-all-closed', () => { if (window) app.quit(); });
app.on('before-quit', event => {
  if (quitting) return;
  event.preventDefault();
  if (busy || leaving) return;
  if (window && !window.isDestroyed() && !closeConfirmed) { void requestClose(); return; }
  leaving = true;
  const flush = window && !window.isDestroyed() ? contents.session.cookies.flushStore() : Promise.resolve();
  // Con el servidor parado sale la última copia a la nube, si hay una conectada. Al instalar una
  // actualización no: el programa vuelve a abrirse enseguida.
  flush.catch(() => {}).then(() => desk?.idle()).then(() => stopServer(server?.child)).then(() => installing || smoke ? undefined : desk?.closing()).catch(() => {}).finally(() => { quitting = true; app.quit(); });
});

/**
 * Guarda lo que la pantalla tenga pendiente antes de salir de ella. Si no se puede, pregunta.
 * `false`: la persona prefiere quedarse.
 */
async function saveBeforeLeaving() {
  discardAccepted = false;
  if (await flushPendingWork(contents)) return true;
  if (!window || window.isDestroyed()) return true;
  const answer = await dialog.showMessageBox(window, { type: 'warning', title: t().unsaved.title, message: t().unsaved.message, detail: t().unsaved.detail, buttons: [t().unsaved.stay, t().unsaved.leave], defaultId: 0, cancelId: 0, noLink: true });
  discardAccepted = answer.response === 1;
  return discardAccepted;
}

/** Cierra la ventana cuando lo escrito ya está guardado. */
function requestClose() {
  closing ??= saveBeforeLeaving()
    .then(leave => { if (leave && !busy) { closeConfirmed = true; window.close(); } })
    .finally(() => { closing = null; });
  return closing;
}

/** Abre otra pantalla de la consulta desde el menú, guardando antes la actual. */
async function openScreen(route) {
  if (busy || !(await saveBeforeLeaving()) || busy) return;
  await contents.loadURL(`${server.origin}${route}`);
}

async function launchServer(preferredPort) {
  server = await startServer({ resources, workspace, secrets, receptionDeviceId, preferredPort });
  onUnexpectedExit(server.child, () => { recovering ??= recoverServer().finally(() => { recovering = null; }); });
}

// El servidor se cerró solo. En el mismo puerto la pantalla abierta sigue sirviendo y conserva
// lo escrito; solo si el puerto ya no está libre hay que volver a cargarla.
async function recoverServer() {
  if (quitting || leaving || !window || window.isDestroyed()) return;
  const { port, origin } = server;
  for (;;) {
    if (restartBudget.take()) {
      try {
        await launchServer(port);
        if (server.origin !== origin) await contents.loadURL(`${server.origin}/`);
        return;
      } catch { continue; }
    }
    const answer = await dialog.showMessageBox(window, { type: 'error', title: t().server.title, message: t().server.message, detail: t().server.detail, buttons: [t().server.retry, t().server.quit], defaultId: 0, cancelId: 0, noLink: true });
    if (answer.response === 1) { closeConfirmed = true; setImmediate(() => app.quit()); return; }
    restartBudget.reset();
  }
}

/** Para el servidor en marcha; si se estaba recuperando, espera a que termine. */
async function stopCurrentServer() {
  await recovering;
  await desk?.idle();
  await stopServer(server?.child);
}

async function openWebsite(value) {
  const url = externalWebsite(value);
  if (!url || smoke) return;
  const answer = await dialog.showMessageBox(window, { type: 'question', title: t().external.title, message: t().external.message(new URL(url).hostname), detail: url, buttons: [t().cancel, t().external.open], defaultId: 0, cancelId: 0 });
  if (answer.response === 1) await shell.openExternal(url);
}

/** `confirm`: la contraseña es nueva y se escribe dos veces; una que ya existe se comprueba al abrir. */
function passwordDialog({ restoring = false, synchronizing = false, confirm = false }) {
  return new Promise(resolve => {
    const prompt = new BrowserWindow({ parent: window, modal: true, show: false, width: 530, height: confirm ? 510 : 420, resizable: false, minimizable: false, maximizable: false, title: restoring ? t().password.restoreTitle : t().password.createTitle, autoHideMenuBar: true, backgroundColor: smallWindowBackground(),
      webPreferences: { preload: path.join(__dirname, 'password-preload.cjs'), sandbox: true, nodeIntegration: false, contextIsolation: true, partition: 'backup-password', webviewTag: false } });
    prompt.setMenu(null);
    const query = { purpose: synchronizing ? 'sync' : restoring ? 'restore' : 'backup', confirm: confirm ? '1' : '0', lang: language };
    const expected = pathToFileURL(path.join(__dirname, 'password.html')).href;
    const receive = (event, value) => {
      if (event.sender !== prompt.webContents || event.senderFrame !== prompt.webContents.mainFrame || event.senderFrame.url.split('?')[0] !== expected) return;
      if (value !== null && (typeof value !== 'string' || value.length < 12 || value.length > 1024)) return;
      resolve(value); prompt.close();
    };
    ipcMain.on('desktop:backup-password', receive);
    prompt.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    prompt.webContents.on('will-navigate', event => event.preventDefault());
    prompt.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    prompt.once('closed', () => { ipcMain.removeListener('desktop:backup-password', receive); resolve(null); });
    prompt.once('ready-to-show', () => prompt.show());
    prompt.loadFile(path.join(__dirname, 'password.html'), { query });
  });
}

// El servidor vuelve en otro puerto. El recorrido de bienvenida se retoma donde iba; lo demás abre la consulta.
async function restart(returnPath = '/') {
  secrets = loadSecrets(workspace, safeStorage);
  await launchServer();
  await contents.loadURL(`${server.origin}${['/bienvenida', '/configuracion/sincronizacion'].includes(returnPath) ? returnPath : '/'}`);
}

function senderPath(event) {
  try { return new URL(event.senderFrame.url).pathname; } catch { return '/'; }
}

function consultationFingerprint() {
  return workspaceFingerprint(workspace, databaseFingerprint(resources, path.join(workspace, 'escuchainterna.db')));
}

async function connectSynchronization() {
  if (busy) throw new Error(t().busy);
  busy = true;
  try {
    const roots = driveFolders();
    const selected = await dialog.showOpenDialog(window, { title: t().connect.pickerTitle, ...(roots.length === 1 ? { defaultPath: roots[0] } : {}), properties: ['openDirectory', 'createDirectory', 'dontAddToRecent'] });
    if (selected.canceled || !selected.filePaths[0]) return synchronization.status();
    const password = await passwordDialog({ synchronizing: true, confirm: !hasChannel(selected.filePaths[0]) });
    if (!password) return synchronization.status();
    return synchronization.connect(selected.filePaths[0], password);
  } finally { busy = false; }
}

// Recorrido de bienvenida: el programa crea «EscuchaInterna» dentro de la única Mi unidad
// detectada, sin pasar por el selector de carpetas. La contraseña se pide antes de crear nada.
async function connectDriveFolder() {
  if (busy) throw new Error(t().busy);
  busy = true;
  try {
    const roots = driveFolders();
    if (roots.length !== 1) throw new Error(t().connect.noSingleDrive);
    const folder = path.join(roots[0], 'EscuchaInterna');
    const password = await passwordDialog({ synchronizing: true, confirm: !hasChannel(folder) });
    if (!password) return synchronization.status();
    fs.mkdirSync(folder, { recursive: true });
    return synchronization.connect(folder, password);
  } finally { busy = false; }
}

async function openSynchronizationFolder() {
  const configured = synchronization.config();
  if (!configured) throw new Error(t().sync.noFolder);
  const failure = await shell.openPath(configured.folder);
  if (failure) throw new Error(failure);
}

async function useDriveFolder() {
  if (busy || !(await saveBeforeLeaving()) || busy) return;
  const roots = driveFolders();
  if (roots.length !== 1) {
    await dialog.showMessageBox(window, { type: 'info', message: t().useDrive.noSingle, detail: t().useDrive.noSingleDetail });
    return;
  }
  let configured;
  try { configured = synchronization.config(); }
  catch {
    await dialog.showMessageBox(window, { type: 'info', message: t().useDrive.reconnect, detail: t().useDrive.reconnectDetail });
    return;
  }
  if (!configured) {
    await contents.loadURL(`${server.origin}/sincronizacion`);
    await connectSynchronization();
    return;
  }
  busy = true;
  try {
    const destination = path.join(roots[0], 'EscuchaInterna');
    const answer = await dialog.showMessageBox(window, { type: 'question', title: t().useDrive.title, message: t().useDrive.message, detail: t().useDrive.detail(destination), buttons: [t().cancel, t().useDrive.confirm], defaultId: 0, cancelId: 0 });
    if (answer.response !== 1) return;
    fs.mkdirSync(destination, { recursive: true });
    synchronization.copyTo(destination);
    await contents.loadURL(`${server.origin}/sincronizacion`);
  } catch (error) {
    await dialog.showMessageBox(window, { type: 'error', title: t().useDrive.errorTitle, message: said(error, t().useDrive.failed) });
  } finally { busy = false; }
}

async function synchronize(receiving, id, returnPath = '/') {
  if (busy) throw new Error(t().busy);
  busy = true;
  let stopped = false, previous;
  try {
    if (!(await saveBeforeLeaving())) return synchronization.status();
    const incoming = receiving ? synchronization.incoming(id) : null;
    const config = synchronization.config();
    if (!config) throw new Error(t().sync.noFolder);
    const localChanged = config.baseline !== consultationFingerprint();
    const answer = await dialog.showMessageBox(window, {
      type: receiving ? 'warning' : 'question', title: t().sync.title,
      message: receiving ? t().sync.receiveQuestion : t().sync.publishQuestion,
      detail: receiving ? `${localChanged ? t().sync.localChanges : ''}${t().sync.receiveDetail}` : t().sync.publishDetail,
      buttons: [t().cancel, receiving ? t().sync.receiveConfirm : t().sync.publishConfirm], defaultId: 0, cancelId: 0,
    });
    if (answer.response !== 1) return synchronization.status();
    window.setEnabled(false);
    contents.stop();
    await stopCurrentServer(); stopped = true;
    validateDatabase(resources, path.join(workspace, 'escuchainterna.db'));
    let result;
    if (receiving) previous = restoreBackup(workspace, incoming.payload, safeStorage, database => validateDatabase(resources, database));
    else result = synchronization.publish(secrets, consultationFingerprint());
    const baseline = consultationFingerprint();
    await restart(returnPath); stopped = false;
    if (receiving) synchronization.acknowledge(incoming, baseline);
    window.setEnabled(true);
    await dialog.showMessageBox(window, { type: 'info', title: t().sync.title,
      message: receiving ? t().sync.received : result.unchanged ? t().sync.unchanged : t().sync.published,
      detail: receiving ? t().sync.receivedDetail(previous) : t().sync.publishedDetail,
    });
    return synchronization.status();
  } catch (error) {
    if (stopped) {
      try { await stopServer(server?.child); if (previous) rollbackRestoration(workspace, previous); await restart(returnPath); }
      catch { /* Preserve every workspace for manual recovery. */ }
    }
    if (!window.isDestroyed()) window.setEnabled(true);
    await dialog.showMessageBox(window, { type: 'error', title: t().sync.errorTitle, message: said(error, t().sync.failed) });
    throw error;
  } finally { busy = false; }
}

// Lo que la consulta recibe de un fallo va en el idioma del programa.
function handle(channel, operation) {
  ipcMain.handle(channel, async (event, value) => {
    try { return await operation(event, value); }
    catch (error) { throw new Error(said(error, t().sync.failed)); }
  });
}

function configureSynchronizationIPC() {
  handle('desktop:consent-folder', async (event, owner) => {
    if (!isConsentFolderSender(event, contents, server.origin)) throw new Error(t().consent.onlyConsentScreen);
    if (busy) throw new Error(t().busy);
    busy = true;
    try {
      const roots = driveFolders();
      const selection = await dialog.showOpenDialog(window, { title: t().consent.pickerTitle, ...(roots.length === 1 ? { defaultPath: roots[0] } : {}), properties: ['openDirectory', 'createDirectory', 'dontAddToRecent'] });
      if (selection.canceled || !selection.filePaths[0]) return null;
      return signConsentFolderSelection(selection.filePaths[0], owner, secrets.SESSION_SECRET, receptionDeviceId);
    } finally { busy = false; }
  });
  const operations = {
    'desktop:drive-status': () => ({ folders: driveFolders() }),
    'desktop:sync-status': () => synchronization.status(),
    'desktop:sync-connect': () => connectSynchronization(),
    'desktop:sync-connect-drive': () => connectDriveFolder(),
    'desktop:sync-open-folder': () => openSynchronizationFolder(),
    'desktop:sync-publish': (_value, event) => synchronize(false, undefined, senderPath(event)),
    'desktop:sync-receive': (id, event) => synchronize(true, id, senderPath(event)),
    'desktop:sync-disconnect': async () => {
      if (busy) throw new Error(t().busy);
      busy = true;
      try {
        const answer = await dialog.showMessageBox(window, { type: 'question', title: t().sync.disconnectTitle, message: t().sync.disconnectQuestion, detail: t().sync.disconnectDetail, buttons: [t().cancel, t().sync.disconnectConfirm], defaultId: 0, cancelId: 0 });
        return answer.response === 1 ? synchronization.disconnect() : synchronization.status();
      } finally { busy = false; }
    },
  };
  for (const [channel, operation] of Object.entries(operations)) handle(channel, (event, value) => {
    if (!isSynchronizationSender(event, contents, server.origin)) throw new Error(t().sync.onlySyncScreen);
    return operation(value, event);
  });
}

/** Copia y cifra la consulta en otro proceso, para no detener la ventana. */
function packConsultation(data) {
  return new Promise((resolve, reject) => {
    const child = utilityProcess.fork(path.join(__dirname, 'cloud-pack.cjs'), [], { serviceName: 'EscuchaInterna copia', stdio: 'ignore' });
    let answered = false;
    child.once('message', answer => { answered = true; resolve(answer); child.kill(); });
    child.once('exit', () => { if (!answered) reject(new Error(t().cloud.packFailed)); });
    child.postMessage(data);
  });
}

const visibleWindow = () => window && !window.isDestroyed() && window.isVisible() ? window : null;

function createDesk() {
  const userData = app.getPath('userData');
  // Sesión propia, sin cookies ni caché, como la de las actualizaciones.
  const request = (url, options) => electronSession.fromPartition('nube', { cache: false }).fetch(url, options);
  const cloud = new CloudConsultation({ configFile: path.join(userData, 'cloud.bin'), safeStorage, clients: cloudClients(), fetch: request, version: app.getVersion() });
  return new CloudDesk({
    cloud, userData, workspace, safeStorage, secrets: () => secrets,
    database: { snapshot: (from, to) => snapshotDatabase(resources, from, to), fingerprint: file => databaseFingerprint(resources, file), validate: file => validateDatabase(resources, file), accounts: file => countAccounts(resources, file) },
    runJob: packConsultation,
    ask: async options => {
      const settings = { defaultId: 0, cancelId: 0, noLink: true, ...options };
      const parent = visibleWindow();
      return (await (parent ? dialog.showMessageBox(parent, settings) : dialog.showMessageBox(settings))).response;
    },
    codeWindow: options => codeWindow({ ...options, parent: visibleWindow(), language, dialog, labels: t().cloud }),
    wait: (message, button) => waitWindow({ message, button, language }),
    openBrowser: url => shell.openExternal(url),
    page: ok => returnPage(ok, language),
    focus: () => { if (window && !window.isDestroyed()) { window.show(); window.focus(); } },
    // Lo mismo que al recibir de una carpeta: guardar lo escrito, parar y volver a abrir.
    pause: async () => {
      if (busy) throw new Error(t().busy);
      busy = true;
      try {
        if (!(await saveBeforeLeaving())) { busy = false; return false; }
        window.setEnabled(false);
        contents.stop();
        await stopCurrentServer();
        return true;
      } catch (error) { busy = false; window.setEnabled(true); throw error; }
    },
    resume: async returnPath => {
      try { await stopServer(server?.child); await restart(returnPath); }
      finally { busy = false; if (!window.isDestroyed()) window.setEnabled(true); }
    },
    openScreen: () => openScreen('/configuracion/sincronizacion'),
    texts: () => ({ ...t().cloud, cancel: t().cancel }),
    said: error => said(error, t().sync.failed),
  });
}

function configureCloudIPC() {
  // La barra de cada pantalla dice dónde está la consulta. Sin cuenta, copias ni código: eso es de Respaldo y sincronización.
  handle('desktop:cloud-summary', event => {
    if (!isConsultationSender(event, contents, server.origin)) throw new Error(t().sync.onlySyncScreen);
    return desk.summary();
  });
  const operations = {
    'desktop:cloud-status': () => desk.status(),
    'desktop:cloud-connect': (value, event) => desk.connect({ provider: value?.provider, mode: value?.mode }, senderPath(event)),
    'desktop:cloud-cancel': () => desk.cancel(),
    'desktop:cloud-reconnect': async () => { await desk.reconnect(); return desk.syncNow(); },
    'desktop:cloud-mode': value => desk.setMode(value),
    'desktop:cloud-sync': () => desk.syncNow(),
    'desktop:cloud-choose': (value, event) => desk.choose(value, senderPath(event)),
    'desktop:cloud-disconnect': () => desk.disconnect(),
    // El código abre todas las copias: solo se enseña con la sesión de la consulta iniciada.
    'desktop:cloud-code': async (_value, event) => {
      if (senderPath(event) !== '/configuracion/sincronizacion') throw new Error(t().sync.onlySyncScreen);
      await desk.showCode();
      return desk.status();
    },
  };
  for (const [channel, operation] of Object.entries(operations)) handle(channel, (event, value) => {
    if (!isSynchronizationSender(event, contents, server.origin)) throw new Error(t().sync.onlySyncScreen);
    return operation(value, event);
  });
}

/** «Continuar con Google»: el navegador confirma quién es y el servidor local recibe la respuesta firmada. */
function configureGoogleIPC() {
  const operations = {
    'desktop:google-available': () => desk.status().available.includes('google'),
    'desktop:google-identify': async value => {
      const { subject, email, files } = await desk.identify({ files: value === true && !desk.configured() });
      return { ticket: signGoogleIdentity({ subject, email }, server.origin, secrets.SESSION_SECRET), email, files };
    },
    'desktop:google-cancel': () => { desk.cancel(); },
    // Guardar la copia en Drive justo después de crear la cuenta, con el permiso que acaba de dar.
    'desktop:google-save': async () => { if (desk.permission) await desk.connect({ provider: 'google', mode: 'mixto' }, '/'); },
  };
  for (const [channel, operation] of Object.entries(operations)) handle(channel, (event, value) => {
    if (!isGoogleIdentitySender(event, contents, server.origin)) throw new Error(t().google.onlyAccount);
    return operation(value);
  });
}

async function backup(restoring) {
  if (busy) return;
  busy = true;
  let stopped = false;
  let previous;
  try {
    if (!(await saveBeforeLeaving())) return;
    const selection = restoring
      ? await dialog.showOpenDialog(window, { title: t().backup.restorePicker, properties: ['openFile', 'dontAddToRecent'], filters: [{ name: t().backup.filter, extensions: ['eibackup'] }] })
      : await dialog.showSaveDialog(window, { title: t().backup.savePicker, defaultPath: `EscuchaInterna-${new Date().toISOString().slice(0, 10)}.eibackup`, filters: [{ name: t().backup.filter, extensions: ['eibackup'] }] });
    const selected = restoring ? selection.filePaths[0] : selection.filePath;
    if (selection.canceled || !selected) return;
    const relative = path.relative(workspace, selected);
    if (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative)) throw new Error(t().backup.outsideData);
    const password = await passwordDialog({ restoring, confirm: !restoring });
    if (!password) return;
    let payload;
    if (restoring) {
      if (fs.statSync(selected).size > 512 * 1024 * 1024) throw new Error(t().backup.tooLarge);
      payload = decodeBackup(fs.readFileSync(selected), password);
      const answer = await dialog.showMessageBox(window, { type: 'warning', title: t().backup.restoreTitle, message: t().backup.restoreMessage, detail: t().backup.restoreDetail, buttons: [t().cancel, t().backup.restoreConfirm], defaultId: 0, cancelId: 0 });
      if (answer.response !== 1) return;
    } else {
      const answer = await dialog.showMessageBox(window, { type: 'question', title: t().backup.createTitle, message: t().backup.createMessage, detail: t().backup.createDetail, buttons: [t().cancel, t().backup.createConfirm], defaultId: 0, cancelId: 0 });
      if (answer.response !== 1) return;
    }
    contents.stop();
    // Prevent edits while a closed SQLite database and its WAL are copied.
    await contents.loadURL('about:blank');
    await stopCurrentServer(); stopped = true;
    if (restoring) previous = restoreBackup(workspace, payload, safeStorage, database => validateDatabase(resources, database));
    else {
      const encrypted = encodeBackup(workspace, secrets, password);
      writeAtomicFile(selected, encrypted);
    }
    await restart(); stopped = false;
    await dialog.showMessageBox(window, { type: 'info', title: restoring ? t().backup.restoredTitle : t().backup.savedTitle, message: restoring ? t().backup.restored : t().backup.saved, detail: restoring ? t().backup.restoredDetail(previous) : t().backup.savedDetail });
  } catch (error) {
    if (stopped) {
      try {
        await stopServer(server?.child);
        if (previous) rollbackRestoration(workspace, previous);
        await restart();
      } catch { /* Preserve both workspaces for recovery. */ }
    }
    await dialog.showMessageBox(window, { type: 'error', title: t().backup.errorTitle, message: said(error, t().backup.failed) });
  } finally { busy = false; }
}

// Cada restauración o recepción conserva la consulta anterior completa. Aquí la persona puede
// mandar las antiguas a la Papelera de reciclaje; la más reciente se conserva siempre.
async function retirePreviousWorkspaces() {
  if (busy) return;
  busy = true;
  try {
    const { latest, folders, bytes } = removableWorkspaces(app.getPath('userData'));
    const text = t().previous;
    if (!folders.length) {
      await dialog.showMessageBox(window, { type: 'info', title: text.title, message: latest ? text.onlyLatest : text.none, detail: latest ? text.latestDetail(latest) : '' });
      return;
    }
    const megabytes = Math.max(1, Math.round(bytes / 1024 / 1024));
    const answer = await dialog.showMessageBox(window, { type: 'question', title: text.title, message: text.question(folders.length, megabytes), detail: text.detail(latest), buttons: [t().cancel, text.confirm], defaultId: 0, cancelId: 0, noLink: true });
    if (answer.response !== 1) return;
    for (const folder of folders) await shell.trashItem(folder);
    await dialog.showMessageBox(window, { type: 'info', title: text.title, message: text.done(folders.length) });
  } catch {
    await dialog.showMessageBox(window, { type: 'error', title: t().previous.title, message: t().previous.failed });
  } finally { busy = false; }
}

// Las actualizaciones usan una sesión propia, sin cookies ni caché: la de la consulta solo habla con esta PC.
function updateRequest(url, options) {
  return electronSession.fromPartition('actualizaciones', { cache: false }).fetch(url, options);
}

/** Busca una versión nueva. `asked`: lo pidió la persona, así que también se responde si no hay o si falla. */
async function lookForUpdate(asked) {
  if (updating) return;
  updating = true;
  // Sin red el programa funciona igual: solo se avisa a quien lo pidió o ya había aceptado descargar.
  let expected = asked;
  const text = t().update;
  try {
    const current = app.getVersion();
    const notice = await findUpdate({ channel: updateChannel, current, fetch: updateRequest });
    if (!notice) {
      if (asked) await dialog.showMessageBox(window, { type: 'info', title: text.title, message: text.latest(current) });
      return;
    }
    if (!asked && updatePreferences.isPostponed(notice.version)) return;
    const answer = await dialog.showMessageBox(window, { type: 'info', title: text.title, message: text.available(notice.version),
      detail: `${notice.notes[language].map(line => `• ${line}`).join('\n')}\n\n${text.availableDetail(Math.round(notice.bytes / 1024 / 1024))}`,
      buttons: [text.later, text.download], defaultId: 1, cancelId: 0, noLink: true });
    if (answer.response !== 1) { updatePreferences.postpone(notice.version); return; }
    expected = true;
    window.setProgressBar(0);
    const installer = await downloadUpdate({ channel: updateChannel, notice, userData: app.getPath('userData'), fetch: updateRequest,
      onProgress: value => { if (!window.isDestroyed()) window.setProgressBar(Math.min(value, 1)); } });
    window.setProgressBar(-1);
    const ready = await dialog.showMessageBox(window, { type: 'question', title: text.title, message: text.ready(notice.version), detail: text.readyDetail, buttons: [text.later, text.install], defaultId: 1, cancelId: 0, noLink: true });
    if (ready.response !== 1) { updatePreferences.postpone(notice.version); return; }
    await installUpdate(installer, notice);
  } catch (error) {
    if (!window || window.isDestroyed()) return;
    window.setProgressBar(-1);
    // Los avisos propios se muestran tal cual; los de la red vienen en inglés técnico y se resumen.
    const known = Object.hasOwn(ERRORS_EN, error.message) || error.message === t().busyOther;
    if (expected) await dialog.showMessageBox(window, { type: 'error', title: text.title, message: text.failed, detail: known ? said(error, '') : text.failedDetail });
  } finally { updating = false; }
}

/** Guarda lo escrito, para el servidor, copia la consulta y solo entonces deja paso al instalador. */
async function installUpdate(installer, notice) {
  if (busy) throw new Error(t().busyOther);
  busy = true;
  let stopped = false;
  try {
    if (!(await saveBeforeLeaving())) return;
    window.setEnabled(false);
    contents.stop();
    await contents.loadURL('about:blank');
    await stopCurrentServer(); stopped = true;
    const validate = database => validateDatabase(resources, database);
    validate(path.join(workspace, 'escuchainterna.db'));
    copyBeforeUpdate({ userData: app.getPath('userData'), workspace, version: app.getVersion(), validateDatabase: validate });
    await contents.session.cookies.flushStore();
    // Entre la descarga y este momento el archivo pudo cambiar en el disco.
    await requireSignedFile(installer, notice);
    await new Promise((resolve, reject) => {
      const child = spawn(installer, INSTALLER_ARGUMENTS, { detached: true, stdio: 'ignore' });
      child.once('error', reject);
      child.once('spawn', () => { child.unref(); resolve(); });
    });
    busy = false; closeConfirmed = true; installing = true;
    app.quit();
  } catch (error) {
    if (stopped) await restart();
    window.setEnabled(true);
    throw error;
  } finally { busy = false; }
}

function configureMenu() {
  const edit = (label, accelerator, action) => ({ label, accelerator, registerAccelerator: false, click: () => { if (!contents.isDestroyed()) contents[action](); } });
  const menu = t().menu;
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: menu.file, submenu: [
      { label: menu.dataFolder, click: () => { if (!busy) void shell.openPath(app.getPath('userData')); } },
      { label: menu.catalogsFolder, click: () => { if (!busy) { const folder = path.join(app.getPath('userData'), 'catalogos'); fs.mkdirSync(folder, { recursive: true }); void shell.openPath(folder); } } },
      { label: menu.sync, click: () => { void openScreen('/sincronizacion'); } },
      { label: menu.prepareDrive, click: () => { void useDriveFolder(); } },
      { type: 'separator' },
      { label: menu.createBackup, click: () => backup(false) },
      { label: menu.restoreBackup, click: () => backup(true) },
      { label: menu.previousWorkspaces, click: () => { void retirePreviousWorkspaces(); } },
      { type: 'separator' },
      { label: menu.savePdf, accelerator: 'Ctrl+Shift+S', click: async () => {
        try { await exportPdf(); }
        catch (error) { await dialog.showMessageBox(window, { type: 'error', title: t().pdf.title, message: said(error, t().pdf.failed) }); }
      } },
      { label: menu.print, accelerator: 'Ctrl+P', click: () => { if (!busy) contents.print({ silent: false, printBackground: true }); } },
      { type: 'separator' }, { label: menu.quit, role: 'quit' },
    ] },
    // El teclado lo atiende Chromium en el campo activo (registerAccelerator: false); el clic actúa sobre la consulta.
    { label: menu.edit, submenu: [edit(menu.undo, 'Ctrl+Z', 'undo'), edit(menu.redo, 'Ctrl+Y', 'redo'), { type: 'separator' }, edit(menu.cut, 'Ctrl+X', 'cut'), edit(menu.copy, 'Ctrl+C', 'copy'), edit(menu.paste, 'Ctrl+V', 'paste'), edit(menu.selectAll, 'Ctrl+A', 'selectAll')] },
    { label: menu.view, submenu: [
      { label: menu.reload, accelerator: 'Ctrl+R', click: async () => { if (!busy && await saveBeforeLeaving() && !busy) contents.reload(); } },
      { label: menu.actualSize, accelerator: 'Ctrl+0', click: () => contents.setZoomLevel(0) },
      { label: menu.zoomIn, accelerator: 'Ctrl+Plus', click: () => contents.setZoomLevel(Math.min(contents.getZoomLevel() + 0.5, 4)) },
      { label: menu.zoomOut, accelerator: 'Ctrl+-', click: () => contents.setZoomLevel(Math.max(contents.getZoomLevel() - 0.5, -3)) },
      { type: 'separator' },
      { label: menu.fullScreen, accelerator: 'F11', click: () => window.setFullScreen(!window.isFullScreen()) },
    ] },
    { label: menu.help, submenu: [
      { label: menu.guide, accelerator: 'F1', click: () => { void openScreen('/ayuda'); } },
      { label: menu.support, click: () => openWebsite('https://ko-fi.com/laroc') },
      { label: menu.source, click: () => openWebsite('https://github.com/er3system/escuchainterna-desktop') },
      { type: 'separator' },
      { label: menu.checkUpdates, click: () => { void lookForUpdate(true); } },
      { label: menu.automaticUpdates, type: 'checkbox', checked: updatePreferences.read().automatic, click: item => { updatePreferences.save({ automatic: item.checked }); } },
      { type: 'separator' },
      { label: menu.about, click: () => {
        const kept = previousWorkspaces(app.getPath('userData'));
        const about = t().about;
        aboutWindow({ parent: window, language, openFolder: () => { void shell.openPath(app.getPath('userData')); },
          texts: { title: menu.about, version: about.version(app.getVersion()), lead: about.lead, where: `${about.where(workspace)}${kept.length ? about.previous(kept.length, kept[0]) : ''}`, folder: menu.dataFolder, close: about.close } });
      } },
    ] },
  ]));
}

async function exportPdf(suggestedName) {
  if (busy) throw new Error(t().busyOther);
  busy = true;
  try {
    return await savePagePdf({ window, contents, origin: server.origin, dialog, labels: { title: t().pdf.title, filter: t().pdf.filter },
      defaultDirectory: app.getPath('documents'), suggestedName: suggestedName ?? `EscuchaInterna-${new Date().toISOString().slice(0, 10)}` });
  } finally { busy = false; }
}

async function recoverLocalAccount(email) {
  if (busy) throw new Error(t().busy);
  busy = true;
  try {
    const resetUrl = await requestAccountRecovery(server.origin, email, secrets.SESSION_SECRET);
    await contents.loadURL(resetUrl);
  } finally { busy = false; }
}

// Evidencia visual de la verificación; que falte una captura no invalida las comprobaciones.
async function capture(page, name) {
  try { fs.writeFileSync(path.join(app.getPath('userData'), name), (await page.capturePage()).toPNG()); return true; }
  catch { return false; }
}

async function smokeCheck() {
  const preferences = contents.getLastWebPreferences();
  const renderer = await contents.executeJavaScript('({title: document.title, text: document.body.innerText.slice(0, 1000), require: typeof require, process: typeof process})');
  const health = await fetch(`${server.origin}/api/health`).then(response => response.json());
  const titleBar = await chrome.titleBar.contents.executeJavaScript("new Promise(resolve => { const read = () => { const menus = [...document.querySelectorAll('#menus button')].map(button => button.textContent); if (menus.length) resolve({ menus, title: document.getElementById('title').textContent, bridge: Object.keys(window.titleBar).sort().join(','), require: typeof require, process: typeof process }); else setTimeout(read, 50); }; read(); })");
  const pageBar = await contents.executeJavaScript("getComputedStyle(document.documentElement).getPropertyValue('--ei-sidebar').trim().toLowerCase()");
  for (let attempt = 0; attempt < 40 && chrome.titleBar.state().appearance.bar !== pageBar; attempt++) await new Promise(resolve => setTimeout(resolve, 50));
  const windowChrome = { menus: titleBar.menus, title: titleBar.title, bar: chrome.titleBar.view.getBounds(), consultation: chrome.consultationView.getBounds(), nativeMenuBar: window.isMenuBarVisible(),
    followsTheme: chrome.titleBar.state().appearance.bar === pageBar, isolated: titleBar.require === 'undefined' && titleBar.process === 'undefined' && titleBar.bridge === 'onOpen,onState,openMenu,ready,release' };
  const screenshots = { titleBar: await capture(chrome.titleBar.contents, 'desktop-smoke-titlebar.png'), consultation: await capture(contents, 'desktop-smoke.png') };
  const dbQuery = spawnSync(path.join(resources, 'node', 'node.exe'), ['-e', "const {DatabaseSync}=require('node:sqlite'); const db=new DatabaseSync(process.argv[1]); console.log(JSON.stringify({users:db.prepare('SELECT COUNT(*) n FROM users').get().n,patients:db.prepare('SELECT COUNT(*) n FROM patients').get().n})); db.close()", path.join(workspace, 'escuchainterna.db')], { encoding: 'utf8', windowsHide: true });
  if (dbQuery.status !== 0) throw new Error('No se pudo inspeccionar la base temporal.');
  const counts = JSON.parse(dbQuery.stdout);
  await contents.loadURL('about:blank');
  await stopServer(server.child);
  const upload = path.join(workspace, 'uploads', 'smoke', 'prueba.txt');
  fs.mkdirSync(path.dirname(upload), { recursive: true }); fs.writeFileSync(upload, 'respaldo local');
  const encrypted = encodeBackup(workspace, secrets, 'smoke-password-unique-2026');
  const payload = decodeBackup(encrypted, 'smoke-password-unique-2026');
  restoreBackup(workspace, payload, safeStorage, database => validateDatabase(resources, database));
  const restored = loadSecrets(workspace, safeStorage);
  if (restored.DATA_ENCRYPTION_KEY !== secrets.DATA_ENCRYPTION_KEY || fs.readFileSync(upload, 'utf8') !== 'respaldo local') throw new Error('El respaldo no recuperó claves y archivos.');
  await restart();
  // La copia para la nube se prepara con la consulta abierta y en el proceso aparte del paquete.
  const cloudPack = await desk.pack(null, 'smoke-cloud-code-2026');
  const cloudPacked = decodeBackup(cloudPack.backup, 'smoke-cloud-code-2026').files.some(file => file.path === 'escuchainterna.db') && (await desk.pack(cloudPack.fingerprint, 'smoke-cloud-code-2026')).backup === null;
  const deniedOutsideSync = await contents.executeJavaScript("window.escuchaDesktop.synchronizationStatus().then(()=>false,()=>true)");
  await contents.loadURL(`${server.origin}/registro`);
  const deniedRecoveryOutsideLogin = await contents.executeJavaScript("window.escuchaDesktop.recoverLocalAccount('nobody@example.test').then(()=>false,()=>true)");
  await contents.loadURL(`${server.origin}/login`);
  const recoveryBridge = await contents.executeJavaScript("({ available: typeof window.escuchaDesktop.recoverLocalAccount === 'function', remember: !!document.querySelector('input[name=rememberAccount]') })");
  const sharedFolder = `${app.getPath('userData')}.drive`; fs.mkdirSync(sharedFolder);
  synchronization.connect(sharedFolder, 'smoke-sync-password-2026');
  await stopServer(server.child);
  validateDatabase(resources, path.join(workspace, 'escuchainterna.db'));
  const published = synchronization.publish(secrets, consultationFingerprint());
  const incoming = synchronization.incoming(published.id);
  fs.writeFileSync(upload, 'cambio local de prueba');
  restoreBackup(workspace, incoming.payload, safeStorage, database => validateDatabase(resources, database));
  synchronization.acknowledge(incoming, consultationFingerprint());
  const syncRestored = fs.readFileSync(upload, 'utf8') === 'respaldo local';
  const passwordProtected = !fs.readFileSync(path.join(app.getPath('userData'), 'synchronization.bin')).includes(Buffer.from('smoke-sync-password-2026'));
  await restart();
  await contents.loadURL(`${server.origin}/sincronizacion`);
  const syncBridge = await contents.executeJavaScript('window.escuchaDesktop.synchronizationStatus()');
  const chromeOk = windowChrome.menus.join(',') === [t().menu.file, t().menu.edit, t().menu.view, t().menu.help].join(',') && windowChrome.bar.height === TITLE_BAR_HEIGHT && windowChrome.consultation.y === TITLE_BAR_HEIGHT && !windowChrome.nativeMenuBar && windowChrome.followsTheme && windowChrome.isolated;
  const result = { ok: chromeOk && preferences.sandbox && !preferences.nodeIntegration && preferences.contextIsolation && renderer.require === 'undefined' && renderer.process === 'undefined' && health.engine === 'sqlite' && counts.users === 0 && counts.patients === 0 && deniedOutsideSync && cloudPacked && syncRestored && passwordProtected && syncBridge.connected && !syncBridge.pending && deniedRecoveryOutsideLogin && recoveryBridge.available && recoveryBridge.remember,
    electron: process.versions.electron, electronNode: process.versions.node, health, counts, renderer, windowChrome, screenshots, security: { sandbox: preferences.sandbox, nodeIntegration: preferences.nodeIntegration, contextIsolation: preferences.contextIsolation }, backupRestored: true, cloudPacked, accountRecovery: { nativeBridge: recoveryBridge.available, rememberAccount: recoveryBridge.remember, rejectedOtherScreen: deniedRecoveryOutsideLogin }, synchronization: { encryptedRoundTrip: syncRestored, dpapiProtectedPassword: passwordProtected, nativeBridge: syncBridge.connected, rejectedOtherScreen: deniedOutsideSync } };
  fs.writeFileSync(path.join(app.getPath('userData'), 'desktop-smoke.json'), JSON.stringify(result, null, 2));
  if (!result.ok) throw new Error('La verificación empaquetada no pasó.');
  app.quit();
}

if (lock) app.whenReady().then(async () => {
  resources = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', '.desktop-build', 'resources');
  workspace = workspaceDirectory(app.getPath('userData'));
  language = systemLanguage([app.getLocale(), ...app.getPreferredSystemLanguages()]);
  desk = createDesk();
  if (!smoke && !(await desk.opening())) { quitting = true; app.quit(); return; }
  secrets = loadSecrets(workspace, safeStorage);
  synchronization = new FolderSynchronization({ configFile: path.join(app.getPath('userData'), 'synchronization.bin'), workspace, safeStorage });
  updatePreferences = new UpdatePreferences(path.join(app.getPath('userData'), 'updates.json'), writeAtomicFile);
  if (!smoke) cleanDownloads(app.getPath('userData'), app.getVersion());
  const receptionDeviceFile = path.join(app.getPath('userData'), 'consent-reception-device-id');
  if (!fs.existsSync(receptionDeviceFile)) writeAtomicFile(receptionDeviceFile, Buffer.from(randomUUID()));
  receptionDeviceId = fs.readFileSync(receptionDeviceFile, 'utf8');
  await launchServer();
  chrome = createConsultationWindow({
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), sandbox: true, nodeIntegration: false, contextIsolation: true, webviewTag: false, webSecurity: true, allowRunningInsecureContent: false, backgroundThrottling: !smoke },
    stateFile: path.join(app.getPath('userData'), 'window-appearance.json'), writeFile: writeAtomicFile,
    isConsultationSender: event => event.sender === contents && event.senderFrame === contents.mainFrame && isLocalUrl(event.senderFrame.url, server.origin),
    menuBar: () => ({ language, label: t().menuBarLabel }),
  });
  ({ window, contents } = chrome);
  // Idioma recordado en este equipo (la misma cookie que lee la consulta); si no hay, el de Windows.
  const remembered = await contents.session.cookies.get({ name: LANGUAGE_COOKIE }).catch(() => []);
  language = parseLanguage(remembered[0]?.value) ?? systemLanguage([app.getLocale(), ...app.getPreferredSystemLanguages()]);
  ipcMain.on('desktop:language', (event, value) => {
    if (event.sender !== contents || event.senderFrame !== contents.mainFrame || !isLocalUrl(event.senderFrame.url, server.origin)) return;
    const next = parseLanguage(value);
    if (!next || next === language) return;
    language = next;
    configureMenu();
    chrome.refresh();
  });
  window.on('close', event => {
    if (closeConfirmed && !busy) return;
    event.preventDefault();
    if (!busy) void requestClose();
  });
  // Una pantalla con algo sin guardar frena la salida; solo se fuerza si la persona lo aceptó.
  contents.on('did-finish-load', () => { discardAccepted = false; });
  contents.on('will-prevent-unload', event => { if (discardAccepted || closeConfirmed) event.preventDefault(); });
  const session = contents.session;
  session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.setPermissionCheckHandler(() => false);
  session.webRequest.onBeforeRequest((details, callback) => callback({ cancel: !isAllowedRendererRequest(details.url, server.origin, details.initiatorOrigin) }));
  contents.on('will-attach-webview', event => event.preventDefault());
  contents.on('will-navigate', (event, url) => { if (!isLocalUrl(url, server.origin)) { event.preventDefault(); void openWebsite(url); } });
  contents.on('will-redirect', (event, url) => { if (!isLocalUrl(url, server.origin)) event.preventDefault(); });
  contents.setWindowOpenHandler(({ url }) => {
    if (isLocalUrl(url, server.origin)) void contents.loadURL(url);
    else void openWebsite(url);
    return { action: 'deny' };
  });
  configureMenu();
  chrome.refresh();
  configureSynchronizationIPC();
  configureCloudIPC();
  configureGoogleIPC();
  handle('desktop:save-pdf', async (event, suggestedName) => {
    if (!isPdfExportSender(event, contents, server.origin)) throw new Error(t().pdfOnlyMain);
    if (suggestedName !== undefined && (typeof suggestedName !== 'string' || suggestedName.length > 240)) throw new Error(t().invalidPdfName);
    return exportPdf(suggestedName);
  });
  handle('desktop:recover-account', async (event, email) => {
    if (!isAccountRecoverySender(event, contents, server.origin)) throw new Error(t().recovery.onlyLogin);
    await recoverLocalAccount(email);
  });
  if (smoke) { window.setSkipTaskbar(true); window.setPosition(-32000, -32000); window.showInactive(); }
  contents.once('dom-ready', () => { if (!smoke) { window.show(); contents.focus(); } });
  await chrome.ready;
  await contents.loadURL(`${server.origin}/`);
  const recoveryArgument = !smoke && process.argv.find(value => value.startsWith('--recover-local-account='));
  if (recoveryArgument) await recoverLocalAccount(recoveryArgument.slice('--recover-local-account='.length));
  if (smoke && !exportSmoke) await smokeCheck();
  if (!smoke) desk.start();
  // Una vez por apertura, y nunca antes de que la consulta esté lista.
  if (!smoke && updatePreferences.read().automatic) setTimeout(() => { if (!busy && !quitting && window && !window.isDestroyed()) void lookForUpdate(false); }, 10_000);
}).catch(async error => {
  if (smoke) fs.writeFileSync(path.join(app.getPath('userData'), 'desktop-smoke.json'), JSON.stringify({ ok: false, error: error.message }));
  else dialog.showErrorBox(t().startFailed, said(error, ''));
  await stopServer(server?.child);
  quitting = true; app.exit(1);
});
