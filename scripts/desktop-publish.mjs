/**
 * Publica una versión del programa en Cloudflare R2 (docs/desktop-updates.md).
 *
 *   node scripts/desktop-publish.mjs clave <carpeta fuera del repositorio>
 *   node scripts/desktop-publish.mjs publicar --instalador <exe> --clave <clave-privada.pem> --novedades <json> [--ensayo]
 *
 * Primero sube el instalador, comprueba que se descarga igual y solo al final cambia el aviso:
 * los programas instalados nunca oyen hablar de una versión que no se pueda descargar.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import updates from '../desktop/updates.cjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const channel = JSON.parse(fs.readFileSync(path.join(root, 'desktop', 'update-channel.json'), 'utf8'));
const BUCKET = 'escuchainterna-descargas';
const WRANGLER = 'wrangler@4';
const publicText = key => createPublicKey(key).export({ format: 'der', type: 'spki' }).toString('base64');

function createKey(folder) {
  if (!folder) throw new Error('Indica una carpeta fuera del repositorio.');
  const target = path.resolve(folder);
  if (!path.relative(root, target).startsWith('..') && !path.isAbsolute(path.relative(root, target))) throw new Error('La clave privada no puede vivir en el repositorio.');
  fs.mkdirSync(target, { recursive: true });
  const { privateKey } = generateKeyPairSync('ed25519');
  // `wx`: una clave que ya existe no se pisa; sin ella los programas instalados no aceptarían más versiones.
  fs.writeFileSync(path.join(target, 'clave-privada.pem'), privateKey.export({ format: 'pem', type: 'pkcs8' }), { flag: 'wx', mode: 0o600 });
  fs.writeFileSync(path.join(target, 'LEEME.txt'), 'Clave que firma las actualizaciones de EscuchaInterna.\r\n\r\nNo la compartas ni la subas a internet: quien la tenga puede publicar versiones en tu nombre.\r\nGuarda una copia en un lugar seguro. Si se pierde, los programas ya instalados no aceptarán\r\nmás actualizaciones y habrá que instalar a mano una versión con otra clave.\r\n');
  console.log(`Clave pública (desktop/update-channel.json): ${publicText(privateKey)}`);
}

function upload(name, file, type) {
  const quoted = process.platform === 'win32' ? `"${file}"` : file;
  const result = spawnSync('npx', ['--yes', WRANGLER, 'r2', 'object', 'put', `${BUCKET}/${name}`, '--file', quoted, '--content-type', type, '--remote'], { stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.status !== 0) throw new Error(`No se pudo subir ${name} a R2.`);
}

async function publicHash(name) {
  const response = await fetch(new URL(name, channel.url), { cache: 'no-store', redirect: 'error' });
  if (response.status === 404) { await response.body?.cancel(); return null; }
  if (!response.ok) throw new Error(`El servidor de descargas respondió ${response.status}.`);
  const hash = createHash('sha256');
  for await (const chunk of response.body) hash.update(chunk);
  return hash.digest('hex');
}

async function publish({ instalador, clave, novedades, ensayo }) {
  if (!instalador || !clave || !novedades) throw new Error('Faltan --instalador, --clave o --novedades.');
  const version = JSON.parse(fs.readFileSync(path.join(root, 'desktop', 'package.json'), 'utf8')).version;
  if (path.basename(instalador) !== updates.installerName(version)) throw new Error(`El instalador debe llamarse ${updates.installerName(version)}, la versión de este código.`);
  const content = fs.readFileSync(instalador);
  if (content.subarray(0, 2).toString('latin1') !== 'MZ') throw new Error('El instalador no es un programa de Windows.');
  const privateKey = createPrivateKey(fs.readFileSync(clave));
  if (publicText(privateKey) !== channel.publicKey) throw new Error('Esta clave no es la que llevan los programas instalados.');
  const sha256 = createHash('sha256').update(content).digest('hex');
  const signed = updates.encodeNotice({ version, date: new Date().toISOString().slice(0, 10), file: path.basename(instalador), bytes: content.length, sha256, notes: JSON.parse(fs.readFileSync(novedades, 'utf8')) }, privateKey);
  updates.decodeNotice(signed, channel.publicKey);
  console.log(`Versión ${version} · ${content.length} bytes · ${sha256}`);
  if (ensayo) { console.log(signed.toString()); return; }
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'escuchainterna-publicar-'));
  try {
    const current = await fetch(channel.url, { cache: 'no-store', redirect: 'error' });
    if (current.ok) {
      const published = updates.decodeNotice(Buffer.from(await current.arrayBuffer()), channel.publicKey);
      if (updates.compareVersions(version, published.version) < 0) throw new Error(`Ya está publicada la ${published.version}, más nueva.`);
    } else if (current.status !== 404) throw new Error(`El servidor de descargas respondió ${current.status}.`);
    const existing = await publicHash(path.basename(instalador));
    if (existing && existing !== sha256) throw new Error('Esa versión ya está publicada con otro contenido. Sube el número de versión.');
    if (!existing) upload(path.basename(instalador), path.resolve(instalador), 'application/octet-stream');
    if ((await publicHash(path.basename(instalador))) !== sha256) throw new Error('Lo que se descarga no coincide con el instalador. El aviso no se ha cambiado.');
    const notice = path.join(temporary, 'version.txt');
    fs.writeFileSync(notice, signed);
    upload('version.txt', notice, 'text/plain');
    const seen = await updates.findUpdate({ channel, current: '0.0.0', fetch });
    if (seen?.version !== version || seen.sha256 !== sha256) throw new Error('El aviso publicado no es el esperado. Revísalo antes de anunciar la versión.');
    console.log(`Publicada la ${version}: los programas instalados ya la ven.`);
  } finally { fs.rmSync(temporary, { recursive: true, force: true }); }
}

const [command, ...rest] = process.argv.slice(2);
if (command === 'clave') createKey(rest[0]);
else if (command === 'publicar') await publish(parseArgs({ args: rest, options: { instalador: { type: 'string' }, clave: { type: 'string' }, novedades: { type: 'string' }, ensayo: { type: 'boolean' } } }).values);
else throw new Error('Usa «clave» o «publicar». Consulta docs/desktop-updates.md.');
