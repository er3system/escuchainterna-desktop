/** Verifica el servidor de escritorio con cuentas ficticias y datos aislados. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import runtime from '../desktop/runtime.cjs';
import consentFolder from '../desktop/consent-folder.cjs';
import { englishTour, newInstallationTour, reopenedTour } from './desktop-e2e-tour.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buildRoot = path.join(root, '.desktop-build');
fs.mkdirSync(buildRoot, { recursive: true });
const evidence = fs.mkdtempSync(path.join(buildRoot, 'e2e-'));
const workspace = path.join(evidence, 'workspace');
fs.mkdirSync(workspace);
const catalogs = path.join(evidence, 'catalogos');
fs.mkdirSync(path.join(catalogs, 'biblioteca', 'Clínica'), { recursive: true });
for (let i = 1; i <= 38; i++) fs.writeFileSync(path.join(catalogs, 'biblioteca', 'Clínica', `Lectura de prueba ${String(i).padStart(2, '0')}.txt`), 'Contenido ficticio de biblioteca, disponible sin red.');
fs.mkdirSync(path.join(catalogs, 'data', 'publicaciones'), { recursive: true });
fs.mkdirSync(path.join(catalogs, 'data', 'publicaciones-src', 'html'), { recursive: true });
fs.writeFileSync(path.join(catalogs, 'data', 'publicaciones-src', 'html', 'publicacion-prueba.html'), '<main class="content"><h1>Lectura de la colección</h1><p>Contenido editorial ficticio sin conexión.</p></main>');
fs.writeFileSync(path.join(catalogs, 'data', 'publicaciones', 'manifest.json'), JSON.stringify([{ id: 'publicacion-prueba', title: 'Publicación original de prueba', summary: 'Material ficticio.', category: 'Temas clínicos', kind: 'tema', country: '', htmlPath: 'data/publicaciones-src/html/publicacion-prueba.html', pdfPath: '', sources: [] }]));
const options = {
  receptionDeviceId: randomUUID(),
  // El mismo Node que usa el programa instalado, no el de quien ejecuta la prueba.
  node: createRequire(import.meta.url)('electron'),
  resources: path.join(buildRoot, 'resources'), workspace,
  secrets: { SESSION_SECRET: randomBytes(32).toString('hex'), DATA_ENCRYPTION_KEY: randomBytes(32).toString('hex') },
};
let server, browser;
const errors = [];

const PASSWORD = 'PruebaLocal2026!';
// Playwright arranca en inglés: el programa toma el idioma inicial de Windows, así que las
// comprobaciones en español necesitan un Windows en español.
const SPANISH = { locale: 'es-ES' };
const watch = page => page.on('pageerror', error => errors.push({ page: new URL(page.url()).pathname, message: error.message }));

/** Crea una cuenta. Una consulta nueva aterriza en el recorrido de bienvenida. */
async function register(context, name, email) {
  const page = await context.newPage();
  watch(page);
  await page.goto(`${server.origin}/registro`, { waitUntil: 'networkidle' });
  // La copia en Drive ya no se elige al crear la cuenta: la guía el recorrido.
  assert.equal(await page.locator('input[name="synchronization"]').count(), 0);
  await page.locator('#registro-nombre').fill(name);
  await page.locator('#registro-email').fill(email);
  await page.locator('#registro-password').fill(PASSWORD);
  await page.locator('input[name="terminos"]').check();
  await page.getByRole('button', { name: 'Crear cuenta y empezar' }).click();
  await page.waitForURL('**/bienvenida', { timeout: 30000 });
  return page;
}

try {
  server = await runtime.startServer(options);
  try { browser = await chromium.launch({ headless: true }); }
  catch { browser = await chromium.launch({ headless: true, channel: 'msedge' }); }
  const firstContext = await browser.newContext({ ...SPANISH, viewport: { width: 1440, height: 940 } });
  // Una instalación sin cuentas lo dice en el acceso, en vez de «correo o contraseña incorrectos».
  const emptyLogin = await firstContext.newPage();
  await emptyLogin.goto(`${server.origin}/login`, { waitUntil: 'networkidle' });
  await emptyLogin.locator('[data-empty-installation]').getByText('Esta instalación todavía no tiene cuentas.').waitFor();
  await emptyLogin.locator('[data-empty-installation]').getByRole('link', { name: 'crea tu cuenta' }).waitFor();
  await emptyLogin.close();
  const database = path.join(workspace, 'escuchainterna.db');
  const first = await register(firstContext, 'Profesional de prueba', 'primero@desktop.example.test');
  // Instalación nueva: el recorrido de bienvenida se abre solo, se maneja con el teclado y se puede saltar.
  await newInstallationTour({ page: first, origin: server.origin, evidence, database, email: 'primero@desktop.example.test' });
  await first.goto(server.origin, { waitUntil: 'networkidle' });
  assert.match(first.url(), /\/onboarding$/);
  const setupDb = new DatabaseSync(database);
  setupDb.prepare("UPDATE practitioner_profile SET onboarding_completed = 1 WHERE user_id = (SELECT id FROM users WHERE email = ?)").run('primero@desktop.example.test');
  // Como una consulta configurada antes de que existiera el recorrido: sin constancia de haberlo visto.
  setupDb.prepare("DELETE FROM user_preferences WHERE key = 'desktop_walkthrough'").run();
  setupDb.close();
  await first.goto(server.origin, { waitUntil: 'networkidle' });
  assert.match(first.url(), /\/inicio$/);
  const dailyActions = first.getByRole('navigation', { name: 'Acciones de tu consulta', exact: true });
  assert.equal(await dailyActions.getByRole('link').count(), 3);
  assert.equal(await first.getByRole('button', { name: 'Abrir asistente IA', exact: true }).count(), 0);
  const firstSteps = first.locator('details').filter({ has: first.locator('summary').filter({ hasText: 'Primeros pasos' }) });
  assert.equal(await firstSteps.evaluate(element => element.open), false);
  // Menú del programa de PC (docs/desktop-simple.md): cinco secciones, Ajustes y Ayuda al pie,
  // y ningún botón. Lo que necesita internet no aparece hasta conectarlo.
  const menu = first.locator('#workspace-menu');
  assert.deepEqual(await menu.getByRole('navigation', { name: 'Secciones', exact: true }).getByRole('link').allInnerTexts(), ['Hoy', 'Agenda', 'Pacientes', 'Cobros', 'Biblioteca']);
  assert.deepEqual(await menu.getByRole('navigation', { name: 'Ajustes y ayuda', exact: true }).getByRole('link').allInnerTexts(), ['Ajustes', 'Ayuda']);
  assert.equal(await menu.getByRole('button').count(), 0);
  await menu.getByRole('link', { name: 'Cobros', exact: true }).click();
  await first.waitForURL('**/pagos');
  await first.getByRole('heading', { name: 'Cobros', exact: true }).waitFor();
  // Sin panel de plataforma: /admin vuelve a Hoy.
  await first.goto(`${server.origin}/admin`, { waitUntil: 'networkidle' });
  assert.match(first.url(), /\/inicio$/);
  // Ajustes: tres bloques; nada de equipos ni de suscripción, y los recordatorios esperan al correo.
  await menu.getByRole('link', { name: 'Ajustes', exact: true }).click();
  await first.waitForURL('**/configuracion');
  await first.getByRole('heading', { name: 'Ajustes', exact: true }).waitFor();
  for (const block of ['Tu consulta', 'Este programa', 'Conexiones']) await first.getByRole('heading', { name: block, exact: true }).waitFor();
  assert.equal(await first.getByRole('main').getByRole('link', { name: /Asistentes|suscripción|Recordatorios/ }).count(), 0);
  assert.equal(await first.getByRole('main').getByText('Sin conectar', { exact: true }).count(), 3);
  await first.getByRole('button', { name: 'Cerrar sesión', exact: true }).waitFor();
  await first.screenshot({ path: path.join(evidence, 'ajustes.png'), fullPage: true });
  // La agenda no ofrece liga pública ni la ficha del perfil una página de reservas.
  await first.goto(`${server.origin}/agenda/configuracion`, { waitUntil: 'networkidle' });
  assert.equal((await first.getByRole('main').innerText()).includes('/reservar/'), false);
  await first.goto(`${server.origin}/configuracion/perfil`, { waitUntil: 'networkidle' });
  assert.equal(await first.getByRole('heading', { name: 'Liga pública de reservas', exact: true }).count(), 0);
  await first.goto(`${server.origin}/ayuda`, { waitUntil: 'networkidle' });
  await first.getByRole('heading', { name: 'Guía de uso en PC', exact: true }).waitFor();
  await first.getByRole('heading', { name: 'Crear un respaldo', exact: true }).waitFor();
  assert.ok(!(await first.getByRole('main').innerText()).includes('pacientes agenden solos'));
  await first.screenshot({ path: path.join(evidence, 'guia-pc.png'), fullPage: true });
  // El recorrido vuelve a abrirse desde Ayuda y, dentro del programa, crea la carpeta y guarda la primera copia.
  await reopenedTour({ context: firstContext, origin: server.origin, evidence, database, email: 'primero@desktop.example.test', watch });
  // Con Windows en inglés, todo el camino de una instalación nueva está en inglés.
  await englishTour({ browser, origin: server.origin, evidence, database, email: 'english@desktop.example.test', password: PASSWORD, watch });
  await first.goto(`${server.origin}/ayuda/mensajes`, { waitUntil: 'networkidle' });
  await first.getByRole('heading', { name: 'Recordatorios y conexión', exact: true }).waitFor();
  await first.getByText('El programa no ejecuta recordatorios cuando está cerrado.', { exact: false }).waitFor();
  await first.goto(`${server.origin}/inicio`, { waitUntil: 'networkidle' });
  // Los dibujos que pide el CSS viajan dentro del programa: hasta la 0.10.0 el instalador salía sin ellos.
  const artwork = [...new Set([...fs.readFileSync(path.join(root, 'src', 'app', 'globals.css'), 'utf8').matchAll(/url\('(\/[^']+)'\)/g)].map(match => match[1]))];
  assert.ok(artwork.length >= 4);
  // Sin sesión, porque la portada también los usa.
  const visitor = await browser.newContext(SPANISH);
  for (const file of artwork) {
    const image = await visitor.request.get(`${server.origin}${file}`);
    assert.equal(image.status(), 200, `Falta ${file} en el programa`);
    assert.equal(image.headers()['content-type'], 'image/webp', `${file} no es un dibujo`);
  }
  await visitor.close();
  await first.screenshot({ path: path.join(evidence, 'inicio-diario.png'), fullPage: true });
  await first.goto(`${server.origin}/configuracion/integraciones`, { waitUntil: 'networkidle' });
  await first.getByRole('heading', { name: 'Conexiones', exact: true }).waitFor();
  assert.equal(await first.getByRole('button', { name: 'Conectar con mi propia clave', exact: true }).count(), 3);
  await first.getByRole('link', { name: 'Conectar Google Calendar', exact: false }).click();
  await first.waitForURL('**/configuracion/google-calendar');
  await first.getByRole('heading', { name: 'Google Calendar', exact: true }).waitFor();
  await first.getByText('Aún no hay nada conectado.', { exact: false }).waitFor();
  // Forma sencilla: solo se admite la dirección iCal de Google; otra se rechaza sin salir a la red.
  await first.locator('#calendar-feed-address').fill('https://example.test/calendario.ics');
  await first.getByRole('button', { name: 'Comprobar y guardar', exact: true }).click();
  await first.getByRole('status').filter({ hasText: 'dirección secreta en formato iCal' }).waitFor();
  assert.equal(await first.getByRole('link', { name: 'Descargar mi agenda (.ics)', exact: false }).getAttribute('href'), '/api/calendario/exportar');
  const exported = await firstContext.request.get(`${server.origin}/api/calendario/exportar`);
  assert.equal(exported.status(), 200);
  assert.match(exported.headers()['content-type'], /^text\/calendar/);
  assert.match(exported.headers()['content-disposition'], /attachment; filename="escuchainterna-agenda\.ics"/);
  assert.match(await exported.text(), /^BEGIN:VCALENDAR\r\n/);
  // La sincronización de fondo solo acepta la petición del propio programa (cabecera y origen).
  const foreignSync = await firstContext.request.post(`${server.origin}/api/calendario/sincronizar`);
  assert.equal(foreignSync.status(), 403);
  const ownSync = await first.evaluate(async () => {
    const response = await fetch('/api/calendario/sincronizar?forzar=1', { method: 'POST', headers: { 'x-escucha-calendar-sync': '1' } });
    return { status: response.status, body: await response.json() };
  });
  assert.equal(ownSync.status, 200);
  assert.equal(ownSync.body.googleConnected, false);
  assert.equal(ownSync.body.feedConnected, false);
  assert.equal('busy' in ownSync.body, false);
  // Cuenta de Google: el asistente abre Google solo; esta prueba no llega a contactarlo.
  await firstContext.route(/^https:\/\/accounts\.google\.com\//, route => route.abort());
  await first.getByText('Escribir los datos a mano', { exact: true }).click();
  await first.locator('#calendar-client').fill('clave-api-no-valida');
  await first.locator('input[name="authorized"]').check();
  await first.getByRole('button', { name: 'Continuar con Google', exact: true }).click();
  await first.getByRole('status').filter({ hasText: 'cliente OAuth' }).waitFor();
  await first.locator('#calendar-client').fill('12345678-e2e-fixture.apps.googleusercontent.com');
  await first.locator('#calendar-secret').fill('e2e-secret-not-in-response');
  await first.locator('input[name="authorized"]').check();
  await first.getByRole('button', { name: 'Continuar con Google', exact: true }).click();
  const googleLink = first.getByRole('link', { name: 'Abrir Google', exact: false });
  await googleLink.waitFor();
  const authorization = new URL(await googleLink.getAttribute('href'));
  assert.equal(authorization.origin, 'https://accounts.google.com');
  assert.equal(authorization.searchParams.get('redirect_uri'), `${server.origin}/api/desktop/google-calendar/callback`);
  assert.equal(authorization.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(await first.locator('#calendar-secret').inputValue(), '');
  assert.equal((await first.content()).includes('e2e-secret-not-in-response'), false);
  const callbackContext = await browser.newContext(SPANISH);
  const wrongHost = await callbackContext.request.get(`${server.origin}/api/desktop/google-calendar/callback?error=access_denied&state=${authorization.searchParams.get('state')}`, { headers: { Host: '127.0.0.1:1' } });
  assert.equal(wrongHost.status(), 400);
  assert.match(await wrongHost.text(), /no corresponde a esta instalación/);
  const denied = await callbackContext.request.get(`${server.origin}/api/desktop/google-calendar/callback?error=access_denied&state=${authorization.searchParams.get('state')}`);
  assert.equal(denied.status(), 400);
  assert.match(await denied.text(), /Cancelaste la autorización/);
  assert.equal(denied.headers()['cache-control'], 'no-store');
  const replay = await callbackContext.request.get(`${server.origin}/api/desktop/google-calendar/callback?error=access_denied&state=${authorization.searchParams.get('state')}`);
  assert.match(await replay.text(), /expiró o ya se usó/);
  await callbackContext.close();
  await first.reload({ waitUntil: 'networkidle' });
  await first.screenshot({ path: path.join(evidence, 'google-calendar.png'), fullPage: true });
  await first.goto(`${server.origin}/agenda`, { waitUntil: 'networkidle' });
  assert.equal(await first.getByRole('link', { name: 'Conectar', exact: true }).getAttribute('href'), '/configuracion/google-calendar');
  await first.goto(`${server.origin}/configuracion/integraciones`, { waitUntil: 'networkidle' });
  const resendSection = first.locator('section').filter({ has: first.getByRole('heading', { name: 'Correo · Resend', exact: true }) });
  await resendSection.getByRole('button', { name: 'Conectar con mi propia clave', exact: true }).click();
  const fixtureKey = 're_e2e_fake_key_1234567890';
  await first.locator('#resend-key').fill(fixtureKey);
  await first.locator('#resend-sender').fill('consulta@example.test');
  await resendSection.locator('input[name="authorized"]').check();
  await resendSection.getByRole('button', { name: 'Guardar y habilitar' }).click();
  await resendSection.getByText('Configuración guardada.', { exact: false }).waitFor();
  await first.waitForFunction(() => document.querySelector('#resend-key')?.value === '');
  assert.ok(!(await first.content()).includes(fixtureKey), 'No se serializa la clave en HTML');
  const credentialDb = new DatabaseSync(path.join(workspace, 'escuchainterna.db'), { readOnly: true });
  const credential = credentialDb.prepare("SELECT config_json FROM integration_connections WHERE provider = 'resend'").get();
  assert.match(credential.config_json, /^enc:cfg:v1:/);
  assert.ok(!credential.config_json.includes(fixtureKey));
  credentialDb.close();
  await first.screenshot({ path: path.join(evidence, 'conexiones.png'), fullPage: true });
  // Con el correo conectado, Ajustes ofrece los recordatorios.
  await first.goto(`${server.origin}/configuracion`, { waitUntil: 'networkidle' });
  await first.getByRole('main').getByRole('link', { name: /Recordatorios por correo/ }).waitFor();
  await first.getByRole('main').locator('li').filter({ hasText: 'Correo' }).getByText('Conectado', { exact: true }).waitFor();
  await first.goto(`${server.origin}/configuracion/apariencia`, { waitUntil: 'networkidle' });
  await first.getByRole('heading', { name: 'Apariencia', exact: true }).waitFor();
  const contrast = (a, b) => {
    const luminance = hex => {
      let value = hex.replace('#', '');
      if (value.length === 3) value = [...value].map(character => character + character).join('');
      assert.match(value, /^[a-f0-9]{6}$/i, `Color válido: ${hex}`);
      const rgb = value.match(/../g).map(value => parseInt(value, 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
      return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
    };
    const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  // Colores del programa de PC (docs/desktop-simple.md): no se ofrecen tres verdes casi iguales y cada
  // sección tiene su color; el menú y la pantalla abierta lo comparten.
  assert.equal(await first.getByRole('button', { name: /^(Salvia|Jardín)/ }).count(), 0);
  assert.equal(await first.locator('html').getAttribute('data-edition'), 'pc');
  const sectionColors = await first.evaluate(() => [...document.querySelectorAll('#workspace-menu nav[aria-label="Secciones"] a')].map(link => getComputedStyle(link).getPropertyValue('--section').trim()));
  assert.equal(sectionColors.length, 5);
  assert.equal(new Set(sectionColors).size, 5, 'Cada sección tiene un color distinto');
  const settingsColor = await first.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--section').trim());
  assert.equal(sectionColors.includes(settingsColor), false, 'Ajustes no usa el color de una sección de trabajo');
  for (const mode of ['Día', 'Noche']) {
    await first.getByRole('button', { name: mode, exact: true }).click();
    for (const palette of [{ name: 'Bosque', id: 'bosque' }, { name: 'Océano', id: 'oceano' }, { name: 'Lavanda', id: 'lavanda' }, { name: 'Terracota', id: 'terracota' }]) {
      await first.getByRole('button', { name: new RegExp('^' + palette.name) }).click();
      await first.waitForFunction(id => document.documentElement.dataset.palette === id, palette.id);
      const colors = await first.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        return { primary: style.getPropertyValue('--color-primary').trim(), ink: style.getPropertyValue('--color-ink').trim(), surface: style.getPropertyValue('--color-surface').trim(), soft: style.getPropertyValue('--color-ink-soft').trim(), sidebar: style.getPropertyValue('--ei-sidebar').trim(), accent: style.getPropertyValue('--color-accent-strong').trim() };
      });
      assert.ok(contrast(colors.primary, '#ffffff') >= 4.5, `${palette.name} ${mode}: acción legible`);
      assert.ok(contrast(colors.ink, colors.surface) >= 4.5, `${palette.name} ${mode}: texto legible`);
      assert.ok(contrast(colors.soft, colors.surface) >= 4.5, `${palette.name} ${mode}: texto secundario legible`);
      assert.ok(contrast(colors.soft, colors.sidebar) >= 4.5, `${palette.name} ${mode}: navegación legible`);
      assert.ok(contrast(colors.ink, colors.sidebar) >= 4.5, `${palette.name} ${mode}: menú legible`);
      assert.notEqual(colors.surface, colors.sidebar, 'Menú y tarjetas tienen superficies distintas');
      // El icono de cada sección se distingue sobre el menú (3:1, lo que pide un elemento gráfico).
      const icons = await first.evaluate(() => {
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1; const context = canvas.getContext('2d', { willReadFrequently: true });
        const hex = color => { context.clearRect(0, 0, 1, 1); context.fillStyle = color; context.fillRect(0, 0, 1, 1); return '#' + [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map(value => value.toString(16).padStart(2, '0')).join(''); };
        return [...document.querySelectorAll('#workspace-menu a .ei-nav-icon')].map(icon => hex(getComputedStyle(icon).color));
      });
      assert.ok(icons.length >= 7);
      for (const icon of icons) assert.ok(contrast(icon, colors.sidebar) >= 3, `${palette.name} ${mode}: icono de sección visible (${icon} sobre ${colors.sidebar})`);
    }
  }
  await first.reload({ waitUntil: 'networkidle' });
  assert.equal(await first.locator('html').getAttribute('data-palette'), 'terracota');
  assert.match(await first.locator('html').getAttribute('class'), /dark/);
  await first.getByRole('button', { name: 'Automático', exact: true }).click();
  await first.emulateMedia({ colorScheme: 'light' });
  await first.waitForFunction(() => !document.documentElement.classList.contains('dark'));
  await first.emulateMedia({ colorScheme: 'dark' });
  await first.waitForFunction(() => document.documentElement.classList.contains('dark'));
  await first.getByRole('switch', { name: 'Movimiento suave' }).click();
  await first.waitForFunction(() => document.documentElement.dataset.motion === 'reduced');
  assert.equal(await first.getByRole('switch', { name: 'Movimiento suave' }).getAttribute('aria-checked'), 'false');
  await first.screenshot({ path: path.join(evidence, 'apariencia-noche.png'), fullPage: true });
  await first.getByRole('button', { name: 'Día', exact: true }).click();
  await first.getByRole('button', { name: /^Bosque/ }).click();
  await first.screenshot({ path: path.join(evidence, 'apariencia-dia.png'), fullPage: true });
  // El buscador de secciones ya no ocupa sitio en el menú: queda el atajo Ctrl+K.
  assert.equal(await first.getByRole('button', { name: 'Ir a una sección', exact: false }).count(), 0);
  await first.keyboard.press('Control+k');
  const navigation = first.getByRole('dialog', { name: 'Ir a una sección', exact: true });
  await navigation.waitFor();
  await navigation.getByRole('searchbox', { name: 'Buscar sección' }).fill('sincroni');
  assert.equal(await navigation.getByRole('link').count(), 1);
  await first.keyboard.press('Escape');
  await navigation.waitFor({ state: 'hidden' });
  await first.keyboard.press('Control+k');
  await navigation.waitFor();
  await navigation.getByRole('searchbox').fill('biblioteca');
  await navigation.getByRole('link', { name: /Biblioteca/ }).click();
  await first.waitForURL('**/biblioteca');
  await first.getByRole('link', { name: 'Publicación original de prueba', exact: true }).click();
  await first.getByText('Contenido editorial ficticio sin conexión.', { exact: true }).waitFor();
  await first.goto(`${server.origin}/biblioteca/libros`, { waitUntil: 'networkidle' });
  await first.getByText('38 archivos · Página 1 de 2', { exact: true }).waitFor();
  await first.getByRole('link', { name: 'Siguiente', exact: true }).click();
  await first.getByText('38 archivos · Página 2 de 2', { exact: true }).waitFor();
  await first.goto(`${server.origin}/biblioteca/libros?pagina=999&categoria=${encodeURIComponent('Clínica')}`, { waitUntil: 'networkidle' });
  await first.waitForURL(url => url.searchParams.get('pagina') === '2');
  assert.equal(new URL(first.url()).searchParams.get('pagina'), '2');
  assert.equal(new URL(first.url()).searchParams.get('categoria'), 'Clínica');
  await first.getByRole('link', { name: /Lectura de prueba 38/ }).click();
  await first.getByRole('link', { name: 'Volver a tus libros', exact: true }).click();
  await first.getByText('38 archivos · Página 2 de 2', { exact: true }).waitFor();
  await first.getByRole('searchbox').fill('prueba 38');
  await first.getByRole('button', { name: 'Buscar libros', exact: true }).click();
  await first.getByText('1 archivo · Página 1 de 1', { exact: true }).waitFor();
  await first.getByRole('link', { name: /Lectura de prueba 38/ }).click();
  const bookFile = await first.locator('iframe').getAttribute('src');
  assert.ok(bookFile);
  const fileResponse = await first.context().request.get(`${server.origin}${bookFile}`);
  assert.equal(fileResponse.status(), 200);
  assert.equal(fileResponse.headers()['x-frame-options'], 'SAMEORIGIN');
  assert.match(fileResponse.headers()['content-security-policy'], /frame-ancestors 'self'/);
  await first.frameLocator('iframe').getByText('Contenido ficticio de biblioteca, disponible sin red.').waitFor();
  await first.screenshot({ path: path.join(evidence, 'libro-local.png'), fullPage: true });
  await first.getByRole('link', { name: 'Volver a tus libros', exact: true }).click();
  await first.getByText('1 archivo · Página 1 de 1', { exact: true }).waitFor();
  assert.equal(await first.getByRole('searchbox').inputValue(), 'prueba 38');
  assert.equal(await first.locator('select[name="categoria"]').inputValue(), 'Clínica');
  await first.goto(`${server.origin}/biblioteca/libros`, { waitUntil: 'networkidle' });
  await first.screenshot({ path: path.join(evidence, 'catalogo-local.png'), fullPage: true });
  await first.setViewportSize({ width: 390, height: 844 });
  await first.waitForFunction(() => document.querySelector('#workspace-menu')?.inert === true);
  await first.keyboard.press('Control+k');
  await navigation.waitFor();
  await navigation.getByRole('searchbox').fill('nuevo paciente');
  await navigation.getByRole('link', { name: /Nuevo paciente/ }).click();
  await first.waitForURL('**/pacientes/nuevo');
  await first.getByRole('heading', { name: 'Nuevo paciente', exact: true }).waitFor();
  await first.getByRole('button', { name: 'Abrir menú', exact: true }).click();
  await first.getByRole('button', { name: 'Cerrar menú', exact: true }).waitFor();
  await first.keyboard.press('Escape');
  await first.waitForFunction(() => document.querySelector('#workspace-menu')?.inert === true);
  assert.equal(await first.getByRole('button', { name: 'Abrir menú', exact: true }).evaluate(element => element === document.activeElement), true);
  await first.setViewportSize({ width: 1440, height: 940 });
  await first.goto(`${server.origin}/configuracion/sincronizacion`, { waitUntil: 'networkidle' });
  await first.getByRole('heading', { name: 'Respaldo y sincronización', exact: true }).waitFor();
  await first.getByText('Abre esta pantalla desde el programa de Windows instalado.', { exact: false }).waitFor();
  await first.goto(`${server.origin}/pacientes/nuevo`, { waitUntil: 'networkidle' });
  await first.locator('#nombre').fill('Paciente ficticio del smoke');
  await first.locator('#motivo_consulta').fill('Texto ficticio para comprobar el cifrado');
  await first.getByRole('button', { name: 'Crear paciente', exact: true }).click();
  await first.waitForURL('**/pacientes?creado=*');
  await first.getByRole('link', { name: 'Paciente ficticio del smoke', exact: true }).waitFor();
  // Menos botones (fase 2): «Nuevo paciente» a la vista; importar, exportar y el correo a varios, en «⋯».
  assert.equal(await first.getByRole('main').getByRole('link', { name: /Importar|Exportar/ }).count(), 0);
  assert.equal(await first.getByRole('main').getByRole('button', { name: 'Archivar', exact: true }).count(), 0);
  await first.getByRole('button', { name: 'Más acciones de pacientes', exact: true }).click();
  assert.deepEqual(await first.getByRole('menu').getByRole('menuitem').allInnerTexts(), ['Importar pacientes (CSV)', 'Exportar la lista (CSV)', 'Correo a varios pacientes']);
  await first.keyboard.press('Escape');
  assert.equal(await first.getByRole('menu').count(), 0);
  // Acciones por paciente: «⋯» en su fila; eliminar exige escribir el nombre, pasa por la papelera y se deshace.
  await first.getByRole('button', { name: 'Acciones de Paciente ficticio del smoke', exact: true }).click();
  assert.deepEqual(await first.getByRole('menu').getByRole('menuitem').allInnerTexts(), ['Abrir ficha', 'Editar datos', 'Agendar cita', 'Archivar', 'Eliminar…']);
  await first.getByRole('menuitem', { name: 'Eliminar…', exact: true }).click();
  const removal = first.getByRole('dialog');
  await removal.getByText('Esto es lo que se elimina', { exact: true }).waitFor();
  assert.equal(await removal.getByRole('button', { name: 'Mover a la papelera', exact: true }).isDisabled(), true);
  await removal.getByRole('textbox', { name: 'Nombre del paciente que vas a eliminar', exact: true }).fill('Paciente ficticio del smoke');
  await removal.getByRole('button', { name: 'Mover a la papelera', exact: true }).click();
  await first.getByRole('link', { name: 'Paciente ficticio del smoke', exact: true }).waitFor({ state: 'detached' });
  const trash = new DatabaseSync(path.join(workspace, 'escuchainterna.db'), { readOnly: true });
  assert.match(trash.prepare('SELECT snapshot FROM deleted_patients').get().snapshot, /^enc:v1:/);
  trash.close();
  await first.getByRole('button', { name: 'Más acciones de pacientes', exact: true }).click();
  assert.equal(await first.getByRole('menuitem', { name: 'Papelera (1)', exact: true }).count(), 1);
  await first.keyboard.press('Escape');
  await first.getByRole('button', { name: 'Deshacer', exact: true }).click();
  await first.getByRole('link', { name: 'Paciente ficticio del smoke', exact: true }).waitFor();
  await first.screenshot({ path: path.join(evidence, 'pacientes.png'), fullPage: true });
  let db = new DatabaseSync(path.join(workspace, 'escuchainterna.db'), { readOnly: true });
  const patient = db.prepare('SELECT id, owner_user_id, consultation_reason FROM patients').get();
  assert.ok(patient);
  assert.match(patient.consultation_reason, /^enc:v1:/);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM subscriptions').get().n, 0);
  db.close();
  // Recepción en una carpeta de prueba. El puente simulado pertenece solo a este navegador E2E.
  const receiptFolder = path.join(evidence, 'drive-consents'); fs.mkdirSync(receiptFolder);
  const selectionProof = consentFolder.signConsentFolderSelection(receiptFolder, patient.owner_user_id, options.secrets.SESSION_SECRET, options.receptionDeviceId);
  await first.addInitScript(proof => { window.escuchaDesktop = { chooseConsentFolder: async () => proof }; }, selectionProof);
  await first.goto(`${server.origin}/consentimientos`, { waitUntil: 'networkidle' });
  const scriptDownload = await first.context().request.get(`${server.origin}/google-consent-reception.gs.txt`);
  assert.equal(scriptDownload.status(), 200); assert.match(await scriptDownload.text(), /function recibirConsentimiento/);
  await first.getByRole('button', { name: 'Conectar carpeta', exact: true }).click();
  await first.getByRole('status').filter({ hasText: '30 segundos' }).waitFor();
  // Correo a varios pacientes: con el correo conectado aparece el redactor, y nada ofrece una liga de reservas.
  await first.goto(`${server.origin}/marketing`, { waitUntil: 'networkidle' });
  await first.getByRole('heading', { name: 'Correo a pacientes', exact: true }).waitFor();
  await first.getByText('¿Qué es esto y cómo funciona?', { exact: true }).waitFor();
  await first.getByRole('heading', { name: 'Escribir un correo', exact: false }).waitFor();
  await first.getByRole('button', { name: 'Reconexión', exact: true }).click();
  assert.match(await first.getByRole('textbox', { name: 'Mensaje', exact: true }).inputValue(), /escríbeme y buscamos un horario/);
  assert.equal((await first.getByRole('main').innerText()).includes('liga_agenda'), false);
  assert.equal((await first.getByRole('textbox', { name: 'Mensaje', exact: true }).inputValue()).includes('liga_agenda'), false);
  // Se abre desde Pacientes, así que ilumina esa sección y toma su color.
  assert.equal(await first.locator('#workspace-menu a[aria-current="page"]').innerText(), 'Pacientes');
  const patientsColor = await first.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--section').trim());
  await first.screenshot({ path: path.join(evidence, 'correo-a-pacientes.png'), fullPage: true });
  // Cobros: sin sesiones todavía, pero ya con el color de su sección.
  await first.goto(`${server.origin}/pagos`, { waitUntil: 'networkidle' });
  const paymentsColor = await first.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--section').trim());
  await first.goto(`${server.origin}/pacientes/${patient.id}`, { waitUntil: 'networkidle' });
  assert.notEqual(paymentsColor, patientsColor);
  assert.equal(await first.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--section').trim()), patientsColor);
  // Ficha del paciente (fase 2): cuatro pestañas y lo de uso ocasional en «Más».
  const recordTabs = first.getByRole('navigation', { name: 'Ficha del paciente', exact: true });
  assert.deepEqual(await recordTabs.getByRole('link').allInnerTexts(), ['Resumen', 'Historia y sesiones', 'Documentos', 'Cobros']);
  await recordTabs.getByRole('button', { name: 'Más', exact: true }).click();
  assert.deepEqual(await first.getByRole('menu').getByRole('menuitem').allInnerTexts(), ['Diagnóstico', 'Cuestionarios', 'Mapa familiar', 'Pareja y familia', 'Correos enviados', 'Ajustes del paciente']);
  await first.keyboard.press('Escape');
  // Sin clave personal de IA no se ofrece nada que se presente como «IA».
  assert.equal(await first.getByRole('button', { name: 'Generar briefing', exact: true }).count(), 0);
  assert.equal((await first.getByRole('main').innerText()).includes('Briefing'), false);
  assert.equal(await first.getByRole('button', { name: 'Enviar al paciente', exact: true }).count(), 0);
  await first.getByRole('button', { name: 'Preparar recepción', exact: true }).click();
  const code = await first.locator('code').filter({ hasText: /^[a-f0-9-]{36}$/ }).innerText();
  const content = 'BT /F1 14 Tf 40 240 Td (Consentimiento ficticio firmado) Tj ET';
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 300] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>', `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let pdf = '%PDF-1.4\n'; const offsets = [];
  for (const [index, object] of objects.entries()) { offsets.push(Buffer.byteLength(pdf)); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; }
  const start = Buffer.byteLength(pdf);
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map(offset => String(offset).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  const receiptBytes = Buffer.from(pdf);
  const receiptFilename = `${code}__consentimiento-ficticio.pdf`;
  fs.writeFileSync(path.join(receiptFolder, receiptFilename), receiptBytes);
  await first.goto(`${server.origin}/consentimientos`, { waitUntil: 'networkidle' });
  await first.getByRole('button', { name: 'Revisar ahora', exact: true }).click();
  await first.goto(`${server.origin}/agenda`, { waitUntil: 'networkidle' });
  await first.getByRole('link', { name: /1 consentimiento recibido pendiente/ }).waitFor({ timeout: 45000 });
  await first.getByRole('link', { name: /1 consentimiento recibido pendiente/ }).click();
  await first.getByRole('heading', { name: 'Pendientes de revisión (1)', exact: true }).waitFor();
  assert.equal(await first.getByLabel(`Paciente para ${receiptFilename}`).inputValue(), patient.id);
  const viewerUrl = await first.getByRole('link', { name: 'Abrir documento', exact: true }).getAttribute('href');
  const documentUrl = viewerUrl.replace('/consentimientos/','/api/consentimientos/');
  const receiptResponse = await first.context().request.get(`${server.origin}${documentUrl}`);
  assert.equal(receiptResponse.status(), 200); assert.deepEqual(await receiptResponse.body(), receiptBytes);
  assert.equal(receiptResponse.headers()['cache-control'], 'private, no-store');
  await first.screenshot({ path: path.join(evidence,'consentimientos-recibidos.png'), fullPage:true });
  await first.getByRole('link', { name: 'Abrir documento', exact: true }).click();
  await first.getByRole('heading', { name: 'Documento recibido', exact:true }).waitFor();
  assert.equal(await first.locator('iframe[title="Consentimiento recibido"]').getAttribute('src'), documentUrl);
  await first.getByRole('link',{name:'Volver a la bandeja',exact:true}).click();
  // La bandeja llega dibujada del servidor: lo que se escribe antes de que React la active se pierde.
  await first.waitForURL('**/consentimientos');
  await first.waitForLoadState('networkidle');
  assert.equal(await first.getByRole('button', { name:'Confirmar y archivar', exact:true }).isDisabled(), true);
  await first.getByLabel(`Fecha de firma para ${receiptFilename}`).fill('2026-01-02');
  await first.getByLabel('Revisé la firma y confirmé que este documento corresponde al paciente seleccionado.').check();
  await first.getByRole('button', { name:'Confirmar y archivar', exact:true }).click();
  await first.getByRole('heading', { name:'Pendientes de revisión (0)', exact:true }).waitFor();
  await first.getByText('Historial de recepción (1)',{exact:true}).click();
  await first.getByText('Archivado · Firma: 2026-01-02',{exact:false}).waitFor();
  await first.screenshot({ path:path.join(evidence,'consentimientos-historial.png'),fullPage:true });
  const archivedDb = new DatabaseSync(path.join(workspace,'escuchainterna.db'),{readOnly:true});
  const archivedConsent = archivedDb.prepare('SELECT ai_authorized,signed_at,file_path FROM patient_consents WHERE patient_id=?').get(patient.id);
  assert.equal(archivedConsent.ai_authorized,0); assert.equal(archivedConsent.signed_at.slice(0,10),'2026-01-02');
  assert.notDeepEqual(fs.readFileSync(path.join(workspace,'uploads',archivedConsent.file_path)),receiptBytes); archivedDb.close();
  const anonymous = await browser.newContext(SPANISH);
  const anonymousPage = await anonymous.newPage();
  assert.equal((await anonymous.request.get(`${server.origin}${bookFile}`)).status(), 401);
  assert.equal((await anonymous.request.get(`${server.origin}${documentUrl}`)).status(),401);
  assert.equal((await anonymous.request.post(`${server.origin}/api/consentimientos/recepcion`)).status(),401);
  assert.equal((await first.context().request.post(`${server.origin}/api/consentimientos/recepcion`, { headers: { origin: 'https://untrusted.example.test', 'x-escucha-consent-reception': '1' } })).status(),403);
  assert.equal((await first.context().request.post(`${server.origin}/api/consentimientos/recepcion`, { headers: { origin: server.origin } })).status(),403);
  await anonymousPage.goto(`${server.origin}/pacientes/${patient.id}`);
  assert.match(anonymousPage.url(), /\/login/);
  // Con cuentas creadas, el acceso ya no muestra el aviso de instalación vacía.
  await anonymousPage.getByRole('button', { name: 'Iniciar sesión' }).waitFor();
  assert.equal(await anonymousPage.locator('[data-empty-installation]').count(), 0);
  const secondContext = await browser.newContext(SPANISH);
  const second = await register(secondContext, 'Otro profesional de prueba', 'segundo@desktop.example.test');
  assert.equal((await secondContext.request.get(`${server.origin}${documentUrl}`)).status(),404);
  await second.screenshot({ path: path.join(evidence, 'registro-recorrido.png'), fullPage: true });
  await second.getByRole('button', { name: 'Saltar el recorrido', exact: true }).click();
  await second.waitForURL('**/onboarding', { timeout: 30000 });
  await second.goto(`${server.origin}/configuracion/integraciones`, { waitUntil: 'networkidle' });
  assert.equal(await second.getByRole('button', { name: 'Conectar con mi propia clave', exact: true }).count(), 3);
  assert.equal(await second.getByText('Configurada · sin verificar', { exact: true }).count(), 0);
  await second.goto(`${server.origin}/pacientes/${patient.id}`, { waitUntil: 'networkidle' });
  // Next puede haber enviado HTTP 200 antes de completar una respuesta en streaming.
  // La frontera real es la pantalla not-found y la ausencia de cualquier dato ajeno.
  await second.getByRole('heading', { name: '404', exact: true }).waitFor();
  assert.equal(await second.getByText('Paciente ficticio del smoke', { exact: true }).count(), 0);
  assert.equal(await second.getByText('Texto ficticio para comprobar el cifrado', { exact: true }).count(), 0);
  // Sin caché (primer arranque tras instalar o actualizar) el chunk de `(app)/error` puede
  // llegar en plena hidratación y el contenido de la ruta sigue diferido. La página debe
  // hidratar igual, sin el error #418 que rehace el documento entero en el navegador.
  const cold = await firstContext.newPage();
  cold.on('pageerror', error => errors.push({ page: new URL(cold.url()).pathname, message: error.message }));
  let lateBoundaries = 0;
  await cold.route(/\/_next\/static\/chunks\/app\/(?:%28app%29|\(app\))\/error-/, async route => {
    const response = await route.fetch();
    await new Promise(resolve => setTimeout(resolve, (lateBoundaries++ % 9) * 10));
    await route.fulfill({ response });
  });
  for (let load = 0; load < 36; load++) {
    await cold.goto(`${server.origin}${['/inicio', '/agenda', '/pacientes', '/consentimientos'][load % 4]}`, { waitUntil: 'load' });
    await cold.locator('dialog.ei-navigation-dialog').waitFor({ state: 'attached' });
  }
  assert.equal(lateBoundaries, 36, 'Cada carga sin caché pide el chunk del límite de error');
  await cold.close();
  await runtime.stopServer(server.child);
  server = await runtime.startServer(options);
  await first.goto(`${server.origin}/pacientes/${patient.id}`, { waitUntil: 'networkidle' });
  await first.getByText('Texto ficticio para comprobar el cifrado', { exact: true }).waitFor();
  assert.equal(errors.length, 0, `No debe haber errores de JavaScript en el navegador: ${JSON.stringify(errors)}`);
  const result = { ok: true, appearancePalettes: 4, appearanceModes: 3, contrastAA: true, distinctSurfaces: true, sectionColors: true, fewerButtons: true, massEmailWithoutBookingLink: true, noAiWithoutPersonalKey: true, appearancePersistence: true, systemThemeUpdates: true, reducedMotion: true, quickNavigation: true, mobileKeyboardNavigation: true, originalPublications: true, localBookSearchAndPagination: true, offlineBookReader: true, registration: true, noSubscription: true, patientCreation: true, clinicalEncryption: true, anonymousDenied: true, ownerIsolation: true, persistedAfterRestart: true, browserErrors: errors };
  Object.assign(result, { emptyInstallationNotice: true, directSessionEntry: true, dailyActions: true, compactOnboarding: true, simpleMenu: true, settingsInThreeBlocks: true, noPublicLinks: true, noPlatformAdmin: true, pcHelp: true, bookReturnContext: true, outOfRangePagination: true, mobileQuickActions: true, noFloatingAssistant: true });
  Object.assign(result, { consentAutomaticReception: true, consentNativeSelectionProof: true, consentCodeSuggestion: true, consentManualReview: true, consentEncryptedOriginal: true, consentSignedDateSeparate: true, consentOwnerIsolation: true });
  Object.assign(result, { hydrationWithLateErrorBoundary: true });
  Object.assign(result, { welcomeTourOnNewInstallation: true, welcomeTourNotForcedOnConfiguredPractice: true, welcomeTourSkippable: true, welcomeTourReopensFromHelp: true, welcomeTourDriveGuide: true, welcomeTourCreatesFolder: true, welcomeTourFirstCopyConfirmed: true, welcomeTourSpanish: true, welcomeTourEnglish: true, languageFromWindows: true, languageSwitchRemembered: true, languageInSettings: true, tourKeyboardOnly: true, tourVisibleFocus: true, tourContrastAllPalettes: true, tourReducedMotion: true, tourNarrowScreen: true });
  fs.writeFileSync(path.join(evidence, 'result.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ ...result, evidence }, null, 2));
} catch (error) {
  try { await browser?.contexts()[0]?.pages()[0]?.screenshot({ path: path.join(evidence, 'failure.png'), fullPage: true }); } catch { /* Preserve original error. */ }
  fs.writeFileSync(path.join(evidence, 'result.json'), JSON.stringify({ ok: false, error: error.message, browserErrors: errors }, null, 2));
  console.error(`E2E falló: ${error.message}. Evidencia: ${evidence}`);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (server) await runtime.stopServer(server.child);
}
