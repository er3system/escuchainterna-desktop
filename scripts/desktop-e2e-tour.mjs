/**
 * Recorrido de bienvenida e idioma del programa de PC. Parte del E2E de escritorio
 * (`desktop-e2e.mjs`): cuentas ficticias, datos aislados y un puente nativo simulado
 * que pertenece solo a este navegador de pruebas.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const PALETTES = ['bosque', 'oceano', 'lavanda', 'terracota'];
// Los fallos de contraste se juntan y se informan todos a la vez, al final de cada recorrido.
const contrastProblems = [];
function assertNoContrastProblems() {
  const problems = contrastProblems.splice(0);
  assert.deepEqual(problems, [], 'Contraste del recorrido en las cuatro paletas, de día y de noche');
}
const SPANISH_LEFTOVERS = /[áéíóúñ¿¡]/;

/**
 * Puente nativo simulado (`window.escuchaDesktop`). Guarda su estado en `sessionStorage`
 * para sobrevivir a la recarga: igual que el programa real, guardar la copia vuelve a
 * cargar la página y la promesa nunca se resuelve en la página anterior.
 */
function simulatedBridge({ folders }) {
  const EMPTY = { connected: false, conflict: false, pending: false, base: null, revisions: [] };
  const read = () => JSON.parse(sessionStorage.getItem('e2e-sync') ?? 'null') ?? EMPTY;
  const write = state => { sessionStorage.setItem('e2e-sync', JSON.stringify(state)); return state; };
  const note = call => sessionStorage.setItem('e2e-calls', JSON.stringify([...JSON.parse(sessionStorage.getItem('e2e-calls') ?? '[]'), call]));
  // «Instalar Google Drive» durante la prueba: la persona lo hace fuera y vuelve a comprobar.
  const drive = () => { const installed = sessionStorage.getItem('e2e-drive'); return installed ? [installed] : folders; };
  const connect = folder => {
    const failure = sessionStorage.getItem('e2e-fail');
    if (failure) { sessionStorage.removeItem('e2e-fail'); throw new Error(failure); }
    return write({ ...read(), connected: true, folder });
  };
  window.escuchaDesktop = {
    driveStatus: async () => ({ folders: drive() }),
    synchronizationStatus: async () => read(),
    connectDriveSynchronization: async () => { note('crear-en-drive'); return connect(`${drive()[0]}\\EscuchaInterna`); },
    connectSynchronization: async () => { note('elegir-carpeta'); return connect('E:\\Copia EscuchaInterna'); },
    openSynchronizationFolder: async () => { note('abrir-carpeta'); },
    publishSynchronization: () => new Promise(() => {
      note('guardar-copia');
      write({ ...read(), base: 'version-1', revisions: [{ id: 'version-1', createdAt: '2026-01-02T12:00:00.000Z', thisDevice: true }] });
      location.reload();
    }),
    receiveSynchronization: async () => read(),
    disconnectSynchronization: async () => write(EMPTY),
  };
}

const bridgeCalls = page => page.evaluate(() => JSON.parse(sessionStorage.getItem('e2e-calls') ?? '[]'));

/** Qué tiene el foco, con el nombre que oye quien usa lector de pantalla. */
const focused = page => page.evaluate(() => {
  const element = document.activeElement;
  if (!element || element === document.body) return 'página';
  if (element instanceof HTMLInputElement && element.type === 'radio') return `opción:${element.value}`;
  if (element.id === 'walkthrough-title') return 'título';
  return (element.innerText || element.getAttribute('aria-label') || element.tagName).trim().replace(/\s+/g, ' ');
});

/** El foco de teclado se ve: contorno sólido de 2 px o más en el control (o en su tarjeta, si es una opción). */
const focusRing = page => page.evaluate(() => {
  const element = document.activeElement?.closest('.ei-language-option') ?? document.activeElement;
  const style = getComputedStyle(element);
  return style.outlineStyle === 'solid' && parseFloat(style.outlineWidth) >= 2;
});

/** Tab hasta el control con ese nombre; devuelve el orden recorrido. */
async function tabTo(page, name, limit = 12) {
  const order = [];
  for (let step = 0; step < limit; step++) {
    await page.keyboard.press('Tab');
    order.push(await focused(page));
    if (order.at(-1) === name) return order;
  }
  assert.fail(`El teclado no llega a «${name}». Orden recorrido: ${order.join(' → ')}`);
}

/** Paso del recorrido a la vista, con el foco en su título. */
async function expectStep(page, { title, progress, name }) {
  await page.locator('#walkthrough-title').filter({ hasText: title }).waitFor();
  assert.equal(await page.locator('#walkthrough-title').innerText(), title);
  await page.getByText(progress, { exact: true }).waitFor();
  assert.equal((await page.locator('#recorrido li[aria-current="step"]').innerText()).trim(), name);
}

const titleHasFocus = page => page.waitForFunction(() => document.activeElement?.id === 'walkthrough-title');

/** Todo control del recorrido tiene nombre accesible y los botones miden al menos 44 px de alto. */
async function assertAccessibleControls(page, label) {
  // Los campos ocultos son los de Next para las acciones del formulario: no son controles.
  const problems = await page.evaluate(() => [...document.querySelectorAll('#recorrido button, #recorrido a[href], #recorrido input:not([type="hidden"])')].flatMap(control => {
    const name = (control.getAttribute('aria-label') || control.innerText || control.labels?.[0]?.innerText || '').trim();
    const target = control instanceof HTMLInputElement ? control.closest('label') : control;
    const height = target.getBoundingClientRect().height;
    return [...(name ? [] : [`sin nombre: ${control.outerHTML.slice(0, 80)}`]), ...(height >= 44 ? [] : [`${name || control.tagName}: ${Math.round(height)} px de alto`])];
  }));
  assert.deepEqual(problems, [], `${label}: controles accesibles`);
}

/**
 * Contraste de todo el texto visible del recorrido en las cuatro paletas, de día y de noche.
 * Mide el color pintado de cada texto contra el fondo que tiene debajo (WCAG AA: 4.5, o 3
 * si el texto es grande), además del contorno de foco y la barra de avance (3).
 */
async function assertContrast(page, label) {
  const failures = await page.evaluate(palettes => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const rgba = color => {
      context.clearRect(0, 0, 1, 1); context.fillStyle = '#000'; context.fillStyle = color; context.fillRect(0, 0, 1, 1);
      const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
      return [red, green, blue, alpha / 255];
    };
    const over = (top, bottom) => top.slice(0, 3).map((channel, index) => channel * top[3] + bottom[index] * (1 - top[3]));
    const luminance = color => color.slice(0, 3).map(channel => { const value = channel / 255; return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4; }).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
    const ratio = (a, b) => { const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (light + 0.05) / (dark + 0.05); };
    const background = element => {
      const layers = [];
      for (let node = element; node; node = node.parentElement) {
        const color = rgba(getComputedStyle(node).backgroundColor);
        if (color[3] > 0) layers.push(color);
        if (color[3] >= 0.999) break;
      }
      return layers.reverse().reduce((bottom, layer) => over(layer, bottom), [255, 255, 255]);
    };
    const html = document.documentElement;
    const original = { palette: html.dataset.palette, dark: html.classList.contains('dark') };
    const still = document.createElement('style'); still.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; }';
    document.head.append(still);
    const probe = document.createElement('span'); probe.style.color = 'var(--color-accent-strong)'; document.body.append(probe);
    const root = document.querySelector('#recorrido');
    const texts = [...root.querySelectorAll('*')].filter(element =>
      [...element.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim()) &&
      !element.closest('.sr-only') && !element.closest('[disabled]') && element.getClientRects().length > 0);
    const failures = [];
    for (const palette of palettes) {
      for (const dark of [false, true]) {
        html.dataset.palette = palette; html.classList.toggle('dark', dark);
        const where = `${palette} ${dark ? 'noche' : 'día'}`;
        for (const element of texts) {
          const style = getComputedStyle(element);
          const under = background(element);
          const size = parseFloat(style.fontSize);
          const need = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
          const found = ratio(over(rgba(style.color), under), under);
          if (found < need) failures.push(`${where}: «${element.textContent.trim().slice(0, 40)}» ${found.toFixed(2)} < ${need}`);
        }
        const ring = rgba(getComputedStyle(probe).color);
        const card = root.querySelector('section');
        for (const surface of [background(card), background(root)]) {
          if (ratio(ring, surface) < 3) failures.push(`${where}: contorno de foco ${ratio(ring, surface).toFixed(2)} < 3`);
        }
        const bar = root.querySelector('li[aria-current="step"] > span');
        if (ratio(background(bar), background(root)) < 3) failures.push(`${where}: barra de avance ${ratio(background(bar), background(root)).toFixed(2)} < 3`);
      }
    }
    // Se vuelve al tema original con las transiciones aún apagadas: así no queda nada a medio cambiar.
    html.dataset.palette = original.palette; html.classList.toggle('dark', original.dark);
    void document.body.offsetHeight; void getComputedStyle(root).color;
    still.remove(); probe.remove();
    return failures;
  }, PALETTES);
  contrastProblems.push(...failures.map(failure => `${label} · ${failure}`));
}

function walkthroughRecord(database, email) {
  const db = new DatabaseSync(database, { readOnly: true });
  const row = db.prepare("SELECT value FROM user_preferences WHERE key = 'desktop_walkthrough' AND owner_user_id = (SELECT id FROM users WHERE email = ?)").get(email);
  db.close();
  return row?.value ?? null;
}

/**
 * Instalación nueva, Windows en español, sin puente nativo (el navegador de pruebas no es
 * el programa instalado): el recorrido se abre solo, se maneja entero con el teclado,
 * cambia de idioma y lo recuerda, dice con claridad lo que solo funciona en el programa y
 * se puede saltar. `page` llega recién registrada.
 */
export async function newInstallationTour({ page, origin, evidence, database, email }) {
  await page.waitForLoadState('networkidle');
  assert.match(page.url(), /\/bienvenida$/);
  assert.equal(await page.locator('html').getAttribute('lang'), 'es');
  assert.equal(await page.title(), 'Recorrido de bienvenida · EscuchaInterna');
  await expectStep(page, { title: 'Te damos la bienvenida', progress: 'Paso 1 de 6', name: 'Bienvenida' });
  assert.equal(walkthroughRecord(database, email), null);
  // Hasta cerrarlo, la consulta nueva empieza aquí.
  await page.goto(origin, { waitUntil: 'networkidle' });
  assert.match(page.url(), /\/bienvenida$/);
  assert.equal(await page.getByRole('note').count(), 0, 'En español no hay aviso de traducción parcial');
  await assertAccessibleControls(page, 'Bienvenida');
  await assertContrast(page, 'Bienvenida');

  // Teclado: idioma → empezar → saltar, en ese orden, con el foco a la vista.
  assert.deepEqual(await tabTo(page, 'opción:es'), ['opción:es']);
  assert.ok(await focusRing(page), 'La opción de idioma muestra el foco');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.documentElement.lang === 'en');
  await expectStep(page, { title: 'Welcome', progress: 'Step 1 of 6', name: 'Welcome' });
  assert.equal(await focused(page), 'opción:en');
  assert.match(await page.getByRole('note').innerText(), /still in Spanish/);
  const stored = async () => (await page.context().cookies()).find(cookie => cookie.name === 'ei-lang')?.value;
  assert.equal(await stored(), 'en');
  // Se recuerda entre sesiones: al volver a cargar sigue en inglés aunque Windows esté en español.
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  assert.equal(await page.title(), 'Welcome tour · EscuchaInterna');
  await expectStep(page, { title: 'Welcome', progress: 'Step 1 of 6', name: 'Welcome' });
  await assertContrast(page, 'Welcome');
  await page.screenshot({ path: path.join(evidence, 'bienvenida-idioma-en.png'), fullPage: true });
  assert.deepEqual(await tabTo(page, 'opción:en'), ['opción:en']);
  await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => document.documentElement.lang === 'es');
  await expectStep(page, { title: 'Te damos la bienvenida', progress: 'Paso 1 de 6', name: 'Bienvenida' });
  assert.equal(await stored(), 'es');
  await page.screenshot({ path: path.join(evidence, 'bienvenida-idioma-es.png'), fullPage: true });
  assert.deepEqual(await tabTo(page, 'Saltar el recorrido'), ['Empezar', 'Saltar el recorrido']);
  assert.ok(await focusRing(page), 'El enlace para saltar muestra el foco');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await focused(page), 'Empezar');
  assert.ok(await focusRing(page), 'El botón principal muestra el foco');
  await page.keyboard.press('Enter');

  // Por qué importa la copia: el foco pasa al título del paso nuevo.
  await expectStep(page, { title: 'Por qué guardar una copia fuera de esta PC', progress: 'Paso 2 de 6', name: 'El motivo' });
  await titleHasFocus(page);
  for (const reason of ['Si la PC se daña', 'Si se pierde', 'Si la roban', 'Va cifrada', 'Tú decides cuándo']) await page.getByText(reason, { exact: true }).waitFor();
  await assertContrast(page, 'Por qué una copia');
  await page.screenshot({ path: path.join(evidence, 'bienvenida-motivo-es.png'), fullPage: true });
  assert.deepEqual(await tabTo(page, 'Continuar'), ['Atrás', 'Continuar']);
  await page.keyboard.press('Enter');

  // Google Drive: fuera del programa instalado lo dice, y explica la instalación en pasos numerados.
  await expectStep(page, { title: 'Prepara Google Drive', progress: 'Paso 3 de 6', name: 'Google Drive' });
  await titleHasFocus(page);
  await page.getByText('Este paso funciona dentro del programa instalado en Windows.', { exact: false }).waitFor();
  await page.getByRole('heading', { name: 'Cómo instalarlo', exact: true }).waitFor();
  assert.equal(await page.locator('#recorrido ol.space-y-3 > li').count(), 5);
  const download = page.getByRole('link', { name: /Abrir la página de descarga de Google Drive/ });
  assert.equal(await download.getAttribute('href'), 'https://www.google.com/drive/download/');
  assert.equal(await download.getAttribute('target'), '_blank');
  assert.equal(await page.getByRole('button', { name: 'Comprobar de nuevo', exact: true }).count(), 0);
  await assertAccessibleControls(page, 'Google Drive');
  await assertContrast(page, 'Google Drive sin programa');
  await page.screenshot({ path: path.join(evidence, 'bienvenida-drive-es.png'), fullPage: true });
  // Pantalla estrecha (o texto ampliado): nada se sale de la ventana.
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'El recorrido cabe en una pantalla estrecha');
  await page.screenshot({ path: path.join(evidence, 'bienvenida-estrecha.png'), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 940 });
  // Quien pide menos movimiento no recibe transiciones.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.ok(await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#recorrido .ei-button')).transitionDuration) < 0.001), 'Sin transiciones con «reducir movimiento»');
  await page.emulateMedia({ reducedMotion: null });
  await page.getByRole('button', { name: 'Atrás', exact: true }).click();
  await expectStep(page, { title: 'Por qué guardar una copia fuera de esta PC', progress: 'Paso 2 de 6', name: 'El motivo' });
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();

  // La carpeta: sin programa no se puede elegir, pero se puede dejar para después.
  await expectStep(page, { title: 'Crea la carpeta de la copia', progress: 'Paso 4 de 6', name: 'La carpeta' });
  assert.equal(await page.getByRole('button', { name: 'Elegir la carpeta', exact: true }).isDisabled(), true);
  await page.getByText('Antes, piensa una contraseña para la copia', { exact: true }).waitFor();
  await assertContrast(page, 'La carpeta sin programa');
  await page.getByRole('button', { name: 'Dejar la copia para después', exact: true }).click();
  await expectStep(page, { title: 'Lo que sigue', progress: 'Paso 6 de 6', name: 'Lo que sigue' });
  await page.getByText('Tu consulta todavía no tiene una copia fuera de esta PC.', { exact: true }).waitFor();
  await page.getByText('abre Ayuda y elige «Recorrido de bienvenida»', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Continuar con mis datos' }).waitFor();
  await assertContrast(page, 'Lo que sigue sin copia');
  await page.screenshot({ path: path.join(evidence, 'bienvenida-cierre-sin-copia-es.png'), fullPage: true });
  await page.getByRole('button', { name: 'Atrás', exact: true }).click();
  await expectStep(page, { title: 'Guarda la primera copia', progress: 'Paso 5 de 6', name: 'Primera copia' });

  // Saltarlo deja constancia y lleva a completar los datos; no vuelve a abrirse solo.
  await page.getByRole('button', { name: 'Saltar el recorrido', exact: true }).click();
  await page.waitForURL('**/onboarding', { timeout: 30000 });
  assert.equal(walkthroughRecord(database, email), 'omitido');
  assertNoContrastProblems();
}

/**
 * Consulta ya configurada, dentro del programa (puente simulado con Google Drive instalado):
 * el recorrido no aparece solo, se abre desde Ayuda, crea la carpeta, muestra los errores
 * del programa tal cual, guarda la primera copia y la enseña funcionando.
 */
export async function reopenedTour({ context, origin, evidence, database, email, watch }) {
  const page = await context.newPage();
  watch(page);
  await page.addInitScript(simulatedBridge, { folders: ['G:\\Mi unidad'] });
  // Quien ya trabaja con su consulta no recibe el recorrido por su cuenta, ni siquiera sin constancia previa.
  await page.goto(`${origin}/onboarding`, { waitUntil: 'networkidle' });
  assert.doesNotMatch(page.url(), /\/bienvenida/);
  await page.goto(`${origin}/ayuda`, { waitUntil: 'networkidle' });
  const card = page.locator('[data-guide="tour"]');
  await card.getByRole('heading', { name: 'Recorrido de bienvenida', exact: true }).waitFor();
  await card.getByRole('link').click();
  await page.waitForURL('**/bienvenida');
  await expectStep(page, { title: 'Te damos la bienvenida', progress: 'Paso 1 de 6', name: 'Bienvenida' });
  await page.getByRole('button', { name: 'Empezar' }).click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();

  // Google Drive ya está: no hay nada que instalar.
  await expectStep(page, { title: 'Prepara Google Drive', progress: 'Paso 3 de 6', name: 'Google Drive' });
  await page.getByRole('status').filter({ hasText: 'Google Drive ya está en esta PC: G:\\Mi unidad' }).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Cómo instalarlo', exact: true }).count(), 0);
  await assertContrast(page, 'Google Drive encontrado');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();

  // La carpeta la crea el programa; un error se lee tal cual lo escribió, sin envoltorio técnico.
  await expectStep(page, { title: 'Crea la carpeta de la copia', progress: 'Paso 4 de 6', name: 'La carpeta' });
  await page.getByText('El programa crea por ti la carpeta G:\\Mi unidad\\EscuchaInterna y te pide la contraseña.', { exact: true }).waitFor();
  await page.evaluate(() => sessionStorage.setItem('e2e-fail', "Error invoking remote method 'desktop:sync-connect-drive': Error: La contraseña debe tener al menos 12 caracteres."));
  await page.getByRole('button', { name: 'Crear la carpeta en Google Drive', exact: true }).click();
  const alert = page.locator('#recorrido [role="alert"]');
  await alert.waitFor();
  assert.equal(await alert.innerText(), 'La contraseña debe tener al menos 12 caracteres.');
  await assertContrast(page, 'La carpeta con aviso');
  await page.screenshot({ path: path.join(evidence, 'bienvenida-carpeta-es.png'), fullPage: true });
  await page.getByRole('button', { name: 'Crear la carpeta en Google Drive', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Carpeta conectada: G:\\Mi unidad\\EscuchaInterna' }).waitFor();
  assert.equal(await alert.count(), 0);
  await page.getByRole('button', { name: 'Abrir la carpeta', exact: true }).click();
  await page.waitForFunction(() => sessionStorage.getItem('e2e-calls')?.includes('abrir-carpeta'));
  await assertAccessibleControls(page, 'La carpeta conectada');
  await assertContrast(page, 'La carpeta conectada');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();

  // Guardar la copia recarga la página, como en el programa: se retoma en el mismo paso y se ve guardada.
  await expectStep(page, { title: 'Guarda la primera copia', progress: 'Paso 5 de 6', name: 'Primera copia' });
  assert.equal(await page.locator('[data-saved-copy]').count(), 0);
  await page.getByRole('button', { name: 'Guardar la primera copia ahora', exact: true }).click();
  await page.locator('[data-saved-copy]').waitFor();
  await expectStep(page, { title: 'Guarda la primera copia', progress: 'Paso 5 de 6', name: 'Primera copia' });
  await titleHasFocus(page);
  assert.match(await page.locator('[data-saved-copy]').innerText(), /^Guardada el 2 de enero de 2026/);
  await page.getByRole('status').filter({ hasText: 'La copia quedó guardada' }).waitFor();
  await page.getByText('Está en la carpeta G:\\Mi unidad\\EscuchaInterna', { exact: true }).waitFor();
  await page.getByText('EscuchaInterna no puede ver si Google terminó de subirla.', { exact: false }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Guardar la primera copia ahora', exact: true }).count(), 0);
  assert.deepEqual(await bridgeCalls(page), ['crear-en-drive', 'crear-en-drive', 'abrir-carpeta', 'guardar-copia']);
  await assertContrast(page, 'Primera copia guardada');
  await page.screenshot({ path: path.join(evidence, 'bienvenida-copia-es.png'), fullPage: true });
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();

  await expectStep(page, { title: 'Lo que sigue', progress: 'Paso 6 de 6', name: 'Lo que sigue' });
  await page.getByText('Tu consulta ya tiene una copia fuera de esta PC.', { exact: true }).waitFor();
  await page.getByText('entra en «Respaldo y sincronización» y pulsa «Publicar cambios»', { exact: false }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Saltar el recorrido', exact: true }).count(), 0);
  await assertContrast(page, 'Lo que sigue con copia');
  await page.screenshot({ path: path.join(evidence, 'bienvenida-cierre-es.png'), fullPage: true });
  await page.getByRole('button', { name: 'Volver a mi consulta' }).click();
  await page.waitForURL('**/inicio', { timeout: 30000 });
  assert.equal(walkthroughRecord(database, email), 'completado');
  // Ajustes › Respaldo y sincronización también ofrece volver al recorrido.
  await page.goto(`${origin}/configuracion/sincronizacion`, { waitUntil: 'networkidle' });
  await page.getByRole('main').getByRole('link', { name: /recorrido de bienvenida/i }).click();
  await page.waitForURL('**/bienvenida');
  await page.close();
  assertNoContrastProblems();
}

/**
 * Instalación nueva con Windows en inglés, dentro del programa y sin Google Drive: todo el
 * camino en inglés, de la pantalla inicial a la primera copia, sin frases en español; y el
 * idioma se cambia y se recuerda desde Ajustes.
 */
export async function englishTour({ browser, origin, evidence, database, email, password, watch }) {
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1440, height: 940 } });
  const page = await context.newPage();
  watch(page);
  await page.addInitScript(simulatedBridge, { folders: [] });
  const stored = async () => (await context.cookies()).find(cookie => cookie.name === 'ei-lang')?.value;
  const mainText = () => page.locator('#recorrido').innerText();

  // El idioma inicial viene de Windows: nadie eligió todavía.
  await page.goto(origin, { waitUntil: 'networkidle' });
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  assert.equal(await stored(), undefined);
  await page.screenshot({ path: path.join(evidence, 'inicio-programa-en.png'), fullPage: true });
  await page.getByRole('link', { name: 'Create local account' }).first().click();
  await page.waitForURL('**/registro');
  await page.getByRole('heading', { name: 'Create your local account', exact: true }).waitFor();
  await page.locator('#registro-nombre').fill('Fictional practitioner');
  await page.locator('#registro-email').fill(email);
  await page.locator('#registro-password').fill('sololetrasx');
  await page.locator('input[name="terminos"]').check();
  await page.getByRole('button', { name: 'Create account and start' }).click();
  // Un aviso del dominio (escrito en español) llega traducido, nunca mezclado.
  const refusal = page.getByRole('alert').filter({ hasText: /password/i });
  await refusal.waitFor();
  assert.doesNotMatch(await refusal.innerText(), SPANISH_LEFTOVERS);
  await page.screenshot({ path: path.join(evidence, 'registro-en.png'), fullPage: true });
  await page.locator('#registro-nombre').fill('Fictional practitioner');
  await page.locator('#registro-email').fill(email);
  await page.locator('#registro-password').fill(password);
  await page.locator('input[name="terminos"]').check();
  await page.getByRole('button', { name: 'Create account and start' }).click();
  await page.waitForURL('**/bienvenida', { timeout: 30000 });

  await expectStep(page, { title: 'Welcome', progress: 'Step 1 of 6', name: 'Welcome' });
  assert.equal(await page.title(), 'Welcome tour · EscuchaInterna');
  assert.match(await page.getByRole('note').innerText(), /still in Spanish/);
  assert.equal(await page.getByRole('radio', { name: 'English', exact: true }).isChecked(), true);
  assert.equal(await page.getByRole('radio', { name: 'Español', exact: true }).getAttribute('value'), 'es');
  await assertAccessibleControls(page, 'Welcome');
  await page.getByRole('button', { name: 'Start' }).click();

  await expectStep(page, { title: 'Why keep a copy outside this PC', progress: 'Step 2 of 6', name: 'The reason' });
  await titleHasFocus(page);
  assert.doesNotMatch(await mainText(), SPANISH_LEFTOVERS);
  await page.screenshot({ path: path.join(evidence, 'bienvenida-motivo-en.png'), fullPage: true });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  // Sin Google Drive: guía numerada para instalarlo y un botón para volver a comprobar.
  await expectStep(page, { title: 'Set up Google Drive', progress: 'Step 3 of 6', name: 'Google Drive' });
  await page.getByRole('status').filter({ hasText: 'We could not find Google Drive on this PC.' }).waitFor();
  await page.getByRole('heading', { name: 'How to install it', exact: true }).waitFor();
  assert.equal(await page.locator('#recorrido ol.space-y-3 > li').count(), 5);
  await page.getByRole('button', { name: 'Continue without Google Drive' }).waitFor();
  assert.doesNotMatch(await mainText(), SPANISH_LEFTOVERS);
  await assertContrast(page, 'Set up Google Drive');
  await page.screenshot({ path: path.join(evidence, 'bienvenida-drive-en.png'), fullPage: true });
  await page.evaluate(() => sessionStorage.setItem('e2e-drive', 'G:\\My Drive'));
  await page.getByRole('button', { name: 'Check again', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Google Drive is already on this PC: G:\\My Drive' }).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'How to install it', exact: true }).count(), 0);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  await expectStep(page, { title: 'Create the folder for the copy', progress: 'Step 4 of 6', name: 'The folder' });
  await page.getByText('The program creates the folder G:\\My Drive\\EscuchaInterna for you and asks for the password.', { exact: true }).waitFor();
  assert.doesNotMatch(await mainText(), SPANISH_LEFTOVERS);
  await page.screenshot({ path: path.join(evidence, 'bienvenida-carpeta-en.png'), fullPage: true });
  await page.getByRole('button', { name: 'Create the folder in Google Drive', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Folder connected: G:\\My Drive\\EscuchaInterna' }).waitFor();
  assert.doesNotMatch(await mainText(), SPANISH_LEFTOVERS);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  await expectStep(page, { title: 'Save the first copy', progress: 'Step 5 of 6', name: 'First copy' });
  await page.getByRole('button', { name: 'Save the first copy now', exact: true }).click();
  await page.locator('[data-saved-copy]').waitFor();
  await expectStep(page, { title: 'Save the first copy', progress: 'Step 5 of 6', name: 'First copy' });
  assert.match(await page.locator('[data-saved-copy]').innerText(), /^Saved on January 2, 2026/);
  await page.getByRole('status').filter({ hasText: 'The copy has been saved' }).waitFor();
  assert.doesNotMatch(await mainText(), SPANISH_LEFTOVERS);
  assert.deepEqual(await bridgeCalls(page), ['crear-en-drive', 'guardar-copia']);
  await assertContrast(page, 'First copy saved');
  await page.screenshot({ path: path.join(evidence, 'bienvenida-copia-en.png'), fullPage: true });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  await expectStep(page, { title: 'What comes next', progress: 'Step 6 of 6', name: 'Next steps' });
  await page.getByText('Your practice now has a copy outside this PC.', { exact: true }).waitFor();
  await page.getByText('go to “Backup and sync” and press “Publish changes”', { exact: false }).waitFor();
  assert.doesNotMatch(await mainText(), SPANISH_LEFTOVERS);
  await page.screenshot({ path: path.join(evidence, 'bienvenida-cierre-en.png'), fullPage: true });
  await page.getByRole('button', { name: 'Continue with my details' }).click();
  await page.waitForURL('**/onboarding', { timeout: 30000 });
  assert.equal(walkthroughRecord(database, email), 'completado');
  // El asistente de datos sigue en español y lo declara, para que el lector de pantalla lo pronuncie bien.
  await page.locator('[lang="es"]').getByRole('heading', { name: 'Empieza con tu perfil' }).waitFor();
  // Cerrado el recorrido, no vuelve a abrirse solo aunque falten los datos.
  await page.goto(origin, { waitUntil: 'networkidle' });
  assert.match(page.url(), /\/onboarding$/);

  // Con la consulta configurada: menú, Ajustes y Ayuda en inglés.
  const setup = new DatabaseSync(database);
  setup.prepare('UPDATE practitioner_profile SET onboarding_completed = 1 WHERE user_id = (SELECT id FROM users WHERE email = ?)').run(email);
  setup.close();
  await page.goto(`${origin}/inicio`, { waitUntil: 'networkidle' });
  const menu = page.locator('#workspace-menu');
  const screen = page.locator('#workspace-content .ei-route-enter');
  // Hoy sigue en español: el menú está en inglés y la pantalla declara su idioma.
  assert.equal(await screen.getAttribute('lang'), 'es');
  assert.deepEqual(await menu.getByRole('navigation', { name: 'Sections', exact: true }).getByRole('link').allInnerTexts(), ['Today', 'Calendar', 'Patients', 'Payments', 'Library']);
  assert.deepEqual(await menu.getByRole('navigation', { name: 'Settings and help', exact: true }).getByRole('link').allInnerTexts(), ['Settings', 'Help']);
  await page.getByRole('link', { name: 'Skip to content', exact: true }).waitFor({ state: 'attached' });
  await page.keyboard.press('Control+k');
  await page.getByRole('dialog', { name: 'Go to a section', exact: true }).getByRole('searchbox').fill('backup');
  assert.equal(await page.getByRole('dialog', { name: 'Go to a section', exact: true }).getByRole('link').count(), 1);
  await page.keyboard.press('Escape');
  await menu.getByRole('link', { name: 'Help', exact: true }).click();
  await page.waitForURL('**/ayuda');
  await page.getByRole('heading', { name: 'Guide to using the PC program', exact: true }).waitFor();
  await page.locator('[data-guide="tour"]').getByRole('heading', { name: 'Welcome tour', exact: true }).waitFor();
  assert.equal(await screen.getAttribute('lang'), null);
  await page.locator('[lang="es"]').getByText('tutoriales completados', { exact: false }).waitFor();
  await page.screenshot({ path: path.join(evidence, 'ayuda-en.png'), fullPage: true });
  await menu.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.waitForURL('**/configuracion');
  await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  for (const block of ['Your practice', 'This program', 'Connections']) await page.getByRole('heading', { name: block, exact: true }).waitFor();
  assert.equal(await screen.getAttribute('lang'), null);
  await page.getByRole('button', { name: 'Sign out', exact: true }).waitFor();
  await page.screenshot({ path: path.join(evidence, 'ajustes-en.png'), fullPage: true });

  // El idioma se cambia en Ajustes, al instante, y se recuerda aunque Windows diga otra cosa.
  const setting = page.locator('[data-language-setting]');
  assert.equal(await setting.getByRole('radio', { name: 'English', exact: true }).isChecked(), true);
  assert.equal(await stored(), undefined);
  await setting.getByText('Español', { exact: true }).click();
  await page.waitForFunction(() => document.documentElement.lang === 'es');
  await page.getByRole('heading', { name: 'Ajustes', exact: true }).waitFor();
  assert.deepEqual(await menu.getByRole('navigation', { name: 'Secciones', exact: true }).getByRole('link').allInnerTexts(), ['Hoy', 'Agenda', 'Pacientes', 'Cobros', 'Biblioteca']);
  assert.equal(await stored(), 'es');
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.locator('html').getAttribute('lang'), 'es');
  await page.getByRole('heading', { name: 'Ajustes', exact: true }).waitFor();
  await setting.getByText('English', { exact: true }).click();
  await page.waitForFunction(() => document.documentElement.lang === 'en');
  await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  assert.equal(await stored(), 'en');

  // Apariencia y Respaldo y sincronización, en inglés.
  await page.getByRole('main').getByRole('link', { name: /Appearance/ }).click();
  await page.waitForURL('**/configuracion/apariencia');
  await page.getByRole('heading', { name: 'Appearance', exact: true }).waitFor();
  await page.getByRole('button', { name: /^Ocean/ }).waitFor();
  await page.goto(`${origin}/configuracion/sincronizacion`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Sync with Drive', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Publish changes', exact: true }).waitFor();
  await page.screenshot({ path: path.join(evidence, 'respaldo-en.png'), fullPage: true });

  // El acceso también: una persona sin sesión con Windows en inglés.
  const visitor = await (await browser.newContext({ locale: 'en-US' })).newPage();
  watch(visitor);
  await visitor.goto(`${origin}/login`, { waitUntil: 'networkidle' });
  assert.equal(await visitor.locator('html').getAttribute('lang'), 'en');
  await visitor.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
  await visitor.locator('input[name="email"]').fill(email);
  await visitor.locator('input[name="password"]').fill('not-the-password');
  await visitor.getByRole('button', { name: 'Sign in', exact: true }).click();
  const denied = visitor.getByRole('alert').first();
  await denied.waitFor();
  assert.doesNotMatch(await denied.innerText(), SPANISH_LEFTOVERS);
  await visitor.screenshot({ path: path.join(evidence, 'acceso-en.png'), fullPage: true });
  await visitor.context().close();
  await context.close();
  assertNoContrastProblems();
}
