// Actualizaciones del programa. Se pregunta a una sola dirección (`update-channel.json`) si hay
// versión nueva, y nada se instala sin la firma del proyecto: la clave pública va dentro del
// programa y la privada no está ni en el repositorio ni en el servidor de descargas.
// No importa Electron para poder probarse con node:test.
const fs = require('node:fs');
const path = require('node:path');
const { createHash, createPublicKey, sign, verify } = require('node:crypto');

const HEADER = 'EscuchaInterna-version-1';
const VERSION = /^(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})$/;
const MAX_NOTICE_BYTES = 64 * 1024;
const MAX_INSTALLER_BYTES = 600 * 1024 * 1024;
const COPIES_FOLDER = 'antes-de-actualizar';
const DOWNLOADS_FOLDER = 'actualizaciones';
const NOTICE_TIMEOUT_MS = 15_000;
// Una descarga lenta vale; una parada, no.
const STALLED_MS = 60_000;
const DAY_MS = 24 * 60 * 60 * 1000;

const installerName = version => `EscuchaInterna-${version}-Windows-x64.exe`;

/** Positivo si `first` es más nueva que `second`. */
function compareVersions(first, second) {
  const [a, b] = [first, second].map(value => {
    const parts = VERSION.exec(value);
    if (!parts) throw new Error('Versión inválida.');
    return parts.slice(1).map(Number);
  });
  const different = a.findIndex((part, index) => part !== b[index]);
  return different < 0 ? 0 : a[different] - b[different];
}

function validateNotice(notice) {
  const lines = value => Array.isArray(value) && value.length > 0 && value.length <= 12 && value.every(line => typeof line === 'string' && line.trim() && line.length <= 300);
  if (!notice || typeof notice !== 'object' || !VERSION.test(notice.version) || notice.file !== installerName(notice.version)
    || !Number.isSafeInteger(notice.bytes) || notice.bytes <= 0 || notice.bytes > MAX_INSTALLER_BYTES
    || !/^[a-f0-9]{64}$/.test(notice.sha256) || !/^\d{4}-\d{2}-\d{2}$/.test(notice.date)
    || !lines(notice.notes?.es) || !lines(notice.notes?.en)) throw new Error('El aviso de versión no es válido.');
  return { version: notice.version, date: notice.date, file: notice.file, bytes: notice.bytes, sha256: notice.sha256, notes: { es: notice.notes.es, en: notice.notes.en } };
}

/** Aviso firmado: cabecera, firma Ed25519 en base64 y, desde la tercera línea, el JSON tal como se firmó. */
function encodeNotice(notice, privateKey) {
  const content = Buffer.from(`${JSON.stringify(validateNotice(notice), null, 2)}\n`);
  const signature = sign(null, Buffer.concat([Buffer.from(`${HEADER}\n`), content]), privateKey);
  return Buffer.concat([Buffer.from(`${HEADER}\n${signature.toString('base64')}\n`), content]);
}

function decodeNotice(bytes, publicKey) {
  const first = bytes.indexOf(10), second = bytes.indexOf(10, first + 1);
  if (first < 0 || second < 0 || bytes.subarray(0, first).toString() !== HEADER) throw new Error('El aviso de versión no es válido.');
  const key = createPublicKey({ key: Buffer.from(publicKey, 'base64'), format: 'der', type: 'spki' });
  const signature = Buffer.from(bytes.subarray(first + 1, second).toString(), 'base64');
  const content = bytes.subarray(second + 1);
  if (key.asymmetricKeyType !== 'ed25519' || !verify(null, Buffer.concat([Buffer.from(`${HEADER}\n`), content]), key, signature)) throw new Error('La firma de la actualización no es válida.');
  let notice;
  try { notice = JSON.parse(content.toString('utf8')); } catch { throw new Error('El aviso de versión no es válido.'); }
  return validateNotice(notice);
}

function channelUrl(channel) {
  const url = new URL(channel.url);
  // La dirección local solo la usa la verificación, con su propia clave.
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === '127.0.0.1')) throw new Error('El aviso de versión no es válido.');
  return url;
}

/** La versión nueva, o `null` si ya se tiene la última. */
async function findUpdate({ channel, current, fetch: request }) {
  const response = await request(channelUrl(channel).href, { redirect: 'error', cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(NOTICE_TIMEOUT_MS) });
  if (!response.ok) throw new Error('No se pudo consultar si hay una versión nueva.');
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > MAX_NOTICE_BYTES) throw new Error('El aviso de versión no es válido.');
    chunks.push(chunk);
  }
  const notice = decodeNotice(Buffer.concat(chunks), channel.publicKey);
  return compareVersions(notice.version, current) > 0 ? notice : null;
}

async function fileMatches(file, notice) {
  try { if (fs.statSync(file).size !== notice.bytes) return false; } catch { return false; }
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex') === notice.sha256;
}

async function requireSignedFile(file, notice) {
  if (!(await fileMatches(file, notice))) throw new Error('La descarga no coincide con la versión firmada.');
}

/** Descarga el instalador y devuelve su ruta solo si es exactamente el que se firmó. */
async function downloadUpdate({ channel, notice, userData, fetch: request, onProgress = () => {}, stalled = STALLED_MS }) {
  const folder = path.join(userData, DOWNLOADS_FOLDER);
  const destination = path.join(folder, notice.file);
  fs.mkdirSync(folder, { recursive: true });
  if (await fileMatches(destination, notice)) return destination;
  const partial = `${destination}.partial`;
  const abort = new AbortController();
  let timer;
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => abort.abort(), stalled); };
  const output = await fs.promises.open(partial, 'w');
  try {
    alive();
    const response = await request(new URL(notice.file, channelUrl(channel)).href, { redirect: 'error', cache: 'no-store', credentials: 'omit', signal: abort.signal });
    if (!response.ok) throw new Error('No se pudo descargar la actualización.');
    const hash = createHash('sha256');
    let bytes = 0;
    for await (const chunk of response.body) {
      alive();
      bytes += chunk.length;
      if (bytes > notice.bytes) throw new Error('La descarga no coincide con la versión firmada.');
      hash.update(chunk);
      await output.writeFile(chunk);
      onProgress(bytes / notice.bytes);
    }
    if (bytes !== notice.bytes || hash.digest('hex') !== notice.sha256) throw new Error('La descarga no coincide con la versión firmada.');
    await output.sync();
    await output.close();
    fs.renameSync(partial, destination);
    return destination;
  } catch (error) {
    await output.close().catch(() => {});
    fs.rmSync(partial, { force: true });
    throw error;
  } finally { clearTimeout(timer); }
}

/** Retira los instaladores ya usados. Solo toca la carpeta de descargas del programa. */
function cleanDownloads(userData, current) {
  const folder = path.join(userData, DOWNLOADS_FOLDER);
  let names;
  try { names = fs.readdirSync(folder); } catch { return; }
  for (const name of names) {
    const version = /^EscuchaInterna-(\d+\.\d+\.\d+)-Windows-x64\.exe(\.partial)?$/.exec(name);
    if (!version || !VERSION.test(version[1])) continue;
    if (version[2] || compareVersions(version[1], current) <= 0) {
      try { fs.rmSync(path.join(folder, name), { force: true }); } catch { /* Se retira en el próximo inicio. */ }
    }
  }
}

/**
 * Copia de la consulta con el servidor ya parado: base de datos, claves y archivos de pacientes.
 * Queda una sola, la de la última actualización; la anterior se retira cuando la nueva está
 * completa y comprobada. La biblioteca no se copia: el instalador y las migraciones no la tocan.
 */
function copyBeforeUpdate({ userData, workspace, version, validateDatabase, now = new Date() }) {
  const folder = path.join(userData, COPIES_FOLDER);
  const name = `${version}-${now.toISOString().replace(/[:.]/g, '-')}`;
  const staged = path.join(folder, `${name}.partial`), destination = path.join(folder, name);
  const library = path.join(workspace, 'biblioteca');
  fs.mkdirSync(folder, { recursive: true });
  try {
    fs.cpSync(workspace, staged, { recursive: true, errorOnExist: true, force: false, preserveTimestamps: true, filter: source => path.resolve(source) !== library });
    validateDatabase(path.join(staged, 'escuchainterna.db'));
    fs.renameSync(staged, destination);
  } catch (error) {
    fs.rmSync(staged, { recursive: true, force: true });
    throw error;
  }
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name !== name && /^\d+\.\d+\.\d+-\d{4}-\d{2}-\d{2}T[\d-]+Z(\.partial)?$/.test(entry.name)) {
      try { fs.rmSync(path.join(folder, entry.name), { recursive: true, force: true }); } catch { /* Una copia de más no estorba. */ }
    }
  }
  return destination;
}

/** Preferencias de este equipo: buscar al abrir (de fábrica, sí) y la versión aplazada. */
class UpdatePreferences {
  constructor(file, writeFile) { this.file = file; this.writeFile = writeFile; }
  read() {
    try {
      const value = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      return { automatic: value.automatic !== false, postponed: VERSION.test(value.postponed?.version) && Number.isFinite(value.postponed.until) ? value.postponed : null };
    } catch { return { automatic: true, postponed: null }; }
  }
  save(change) { this.writeFile(this.file, Buffer.from(JSON.stringify({ ...this.read(), ...change }))); }
  postpone(version, now = Date.now()) { this.save({ postponed: { version, until: now + DAY_MS } }); }
  isPostponed(version, now = Date.now()) {
    const { postponed } = this.read();
    return postponed?.version === version && now < postponed.until && postponed.until - now <= DAY_MS;
  }
}

// Los mismos argumentos con los que electron-builder actualiza: sin preguntas, en la carpeta donde
// ya estaba instalado y abriendo el programa al terminar.
const INSTALLER_ARGUMENTS = ['--updated', '/S', '--force-run'];

module.exports = { COPIES_FOLDER, DOWNLOADS_FOLDER, INSTALLER_ARGUMENTS, UpdatePreferences, installerName, compareVersions, encodeNotice, decodeNotice, findUpdate, requireSignedFile, fileMatches, downloadUpdate, cleanDownloads, copyBeforeUpdate };
