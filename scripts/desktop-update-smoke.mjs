/**
 * Actualización de verdad en Windows: instala la última versión publicada, crea una cuenta y un
 * paciente ficticios, y sube dos veces de versión (a mano y con el propio actualizador).
 * Usa el perfil real de Windows, así que solo se ejecuta en un equipo desechable de CI.
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright';
import updates from '../desktop/updates.cjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = path.join(process.env.APPDATA ?? '', 'escuchainterna-desktop');
if (process.env.CI !== 'true' || process.platform !== 'win32') throw new Error('Esta verificación instala el programa y crea cuentas: solo se ejecuta en CI.');
if (fs.existsSync(data)) throw new Error('Este equipo ya tiene una consulta. No se toca.');

const PREVIOUS = '0.10.0';
const PREVIOUS_URL = `https://escuchainterna.pages.dev/EscuchaInterna-${PREVIOUS}-Windows-x64.exe`;

const current = JSON.parse(fs.readFileSync(path.join(root, 'desktop', 'package.json'), 'utf8')).version;
const next = current.replace(/\d+$/, patch => String(Number(patch) + 1));
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'escuchainterna-actualizar-'));
const database = path.join(data, 'workspace', 'escuchainterna.db');
const EMAIL = 'actualizar@desktop.example.test', PASSWORD = 'PruebaLocal2026!';
const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const log = message => console.log(`· ${message}`);

async function until(what, check, limit = 180_000) {
  const deadline = Date.now() + limit;
  while (Date.now() < deadline) {
    try { const value = await check(); if (value) return value; } catch { /* Aún no. */ }
    await pause(500);
  }
  throw new Error(`No ocurrió a tiempo: ${what}`);
}

const keys = generateKeyPairSync('ed25519');
const files = new Map();
const requests = [];
const channelServer = http.createServer((request, response) => {
  requests.push(request.url);
  const file = files.get(request.url);
  if (!file) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Length': file.length }).end(file);
});
await new Promise(resolve => channelServer.listen(0, '127.0.0.1', resolve));

/** Empaqueta el mismo código con el canal y la clave de esta prueba. */
function packageTest(version) {
  const channelFile = path.join(root, 'desktop', 'update-channel.json');
  const official = fs.readFileSync(channelFile);
  try {
    fs.writeFileSync(channelFile, JSON.stringify({ url: `http://127.0.0.1:${channelServer.address().port}/version.txt`, publicKey: keys.publicKey.export({ format: 'der', type: 'spki' }).toString('base64') }));
    const result = spawnSync('npx', ['electron-builder', '--config', 'desktop/electron-builder.cjs', '--win', 'nsis', '--x64', '--publish', 'never', '-c.compression=store', `-c.extraMetadata.version=${version}`, `-c.directories.output=${path.join(work, version)}`], { cwd: root, stdio: 'inherit', shell: true });
    assert.equal(result.status, 0, `empaquetar ${version}`);
  } finally { fs.writeFileSync(channelFile, official); }
  return path.join(work, version, updates.installerName(version));
}

const registry = name => {
  const result = spawnSync('powershell', ['-NoProfile', '-Command', `Get-ChildItem HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall | Get-ItemProperty | Where-Object DisplayName -like 'EscuchaInterna*' | ForEach-Object { $_.${name} }`], { encoding: 'utf8' });
  return result.stdout.trim();
};
const running = () => spawnSync('tasklist', ['/FI', 'IMAGENAME eq EscuchaInterna.exe', '/NH'], { encoding: 'utf8' }).stdout.includes('EscuchaInterna.exe');
const executable = () => registry('DisplayIcon').replace(/,\d+$/, '');

function installByHand(installer) {
  const result = spawnSync(installer, ['/S'], { timeout: 300_000 });
  assert.equal(result.status, 0, `instalar ${installer}`);
}

/** Abre el programa instalado. Responde a los avisos con el último botón y anota lo que dicen. */
async function open(answer = true) {
  assert.ok(fs.existsSync(executable()), `No está instalado en «${executable()}»`);
  const app = await electron.launch({ executablePath: executable(), timeout: 120_000 });
  await app.evaluate(({ dialog }, press) => {
    globalThis.shown = [];
    dialog.showMessageBox = async (window, options) => { globalThis.shown.push(`${options.message} ${options.detail ?? ''}`); return { response: press && options.buttons ? options.buttons.length - 1 : 0 }; };
  }, answer);
  const page = await until('la pantalla de la consulta', () => app.windows().find(candidate => candidate.url().startsWith('http://127.0.0.1:')));
  await page.waitForLoadState('networkidle');
  return { app, page, origin: new URL(page.url()).origin };
}

async function close(app) {
  await app.evaluate(({ app: program }) => { setTimeout(() => program.quit(), 0); }).catch(() => {});
  await until('que el programa se cierre', () => !running());
}

/** Todo lo que no debe cambiar al actualizar, fila por fila. */
function saved(file = database) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return { users: db.prepare('SELECT id, email, password_hash FROM users ORDER BY id').all(), patients: db.prepare('SELECT * FROM patients ORDER BY id').all().map(row => JSON.stringify(row, (_, value) => typeof value === 'bigint' ? String(value) : value)) };
  } finally { db.close(); }
}
const keysHash = () => createHash('sha256').update(fs.readFileSync(path.join(data, 'workspace', 'installation-keys.bin'))).digest('hex');
const upload = path.join(data, 'workspace', 'uploads', 'prueba', 'adjunto.txt');

async function checkConsultation(expected, page, origin) {
  const now = saved();
  assert.deepEqual(now.users, expected.users, 'las cuentas no cambian');
  assert.deepEqual(now.patients, expected.patients, 'los pacientes no cambian');
  assert.equal(keysHash(), expected.keys, 'las claves no cambian');
  assert.equal(fs.readFileSync(upload, 'utf8'), 'adjunto ficticio', 'los archivos no cambian');
  // Primero la sesión recordada; después, la contraseña de siempre.
  await page.goto(`${origin}/pacientes`, { waitUntil: 'networkidle' });
  assert.match(page.url(), /\/pacientes$/, 'la sesión sigue abierta');
  await page.getByText('Paciente Ficticio').first().waitFor();
}

try {
  log(`Descargando ${PREVIOUS}, la que ya tienen instalada`);
  const response = await fetch(PREVIOUS_URL);
  assert.ok(response.ok);
  const old = path.join(work, updates.installerName(PREVIOUS));
  fs.writeFileSync(old, Buffer.from(await response.arrayBuffer()));
  log(`Empaquetando ${current} y ${next} con un canal de prueba`);
  const installer = packageTest(current), newer = packageTest(next);

  installByHand(old);
  assert.equal(registry('DisplayVersion'), PREVIOUS);
  // La anterior usa el canal de verdad: si ya hay otra publicada, «Más tarde».
  let { app, page, origin } = await open(false);
  await page.goto(`${origin}/registro`, { waitUntil: 'networkidle' });
  await page.locator('#registro-nombre').fill('Profesional de prueba');
  await page.locator('#registro-email').fill(EMAIL);
  await page.locator('#registro-password').fill(PASSWORD);
  await page.locator('input[name="terminos"]').check();
  await page.locator('form').filter({ has: page.locator('#registro-nombre') }).locator('button[type="submit"]').click();
  await page.waitForURL(url => !url.pathname.startsWith('/registro'), { timeout: 30_000 });
  const setup = new DatabaseSync(database);
  setup.prepare('UPDATE practitioner_profile SET onboarding_completed = 1').run();
  setup.close();
  await page.goto(`${origin}/pacientes/nuevo`, { waitUntil: 'networkidle' });
  await page.locator('input[name="nombre"]').first().fill('Paciente Ficticio');
  await page.locator('form').filter({ has: page.locator('input[name="nombre"]') }).locator('button[type="submit"]').first().click();
  await until('guardar el paciente', () => saved().patients.length === 1, 30_000);
  fs.mkdirSync(path.dirname(upload), { recursive: true });
  fs.writeFileSync(upload, 'adjunto ficticio');
  await close(app);
  log(`${PREVIOUS}: cuenta, paciente y archivo ficticios creados`);

  installByHand(installer);
  assert.equal(registry('DisplayVersion'), current);
  // La primera apertura aplica las migraciones; lo que se compara son los datos ya migrados.
  ({ app, page, origin } = await open());
  assert.equal(saved().users.length, 1);
  assert.equal(saved().patients.length, 1);
  const expected = { ...saved(), keys: keysHash() };
  await checkConsultation(expected, page, origin);
  log(`${PREVIOUS} → ${current} a mano: todo sigue ahí`);

  const content = fs.readFileSync(newer);
  const notice = { version: next, date: '2026-12-24', file: path.basename(newer), bytes: content.length, sha256: createHash('sha256').update(content).digest('hex'), notes: { es: ['Prueba.'], en: ['Test.'] } };
  const search = () => app.evaluate(({ Menu }) => { const help = Menu.getApplicationMenu().items.at(-1).submenu.items; help.find(item => /Buscar actualizaciones…|Check for updates…/.test(item.label)).click(); });
  const shown = () => app.evaluate(() => globalThis.shown);

  // Firmado por otra persona: ni se descarga.
  files.set('/version.txt', updates.encodeNotice(notice, generateKeyPairSync('ed25519').privateKey));
  files.set(`/${notice.file}`, content);
  await search();
  await until('rechazar la firma ajena', async () => (await shown()).some(text => /firma|signature/.test(text)), 30_000);
  assert.ok(!requests.includes(`/${notice.file}`));
  // Aviso bueno y archivo cambiado: se descarta.
  files.set('/version.txt', updates.encodeNotice(notice, keys.privateKey));
  files.set(`/${notice.file}`, Buffer.concat([content.subarray(0, -1), Buffer.from([content.at(-1) ^ 1])]));
  await search();
  await until('rechazar el archivo cambiado', async () => (await shown()).some(text => /no coincide|does not match/.test(text)), 60_000);
  assert.equal(registry('DisplayVersion'), current);
  assert.deepEqual(fs.readdirSync(path.join(data, 'actualizaciones')), []);
  log('Una firma ajena y un archivo cambiado se rechazan');

  files.set(`/${notice.file}`, content);
  await search().catch(() => {});
  await until(`instalar la ${next}`, () => registry('DisplayVersion') === next, 300_000);
  await until('que se abra solo', running, 60_000);
  const copies = fs.readdirSync(path.join(data, 'antes-de-actualizar'));
  assert.equal(copies.length, 1);
  assert.ok(copies[0].startsWith(`${current}-`));
  const copy = path.join(data, 'antes-de-actualizar', copies[0]);
  assert.deepEqual(saved(path.join(copy, 'escuchainterna.db')).users, expected.users);
  assert.deepEqual(saved(path.join(copy, 'escuchainterna.db')).patients, expected.patients);
  assert.equal(fs.readFileSync(path.join(copy, 'uploads', 'prueba', 'adjunto.txt'), 'utf8'), 'adjunto ficticio');
  // El que se abrió solo no se puede inspeccionar: se cierra y se abre bajo control.
  await pause(15_000);
  spawnSync('taskkill', ['/IM', 'EscuchaInterna.exe', '/T']);
  await pause(5_000);
  spawnSync('taskkill', ['/IM', 'EscuchaInterna.exe', '/T', '/F']);
  await until('que se cierre', () => !running());
  ({ app, page, origin } = await open());
  assert.equal(await app.evaluate(({ app: program }) => program.getVersion()), next);
  await checkConsultation(expected, page, origin);
  assert.deepEqual(fs.readdirSync(path.join(data, 'actualizaciones')), [], 'el instalador usado se retira');
  await search();
  await until('decir que ya está al día', async () => (await shown()).some(text => text.includes(`(${next})`)), 30_000);
  await page.context().clearCookies();
  await page.goto(`${origin}/login`, { waitUntil: 'networkidle' });
  await page.locator('input[type="email"]').first().fill(EMAIL);
  await page.locator('input[type="password"]').first().fill(PASSWORD);
  await page.locator('form').filter({ has: page.locator('input[type="password"]') }).locator('button[type="submit"]').first().click();
  await page.waitForURL(url => !url.pathname.startsWith('/login'), { timeout: 30_000 });
  await close(app);
  log(`${current} → ${next} con el actualizador: cuentas, pacientes, archivos, claves, sesión y contraseña intactos`);
} finally {
  spawnSync('taskkill', ['/IM', 'EscuchaInterna.exe', '/T', '/F']);
  channelServer.closeAllConnections();
  channelServer.close();
}
