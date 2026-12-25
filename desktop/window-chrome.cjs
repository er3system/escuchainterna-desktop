// Ventana de la consulta con barra propia: en vez de la barra de título y la tira de menú
// clásicas de Windows, una sola franja con el menú del programa y los colores del tema.
//
// Son dos vistas dentro de una misma ventana: arriba la barra (una página local mínima) y
// debajo la consulta. La consulta no se entera: su página sigue ocupando «toda la pantalla»
// y nada de su diseño, impresión o PDF cambia. Los botones de minimizar, maximizar y cerrar
// los sigue dibujando Windows (con sus acoples de ventana), solo que con los colores del tema.
const { BaseWindow, WebContentsView, Menu, ipcMain, nativeTheme } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {
  TITLE_BAR_HEIGHT, WINDOW_BUTTONS_WIDTH, WINDOW_BUTTONS_HEIGHT, DEFAULTS, normalizeAppearance, sameAppearance, loadAppearance,
  windowLayout, pageTitle, isTitleBarSender, menuRequest, createAltTap,
} = require('./window-appearance.cjs');

/**
 * @param {object} options
 * @param {Electron.WebPreferences} options.webPreferences preferencias de la vista de la consulta
 * @param {string} options.stateFile dónde recordar los últimos colores (evita un destello al abrir)
 * @param {(event: Electron.IpcMainEvent) => boolean} options.isConsultationSender valida que el aviso de tema viene de la consulta
 * @param {(file: string, bytes: Buffer) => void} options.writeFile escritura atómica
 * @param {() => { language: string, label: string }} [options.menuBar] idioma del programa y nombre accesible de su menú
 */
function createConsultationWindow({ webPreferences, stateFile, isConsultationSender, writeFile, menuBar = () => ({ language: 'es', label: 'Menú del programa' }) }) {
  let appearance = loadAppearance(stateFile, fs) ?? (nativeTheme.shouldUseDarkColors ? DEFAULTS.dark : DEFAULTS.light);
  let title = 'EscuchaInterna';
  let openMenuIndex = null;
  nativeTheme.themeSource = appearance.mode;

  const window = new BaseWindow({
    width: 1440, height: 940, minWidth: 1000, minHeight: 700, title, show: false, backgroundColor: appearance.bar,
    titleBarStyle: 'hidden', titleBarOverlay: { color: appearance.bar, symbolColor: appearance.ink, height: WINDOW_BUTTONS_HEIGHT },
  });
  // La consulta se crea primero: es «la ventana» para las herramientas de verificación.
  const consultation = new WebContentsView({ webPreferences });
  const bar = new WebContentsView({ webPreferences: {
    preload: path.join(__dirname, 'titlebar-preload.cjs'), partition: 'window-title-bar',
    sandbox: true, nodeIntegration: false, contextIsolation: true, webviewTag: false, webSecurity: true,
  } });
  consultation.setBackgroundColor(appearance.bg);
  bar.setBackgroundColor(appearance.bar);
  window.contentView.addChildView(consultation);
  window.contentView.addChildView(bar);
  const contents = consultation.webContents;
  const barContents = bar.webContents;
  const barFolder = pathToFileURL(__dirname + path.sep).href;
  const barUrl = `${barFolder}titlebar.html`;

  // La barra es una página local cerrada: no navega, no abre nada y no pide nada a la red.
  barContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  barContents.on('will-navigate', event => event.preventDefault());
  barContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  barContents.session.setPermissionCheckHandler(() => false);
  barContents.session.webRequest.onBeforeRequest((details, callback) => callback({ cancel: ![`${barFolder}titlebar`, `${barFolder}letras/`].some(allowed => details.url.startsWith(allowed)) }));

  const layout = () => {
    if (window.isDestroyed()) return;
    const [width, height] = window.getContentSize();
    const next = windowLayout(width, height, window.isFullScreen());
    bar.setVisible(next.bar.height > 0);
    bar.setBounds(next.bar);
    consultation.setBounds(next.consultation);
  };
  for (const event of ['resize', 'maximize', 'unmaximize', 'restore', 'show', 'enter-full-screen', 'leave-full-screen']) window.on(event, layout);
  layout();

  const menuLabels = () => (Menu.getApplicationMenu()?.items ?? []).map(item => item.label);
  const state = () => ({
    appearance, title, menus: menuLabels(), openMenu: openMenuIndex, menuBar: menuBar(),
    focused: !window.isDestroyed() && window.isFocused(), buttonsWidth: WINDOW_BUTTONS_WIDTH,
  });
  const publish = () => { if (!barContents.isDestroyed()) barContents.send('title-bar:state', state()); };

  const apply = next => {
    appearance = next;
    nativeTheme.themeSource = next.mode; // los menús emergentes acompañan al modo elegido en la consulta
    if (!window.isDestroyed()) {
      window.setBackgroundColor(next.bar);
      try { window.setTitleBarOverlay({ color: next.bar, symbolColor: next.ink, height: WINDOW_BUTTONS_HEIGHT }); }
      catch { /* Windows no admite cambiar los botones en este estado; se aplican al volver. */ }
      consultation.setBackgroundColor(next.bg);
      bar.setBackgroundColor(next.bar);
    }
    publish();
    try { writeFile(stateFile, Buffer.from(JSON.stringify(next))); }
    catch { /* La consulta vuelve a informar su tema al abrir. */ }
  };

  const openMenu = (index, x) => {
    const item = Menu.getApplicationMenu()?.items[index];
    if (!item?.submenu || window.isDestroyed() || !window.isEnabled()) return;
    // Las acciones del menú (copiar, pegar, recargar…) son para la consulta, no para la barra.
    if (!contents.isDestroyed()) contents.focus();
    openMenuIndex = index;
    publish();
    item.submenu.popup({ window, x, y: window.isFullScreen() ? 0 : TITLE_BAR_HEIGHT, callback: () => { openMenuIndex = null; publish(); } });
  };
  // Desde el teclado: la barra responde con la posición del botón y entonces se abre.
  const requestMenu = index => { if (!barContents.isDestroyed()) barContents.send('title-bar:open', index); };

  const altTap = createAltTap();
  contents.on('before-input-event', (_event, input) => {
    const tapped = altTap.input(input);
    const f10 = input.type === 'keyDown' && input.key === 'F10' && !input.control && !input.alt && !input.shift && !input.meta;
    if (tapped || f10) requestMenu(0);
  });
  contents.on('before-mouse-event', () => altTap.reset()); // Alt + clic no es un toque de Alt
  contents.on('page-title-updated', (_event, value) => {
    title = pageTitle(value);
    if (!window.isDestroyed()) window.setTitle(title);
    publish();
  });
  window.on('focus', publish);
  window.on('blur', () => { altTap.reset(); publish(); });

  const fromBar = event => isTitleBarSender(event, barContents, barUrl);
  const listeners = {
    'desktop:title-bar-ready': event => { if (fromBar(event)) publish(); },
    'desktop:title-bar-menu': (event, value) => {
      if (!fromBar(event)) return;
      const request = menuRequest(value, menuLabels().length);
      if (request) openMenu(request.index, request.x);
    },
    'desktop:title-bar-release': event => { if (fromBar(event) && !contents.isDestroyed()) contents.focus(); },
    'desktop:appearance': (event, value) => {
      if (!isConsultationSender(event)) return;
      const next = normalizeAppearance(value);
      if (next && !sameAppearance(next, appearance)) apply(next);
    },
  };
  for (const [channel, listener] of Object.entries(listeners)) ipcMain.on(channel, listener);
  window.once('closed', () => {
    for (const [channel, listener] of Object.entries(listeners)) ipcMain.removeListener(channel, listener);
    // Una ventana con vistas no cierra sus páginas por sí sola.
    for (const page of [contents, barContents]) if (!page.isDestroyed()) page.close({ waitForBeforeUnload: false });
  });

  return {
    window, contents,
    /** Carga la barra; la consulta la carga quien crea la ventana. */
    ready: barContents.loadFile(path.join(__dirname, 'titlebar.html')),
    refresh: publish, layout, openMenu, requestMenu,
    titleBar: { contents: barContents, url: barUrl, state, view: bar },
    consultationView: consultation,
  };
}

module.exports = { createConsultationWindow };
