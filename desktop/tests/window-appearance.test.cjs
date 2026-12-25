const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  TITLE_BAR_HEIGHT, WINDOW_BUTTONS_HEIGHT, DEFAULTS, contrast, normalizeAppearance, sameAppearance, loadAppearance,
  windowLayout, pageTitle, isTitleBarSender, menuRequest, createAltTap,
} = require('../window-appearance.cjs');

const night = { mode: 'dark', dark: true, bar: '#1B2C25', surface: '#202729', bg: '#14191c', ink: '#eef0e8', inkSoft: '#b2beb5', line: '#3a4843', accent: '#8db885' };

test('la barra acepta el tema que informa la consulta y normaliza los colores', () => {
  assert.deepEqual(normalizeAppearance(night), { ...night, bar: '#1b2c25' });
  assert.deepEqual(normalizeAppearance({ ...night, bar: ' #1b2c25 ' }).bar, '#1b2c25');
  assert.equal(normalizeAppearance({ ...DEFAULTS.light, mode: 'light' }).mode, 'light');
});

test('rechaza todo lo que no sea un modo conocido y colores sencillos', () => {
  for (const value of [null, 'dark', [], { ...night, mode: 'sepia' }, { ...night, dark: 'true' }, { ...night, ink: '' },
    { ...night, bar: 'red' }, { ...night, bar: 'url(https://example.test/x)' }, { ...night, line: '#12345' }, { ...night, accent: undefined }]) {
    assert.equal(normalizeAppearance(value), null);
  }
});

test('la barra nunca queda ilegible: un tema sin contraste vuelve a la paleta de fábrica', () => {
  // El defecto que motivó esta barra: fondo claro con letras claras.
  const unreadable = normalizeAppearance({ ...night, bar: '#eef0e8' });
  assert.deepEqual(unreadable, { ...DEFAULTS.dark, mode: 'dark' });
  assert.deepEqual(normalizeAppearance({ ...DEFAULTS.light, mode: 'light', inkSoft: '#e4e9de' }), { ...DEFAULTS.light, mode: 'light' });
  for (const palette of Object.values(DEFAULTS)) {
    assert.ok(contrast(palette.ink, palette.bar) >= 7);
    assert.ok(contrast(palette.inkSoft, palette.bar) >= 4.5);
  }
});

test('recuerda la última apariencia y tolera un archivo ausente o dañado', () => {
  const files = { ok: JSON.stringify(night), broken: '{', hostile: JSON.stringify({ ...night, bar: 'javascript:alert(1)' }) };
  const fileSystem = { readFileSync: file => { if (!(file in files)) throw new Error('ENOENT'); return files[file]; } };
  assert.equal(loadAppearance('ok', fileSystem).bar, '#1b2c25');
  assert.equal(loadAppearance('broken', fileSystem), null);
  assert.equal(loadAppearance('hostile', fileSystem), null);
  assert.equal(loadAppearance('missing', fileSystem), null);
  assert.ok(sameAppearance(normalizeAppearance(night), normalizeAppearance({ ...night })));
  assert.ok(!sameAppearance(normalizeAppearance(night), DEFAULTS.dark));
  assert.ok(!sameAppearance(null, DEFAULTS.dark));
});

test('la barra va arriba y la consulta ocupa el resto; en pantalla completa, todo', () => {
  assert.deepEqual(windowLayout(1440, 940), {
    bar: { x: 0, y: 0, width: 1440, height: TITLE_BAR_HEIGHT },
    consultation: { x: 0, y: TITLE_BAR_HEIGHT, width: 1440, height: 940 - TITLE_BAR_HEIGHT },
  });
  assert.deepEqual(windowLayout(2560, 1440, true), { bar: { x: 0, y: 0, width: 2560, height: 0 }, consultation: { x: 0, y: 0, width: 2560, height: 1440 } });
  assert.deepEqual(windowLayout(300, 20).consultation, { x: 0, y: 20, width: 300, height: 0 });
  assert.deepEqual(windowLayout(-5, -5).consultation, { x: 0, y: 0, width: 0, height: 0 });
});

test('los botones de Windows dejan ver la línea inferior de la barra', () => {
  assert.equal(WINDOW_BUTTONS_HEIGHT, TITLE_BAR_HEIGHT - 1);
});

test('las ventanas propias viajan completas en el instalador y no piden nada a internet', () => {
  const folder = path.resolve(__dirname, '..');
  const patterns = require('../electron-builder.cjs').files.filter(pattern => !pattern.startsWith('!'));
  const travels = file => patterns.some(pattern => pattern === file || (pattern.endsWith('/**') ? file.startsWith(pattern.slice(0, -2)) : pattern.endsWith('*') && file.startsWith(pattern.slice(0, -1))));
  for (const page of ['titlebar.html', 'password.html', 'cloud-code.html', 'cloud-wait.html', 'acerca.html']) {
    const used = [page, ...[...fs.readFileSync(path.join(folder, page), 'utf8').matchAll(/(?:href|src)="([^"]+)"/g)].map(match => match[1])];
    for (const sheet of used.filter(file => file.endsWith('.css'))) used.push(...[...fs.readFileSync(path.join(folder, sheet), 'utf8').matchAll(/url\('([^']+)'\)/g)].map(match => match[1]));
    for (const file of used) {
      assert.ok(fs.existsSync(path.join(folder, file)), `${page} usa ${file}, que no existe`);
      assert.ok(travels(file), `${file} no está en la lista del instalador`);
    }
  }
});

test('Windows registra el programa, y no un .ico suelto, como icono de la instalación', () => {
  assert.equal(require('../electron-builder.cjs').nsis.uninstallerIcon, undefined);
});

test('el título es texto corto y nunca queda vacío', () => {
  assert.equal(pageTitle('Agenda · EscuchaInterna'), 'Agenda · EscuchaInterna');
  assert.equal(pageTitle('  \n\t '), 'EscuchaInterna');
  assert.equal(pageTitle(undefined), 'EscuchaInterna');
  assert.equal(pageTitle('a'.repeat(500)).length, 120);
  assert.equal(pageTitle('Nota\u0000 de\nsesión'), 'Nota de sesión');
});

test('solo la página local de la barra puede pedir un menú, y solo uno que exista', () => {
  const mainFrame = { url: 'file:///C:/app/titlebar.html' };
  const contents = { mainFrame };
  assert.ok(isTitleBarSender({ sender: contents, senderFrame: mainFrame }, contents, 'file:///C:/app/titlebar.html'));
  assert.ok(!isTitleBarSender({ sender: {}, senderFrame: mainFrame }, contents, 'file:///C:/app/titlebar.html'));
  assert.ok(!isTitleBarSender({ sender: contents, senderFrame: { url: mainFrame.url } }, contents, 'file:///C:/app/titlebar.html'));
  assert.ok(!isTitleBarSender({ sender: contents, senderFrame: mainFrame }, contents, 'file:///C:/otra/titlebar.html'));
  assert.ok(!isTitleBarSender({ sender: undefined, senderFrame: undefined }, undefined, 'file:///C:/app/titlebar.html'));
  assert.deepEqual(menuRequest({ index: 2, x: 131.6 }, 4), { index: 2, x: 132 });
  for (const value of [null, 3, { index: 4, x: 0 }, { index: -1, x: 0 }, { index: 1.5, x: 0 }, { index: 0, x: NaN }, { index: 0, x: -1 }, { index: 0, x: 1e6 }, { index: '0', x: 0 }]) {
    assert.equal(menuRequest(value, 4), null);
  }
});

test('un toque limpio de Alt abre el menú; AltGr, Alt+tecla y Alt+Tab no', () => {
  const key = (type, name, extra = {}) => ({ type, key: name, control: false, shift: false, meta: false, isAutoRepeat: false, ...extra });
  const tap = createAltTap();
  assert.equal(tap.input(key('keyDown', 'Alt')), false);
  assert.equal(tap.input(key('keyUp', 'Alt')), true);
  // Alt + flecha (atrás) u otro atajo.
  tap.input(key('keyDown', 'Alt')); tap.input(key('keyDown', 'ArrowLeft'));
  assert.equal(tap.input(key('keyUp', 'Alt')), false);
  // AltGr en teclado español: llega como AltGraph o con Control.
  tap.input(key('keyDown', 'Control')); tap.input(key('keyDown', 'AltGraph', { control: true }));
  assert.equal(tap.input(key('keyUp', 'AltGraph')), false);
  tap.input(key('keyDown', 'Alt', { control: true }));
  assert.equal(tap.input(key('keyUp', 'Alt')), false);
  // Volver con Alt+Tab: la ventana solo ve soltar Alt.
  assert.equal(tap.input(key('keyUp', 'Alt')), false);
  // Mantener Alt pulsado no desarma ni dispara; cambiar de ventana o hacer clic lo anula.
  tap.input(key('keyDown', 'Alt')); tap.input(key('keyDown', 'Alt', { isAutoRepeat: true }));
  tap.reset();
  assert.equal(tap.input(key('keyUp', 'Alt')), false);
});

test('el programa usa la ventana con barra propia y la empaqueta completa', () => {
  const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
  const main = read('main.cjs');
  assert.match(main, /createConsultationWindow\(/);
  assert.doesNotMatch(main, /window\.webContents|window\.loadURL\(/, 'la consulta es `contents`; la ventana ya no tiene página propia');
  // Los rótulos del menú salen del diccionario nativo, en el idioma del programa.
  for (const key of ['file', 'edit', 'view', 'help']) assert.match(main, new RegExp(`label: menu\\.${key}\\b`));
  const { TEXTS } = require('../texts.cjs');
  assert.deepEqual(['file', 'edit', 'view', 'help'].map(key => TEXTS.es.menu[key]), ['Archivo', 'Edición', 'Vista', 'Ayuda']);
  assert.deepEqual(['file', 'edit', 'view', 'help'].map(key => TEXTS.en.menu[key]), ['File', 'Edit', 'View', 'Help']);
  // Los atajos de edición los resuelve Chromium en el campo activo (también en el diálogo de contraseña).
  assert.match(main, /registerAccelerator: false/);
  const shell = read('window-chrome.cjs');
  assert.match(shell, /titleBarStyle: 'hidden'/);
  assert.match(shell, /partition: 'window-title-bar'/);
  assert.match(shell, /sandbox: true, nodeIntegration: false, contextIsolation: true/);
  const html = read('titlebar.html');
  assert.match(html, /default-src 'none'; style-src 'self'; script-src 'self'/);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)|\son[a-z]+=|style=/, 'sin código ni estilos en línea');
  assert.match(read('titlebar.css'), /-webkit-app-region: drag/);
  assert.match(read('preload.cjs'), /desktop:appearance/);
  const builder = require('../electron-builder.cjs');
  for (const file of ['window-appearance.cjs', 'window-chrome.cjs', 'texts.cjs', 'titlebar*']) assert.ok(builder.files.includes(file), file);
});
