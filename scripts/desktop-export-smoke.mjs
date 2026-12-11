/** Native PDF regression: isolated packaged app, fictitious accounts only. */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { _electron as electron } from 'playwright';

/**
 * Lo primero que Chromium pinta en cada hoja es su fondo, márgenes incluidos. La vista de
 * la consulta tiene de fondo el color del tema y, sin `@page { background }`, ese color
 * rellenaba la hoja entera: un marco oscuro alrededor del documento en el tema Noche.
 */
function assertWhiteSheets(file) {
  const pdf = fs.readFileSync(file);
  const text = pdf.toString('latin1');
  const pages = (text.match(/\/Type\s*\/Page\b/g) ?? []).length;
  const fills = [];
  for (const match of text.matchAll(/stream\r?\n/g)) {
    const start = match.index + match[0].length;
    let content;
    try { content = zlib.inflateSync(pdf.subarray(start, text.indexOf('endstream', start))).toString('latin1'); }
    catch { continue; } // fuentes e imágenes: no son el contenido de una hoja
    if (!/^[-.\d\s]+cm\b/.test(content)) continue; // el contenido de una hoja empieza por su transformación
    const fill = content.match(/([\d.]+) ([\d.]+) ([\d.]+) rg\b/);
    if (fill) fills.push(fill.slice(1).map(Number));
  }
  const name = path.basename(file);
  assert.equal(fills.length, pages, `${name}: no se pudo leer el fondo de cada hoja.`);
  for (const [index, fill] of fills.entries()) {
    assert.deepEqual(fill, [1, 1, 1], `${name}: la hoja ${index + 1} no tiene el fondo blanco (rgb ${fill.join(' ')}).`);
  }
}

/**
 * Texto de cada hoja, en orden y sin espacios (Chromium coloca cada letra por separado).
 * Lee lo justo del PDF que escribe Chromium: el árbol de hojas, el contenido de cada una
 * y la tabla que traduce los glifos de cada fuente a letras.
 */
function sheetTexts(file) {
  const pdf = fs.readFileSync(file);
  const text = pdf.toString('latin1');
  const objects = new Map();
  for (const match of text.matchAll(/(?:^|[\r\n])(\d+) 0 obj\b/g)) {
    const start = match.index + match[0].length;
    objects.set(match[1], { start, body: text.slice(start, text.indexOf('endobj', start)) });
  }
  const stream = id => {
    const object = objects.get(id);
    const opening = object.body.match(/stream\r?\n/);
    const from = object.start + opening.index + opening[0].length;
    return zlib.inflateSync(pdf.subarray(from, text.indexOf('endstream', from))).toString('latin1');
  };
  const letters = hex => String.fromCharCode(...(hex.match(/.{4}/g) ?? []).map(unit => parseInt(unit, 16)));
  // Cada fuente numera sus glifos con uno o dos bytes (las tipografías web salen con uno).
  const glyphTable = id => {
    const table = new Map();
    const cmap = stream(id);
    let digits = 4;
    for (const section of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
      for (const [, glyph, value] of section[1].matchAll(/<(\w+)>\s*<(\w+)>/g)) {
        digits = glyph.length;
        table.set(parseInt(glyph, 16), letters(value));
      }
    }
    for (const section of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
      for (const [, first, last, value] of section[1].matchAll(/<(\w+)>\s*<(\w+)>\s*<(\w+)>/g)) {
        digits = first.length;
        for (let glyph = parseInt(first, 16); glyph <= parseInt(last, 16); glyph++) {
          table.set(glyph, String.fromCodePoint(parseInt(value, 16) + glyph - parseInt(first, 16)));
        }
      }
    }
    return { table, glyphs: new RegExp(`.{${digits}}`, 'g') };
  };
  const sheets = id => {
    const { body } = objects.get(id);
    if (!/\/Type\s*\/Pages\b/.test(body)) return [id];
    return [...body.match(/\/Kids\s*\[([^\]]*)\]/)[1].matchAll(/(\d+) 0 R/g)].flatMap(kid => sheets(kid[1]));
  };
  const catalog = [...objects.values()].find(object => /\/Type\s*\/Catalog\b/.test(object.body));
  return sheets(catalog.body.match(/\/Pages\s+(\d+) 0 R/)[1]).map(id => {
    const { body } = objects.get(id);
    const fonts = new Map();
    for (const [, name, font] of (body.match(/\/Font\s*<<([\s\S]*?)>>/)?.[1] ?? '').matchAll(/\/(\w+)\s+(\d+) 0 R/g)) {
      const unicode = objects.get(font).body.match(/\/ToUnicode\s+(\d+) 0 R/);
      if (unicode) fonts.set(name, glyphTable(unicode[1]));
    }
    let font, sheet = '';
    for (const [, name, shown] of stream(body.match(/\/Contents\s+(\d+) 0 R/)[1]).matchAll(/\/(\w+) [\d.]+ Tf|<([0-9A-Fa-f]+)>\s*Tj/g)) {
      if (name) font = fonts.get(name);
      else if (font) for (const glyph of shown.match(font.glyphs) ?? []) sheet += font.table.get(parseInt(glyph, 16)) ?? '';
    }
    return sheet.replace(/\s+/g, '');
  });
}

/**
 * Cada hoja del consentimiento dice de qué documento es y qué página, y la de la firma
 * nunca sale con la firma sola: lleva también la cláusula que cierra el documento.
 */
function assertConsentSheets(file, { title, patient, closing, signature }) {
  const name = path.basename(file);
  const compact = value => value.replace(/\s+/g, '');
  const sheets = sheetTexts(file);
  for (const [index, sheet] of sheets.entries()) {
    for (const expected of [title, `Paciente: ${patient}`, `Página ${index + 1} de ${sheets.length}`]) {
      assert.ok(sheet.includes(compact(expected)), `${name}: la hoja ${index + 1} no lleva «${expected}» en el encabezado.`);
    }
  }
  const last = sheets[sheets.length - 1];
  assert.ok(last.includes(compact(signature)), `${name}: la firma no está en la última hoja.`);
  assert.ok(last.includes(compact(closing)), `${name}: la hoja de la firma no lleva la cláusula final «${closing}».`);
  return sheets;
}
const CONSENT_SHEETS = { title: 'Consentimiento informado para atención psicológica', patient: 'Paciente ficticio PDF', closing: '7. ACEPTACIÓN', signature: 'Firma del paciente / consultante' };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidence = fs.mkdtempSync(path.join(root, '.desktop-build', 'pdf-export-'));
const profile = path.join(evidence, 'profile'); fs.mkdirSync(profile);
const executablePath = path.resolve(process.argv[2] || path.join(root, 'release', 'win-unpacked', 'EscuchaInterna.exe'));
const env = {};
for (const key of ['PATH', 'SYSTEMROOT', 'SystemRoot', 'WINDIR', 'COMSPEC', 'TEMP', 'TMP', 'APPDATA', 'LOCALAPPDATA', 'USERPROFILE']) if (process.env[key]) env[key] = process.env[key];
let app;
const errors = [];
try {
  app = await electron.launch({ executablePath, args: ['--desktop-export-smoke', `--desktop-smoke-dir=${profile}`], env, timeout: 60000 });
  // La ventana tiene dos páginas: la barra de título (archivo local) y la consulta.
  let page;
  for (let attempt = 0; attempt < 240 && !page; attempt++) {
    page = app.windows().find(candidate => /^http:\/\/127\.0\.0\.1:\d+\//.test(candidate.url()));
    if (!page) await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert.ok(page, 'La consulta no abrió.');
  page.on('pageerror', error => errors.push(error.message));
  await page.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\//, { timeout: 60000 });
  await page.waitForLoadState('networkidle');
  await page.addInitScript(() => {
    window.pdfPrintCalls = 0;
    window.print = () => { window.pdfPrintCalls++; };
  });
  const origin = new URL(page.url()).origin;
  await app.evaluate(({ dialog, webContents }, destination) => {
    globalThis.pdfExportSmoke = { destination, canceled: false, selectors: 0, printed: 0 };
    dialog.showSaveDialog = async (_window, options) => {
      const state = globalThis.pdfExportSmoke;
      state.selectors++; state.options = options;
      return { canceled: state.canceled, filePath: state.canceled ? undefined : state.destination };
    };
    webContents.getAllWebContents().find(contents => contents.getURL().startsWith('http://127.0.0.1:')).print = () => { globalThis.pdfExportSmoke.printed++; };
  }, path.join(evidence, 'consentimiento-dia.pdf'));
  await page.goto(`${origin}/registro`, { waitUntil: 'networkidle' });
  await page.locator('#registro-nombre').fill('Profesional ficticio PDF');
  await page.locator('#registro-email').fill('pdf-export@example.test');
  await page.locator('#registro-password').fill('PruebaExportacion2026!');
  await page.locator('input[name="terminos"]').check();
  await page.getByRole('button', { name: 'Crear cuenta y empezar', exact: true }).click();
  // Una consulta nueva aterriza en el recorrido de bienvenida; al saltarlo llega a la configuración
  // inicial, que es la que crea su perfil.
  await page.waitForURL('**/bienvenida');
  await page.getByRole('button', { name: 'Saltar el recorrido', exact: true }).click();
  await page.waitForURL('**/onboarding');
  const db = new DatabaseSync(path.join(profile, 'workspace', 'escuchainterna.db'));
  db.prepare("UPDATE practitioner_profile SET onboarding_completed = 1 WHERE user_id = (SELECT id FROM users WHERE email = ?)").run('pdf-export@example.test');
  db.close();
  await page.goto(`${origin}/pacientes/nuevo`, { waitUntil: 'networkidle' });
  await page.locator('#nombre').fill('Paciente ficticio PDF');
  await page.getByRole('button', { name: 'Crear paciente', exact: true }).click();
  await page.waitForURL('**/pacientes?creado=*');
  await page.getByRole('link', { name: 'Paciente ficticio PDF', exact: true }).click();
  await page.waitForURL(/\/pacientes\/[a-f0-9-]+$/);
  const patientUrl = page.url();
  await page.goto(`${patientUrl}/consentimiento`, { waitUntil: 'networkidle' });
  const save = page.getByRole('button', { name: 'Guardar PDF', exact: true });
  await save.click();
  await page.getByRole('status').filter({ hasText: 'PDF guardado.' }).waitFor();
  assert.equal(fs.readFileSync(path.join(evidence, 'consentimiento-dia.pdf')).subarray(0, 5).toString(), '%PDF-');
  assertWhiteSheets(path.join(evidence, 'consentimiento-dia.pdf'));
  assertConsentSheets(path.join(evidence, 'consentimiento-dia.pdf'), CONSENT_SHEETS);
  await page.screenshot({ path: path.join(evidence, 'guardar-pdf.png'), fullPage: true });
  assert.equal(await app.evaluate(() => globalThis.pdfExportSmoke.printed), 0);
  assert.match(await app.evaluate(() => globalThis.pdfExportSmoke.options.defaultPath), /Consentimiento-Paciente ficticio PDF\.pdf$/);
  await page.getByRole('button', { name: 'Imprimir', exact: true }).click();
  assert.equal(await page.evaluate(() => window.pdfPrintCalls), 1);

  // Cancel, a failed filesystem destination, and retry must not report success.
  await app.evaluate(() => { globalThis.pdfExportSmoke.canceled = true; });
  await save.click(); await save.waitFor({ state: 'visible' });
  await page.waitForFunction(() => !document.querySelector('button:has(svg.lucide-file-down)')?.disabled);
  assert.equal(await page.getByText('PDF guardado.', { exact: true }).count(), 0);
  await app.evaluate((_electron, destination) => { globalThis.pdfExportSmoke.canceled = false; globalThis.pdfExportSmoke.destination = destination; }, path.join(evidence, 'missing-folder', 'failed.pdf'));
  await save.click();
  await page.getByRole('alert').filter({ hasText: 'No se pudo guardar el PDF.' }).waitFor();
  assert.equal(fs.existsSync(path.join(evidence, 'missing-folder', 'failed.pdf')), false);

  await page.goto(`${origin}/configuracion/apariencia`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Noche', exact: true }).click();
  await page.goto(`${patientUrl}/consentimiento`, { waitUntil: 'networkidle' });
  assert.match(await page.locator('html').getAttribute('class'), /dark/);
  await page.locator('#consentimiento-imprimible [data-consent-body]').evaluate(element => {
    for (let i = 1; i <= 45; i++) {
      const p = document.createElement('p');
      p.textContent = `Bloque ficticio ${i}. Texto sintético para comprobar la paginación y la exportación local de documentos extensos. No contiene información clínica real.`;
      element.append(p);
    }
    const p = document.createElement('p'); p.textContent = 'FIN DEL DOCUMENTO FICTICIO'; element.append(p);
  });
  await app.evaluate((_electron, destination) => { globalThis.pdfExportSmoke.destination = destination; }, path.join(evidence, 'consentimiento-noche-largo.pdf'));
  await save.click();
  await page.getByRole('status').filter({ hasText: 'PDF guardado.' }).waitFor();
  const longPdf = fs.readFileSync(path.join(evidence, 'consentimiento-noche-largo.pdf')).toString('latin1');
  assert.ok((longPdf.match(/\/Type\s*\/Page\b/g) ?? []).length >= 2, 'The complete long document must span multiple pages.');
  assertWhiteSheets(path.join(evidence, 'consentimiento-noche-largo.pdf'));
  const longSheets = assertConsentSheets(path.join(evidence, 'consentimiento-noche-largo.pdf'), CONSENT_SHEETS);
  assert.ok(longSheets.some(sheet => sheet.includes('FINDELDOCUMENTOFICTICIO')), 'The long document lost its last synthetic block.');
  await page.goto(`${patientUrl}/exportar/vista`, { waitUntil: 'networkidle' });
  await app.evaluate((_electron, destination) => { globalThis.pdfExportSmoke.destination = destination; }, path.join(evidence, 'expediente.pdf'));
  await save.click();
  await page.getByRole('status').filter({ hasText: 'PDF guardado.' }).waitFor();
  assertWhiteSheets(path.join(evidence, 'expediente.pdf'));
  await app.evaluate(({ Menu }, destination) => {
    globalThis.pdfExportSmoke.destination = destination;
    const menu = Menu.getApplicationMenu().items.find(item => item.label === 'Archivo').submenu;
    menu.items.find(item => item.label === 'Guardar PDF…').click();
  }, path.join(evidence, 'desde-menu.pdf'));
  for (let attempt = 0; attempt < 40 && !fs.existsSync(path.join(evidence, 'desde-menu.pdf')); attempt++) await new Promise(resolve => setTimeout(resolve, 250));
  assert.ok(fs.existsSync(path.join(evidence, 'desde-menu.pdf')));
  assertWhiteSheets(path.join(evidence, 'desde-menu.pdf'));
  assert.equal(await app.evaluate(() => globalThis.pdfExportSmoke.printed), 0);
  assert.deepEqual(errors, []);
  fs.writeFileSync(path.join(evidence, 'result.json'), JSON.stringify({ ok: true, nativePdf: true, printerUsedOnlyForPrintButton: true, cancellation: true, errorAndRetry: true, darkTheme: true, multiPage: true, expediente: true, menu: true, privateDataIncluded: false, errors }, null, 2));
  console.log(`PDF export evidence: ${evidence}`);
} catch (error) {
  fs.writeFileSync(path.join(evidence, 'result.json'), JSON.stringify({ ok: false, error: error.message, errors }, null, 2));
  console.error(`PDF export failed. Evidence: ${evidence}`); throw error;
} finally { if (app) await app.close(); }
