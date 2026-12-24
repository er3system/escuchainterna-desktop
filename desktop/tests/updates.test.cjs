const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createHash, createPublicKey, generateKeyPairSync } = require('node:crypto');
const updates = require('../updates.cjs');

const pair = () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return { privateKey, publicKey: publicKey.export({ format: 'der', type: 'spki' }).toString('base64') };
};
const keys = pair();
const installer = Buffer.from('MZ instalador ficticio '.repeat(5000));
const notice = (change = {}) => ({ version: '0.10.0', date: '2026-12-24', file: updates.installerName(change.version ?? '0.10.0'), bytes: installer.length,
  sha256: createHash('sha256').update(installer).digest('hex'), notes: { es: ['Novedad.'], en: ['News.'] }, ...change });
const temporary = t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'escuchainterna-updates-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  return folder;
};
async function serve(t, answers) {
  const server = http.createServer((request, response) => {
    const answer = answers[request.url];
    if (typeof answer === 'function') return answer(response);
    response.writeHead(answer ? 200 : 404).end(answer);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { url: `http://127.0.0.1:${server.address().port}/version.txt`, publicKey: keys.publicKey };
}

test('las versiones se comparan por número y no por texto', () => {
  assert.ok(updates.compareVersions('0.10.0', '0.9.9') > 0);
  assert.ok(updates.compareVersions('0.9.1', '0.9.2') < 0);
  assert.equal(updates.compareVersions('1.0.0', '1.0.0'), 0);
  for (const value of ['1.0', '1.0.0-beta', '01.0.0', '', undefined]) assert.throws(() => updates.compareVersions(value, '1.0.0'), /Versión inválida/);
});

test('un aviso solo vale con la firma del proyecto y sin un byte cambiado', () => {
  const signed = updates.encodeNotice(notice(), keys.privateKey);
  assert.deepEqual(updates.decodeNotice(signed, keys.publicKey), notice());
  assert.throws(() => updates.decodeNotice(signed, pair().publicKey), /firma/);
  assert.throws(() => updates.decodeNotice(Buffer.from(signed.toString().replace('0.10.0', '0.10.1')), keys.publicKey), /firma/);
  assert.throws(() => updates.decodeNotice(Buffer.from('<!doctype html>\n<p>\n'), keys.publicKey), /no es válido/);
});

test('un aviso no puede señalar otro archivo ni otra dirección', () => {
  for (const change of [{ file: '../otro.exe' }, { file: 'https://example.com/a.exe' }, { version: '1.0' }, { bytes: 0 }, { bytes: 1e12 }, { sha256: 'abc' }, { notes: { es: ['Solo español'] } }]) {
    assert.throws(() => updates.encodeNotice({ ...notice(), ...change }, keys.privateKey), /no es válido/);
  }
});

test('solo se ofrece una versión más nueva que la instalada', async t => {
  const channel = await serve(t, { '/version.txt': updates.encodeNotice(notice(), keys.privateKey) });
  assert.equal((await updates.findUpdate({ channel, current: '0.9.2', fetch })).version, '0.10.0');
  assert.equal(await updates.findUpdate({ channel, current: '0.10.0', fetch }), null);
  assert.equal(await updates.findUpdate({ channel, current: '1.0.0', fetch }), null);
  await assert.rejects(updates.findUpdate({ channel: { ...channel, url: channel.url.replace('version', 'nada') }, current: '0.9.2', fetch }), /No se pudo consultar/);
  await assert.rejects(updates.findUpdate({ channel: { ...channel, url: 'http://example.com/version.txt' }, current: '0.9.2', fetch }), /no es válido/);
  const redirected = await serve(t, { '/version.txt': response => response.writeHead(302, { Location: 'https://example.com/' }).end() });
  await assert.rejects(updates.findUpdate({ channel: redirected, current: '0.9.2', fetch }));
  const endless = await serve(t, { '/version.txt': response => { response.writeHead(200); response.end(Buffer.alloc(70 * 1024)); } });
  await assert.rejects(updates.findUpdate({ channel: endless, current: '0.9.2', fetch }), /no es válido/);
});

test('la descarga se guarda solo si es exactamente la firmada', async t => {
  const userData = temporary(t);
  const good = await serve(t, { [`/${notice().file}`]: installer });
  let last = 0;
  const file = await updates.downloadUpdate({ channel: good, notice: notice(), userData, fetch, onProgress: value => { last = value; } });
  assert.deepEqual(fs.readFileSync(file), installer);
  assert.equal(last, 1);
  // Ya descargada: no vuelve a pedirla.
  assert.equal(await updates.downloadUpdate({ channel: good, notice: notice(), userData, fetch: () => assert.fail('no hacía falta descargar') }), file);
  fs.writeFileSync(file, 'cambiado en el disco');
  assert.equal(await updates.fileMatches(file, notice()), false);
  fs.rmSync(file);
  for (const content of [Buffer.concat([installer, installer]), installer.subarray(1), Buffer.from(installer).fill(1, 0, 1)]) {
    const bad = await serve(t, { [`/${notice().file}`]: content });
    await assert.rejects(updates.downloadUpdate({ channel: bad, notice: notice(), userData, fetch }), /no coincide/);
    assert.deepEqual(fs.readdirSync(path.dirname(file)), []);
  }
  const stopped = await serve(t, { [`/${notice().file}`]: response => { response.writeHead(200); response.write(installer.subarray(0, 100)); } });
  await assert.rejects(updates.downloadUpdate({ channel: stopped, notice: notice(), userData, fetch, stalled: 200 }));
  assert.deepEqual(fs.readdirSync(path.dirname(file)), []);
});

test('la copia previa lleva cuentas, claves y archivos, y solo se conserva la última completa', t => {
  const userData = temporary(t), workspace = path.join(userData, 'workspace');
  fs.mkdirSync(path.join(workspace, 'uploads', 'p1'), { recursive: true });
  fs.mkdirSync(path.join(workspace, 'biblioteca'));
  fs.writeFileSync(path.join(workspace, 'escuchainterna.db'), 'cuentas');
  fs.writeFileSync(path.join(workspace, 'installation-keys.bin'), 'claves');
  fs.writeFileSync(path.join(workspace, 'uploads', 'p1', 'a.pdf'), 'archivo');
  fs.writeFileSync(path.join(workspace, 'biblioteca', 'libro.pdf'), 'libro');
  const folder = path.join(userData, updates.COPIES_FOLDER);
  const copy = (version, now, validateDatabase = () => {}) => updates.copyBeforeUpdate({ userData, workspace, version, validateDatabase, now: new Date(now) });
  const first = copy('0.9.2', '2026-12-24T10:00:00Z');
  assert.deepEqual(fs.readdirSync(first).sort(), ['escuchainterna.db', 'installation-keys.bin', 'uploads']);
  assert.equal(fs.readFileSync(path.join(first, 'uploads', 'p1', 'a.pdf'), 'utf8'), 'archivo');
  // Si la nueva sale mal, la anterior y la consulta siguen intactas.
  assert.throws(() => copy('0.9.3', '2026-12-25T10:00:00Z', () => { throw new Error('dañada'); }), /dañada/);
  assert.deepEqual(fs.readdirSync(folder), [path.basename(first)]);
  fs.mkdirSync(path.join(folder, 'algo de la persona'));
  const second = copy('0.9.3', '2026-12-26T10:00:00Z');
  assert.deepEqual(fs.readdirSync(folder).sort(), [path.basename(second), 'algo de la persona'].sort());
  assert.equal(fs.readFileSync(path.join(workspace, 'escuchainterna.db'), 'utf8'), 'cuentas');
  assert.equal(fs.readFileSync(path.join(workspace, 'biblioteca', 'libro.pdf'), 'utf8'), 'libro');
});

test('al abrir se retiran los instaladores usados y nada más', t => {
  const userData = temporary(t), folder = path.join(userData, updates.DOWNLOADS_FOLDER);
  updates.cleanDownloads(userData, '0.9.2');
  fs.mkdirSync(folder);
  for (const name of [updates.installerName('0.9.1'), updates.installerName('0.9.2'), updates.installerName('0.9.3'), `${updates.installerName('0.9.4')}.partial`, 'notas.txt']) fs.writeFileSync(path.join(folder, name), '');
  updates.cleanDownloads(userData, '0.9.2');
  assert.deepEqual(fs.readdirSync(folder).sort(), [updates.installerName('0.9.3'), 'notas.txt'].sort());
});

test('buscar al abrir viene activado, se recuerda si se apaga y «Más tarde» dura un día', t => {
  const file = path.join(temporary(t), 'updates.json');
  const preferences = new updates.UpdatePreferences(file, fs.writeFileSync);
  assert.equal(preferences.read().automatic, true);
  preferences.save({ automatic: false });
  preferences.postpone('0.10.0', 1000);
  assert.equal(preferences.read().automatic, false);
  assert.equal(preferences.isPostponed('0.10.0', 2000), true);
  assert.equal(preferences.isPostponed('0.10.1', 2000), false);
  assert.equal(preferences.isPostponed('0.10.0', 1000 + 25 * 60 * 60 * 1000), false);
  fs.writeFileSync(file, 'roto');
  assert.equal(preferences.read().automatic, true);
});

test('el programa lleva el canal oficial con una clave Ed25519 y guarda antes de instalar', () => {
  const channel = require('../update-channel.json');
  assert.deepEqual(Object.keys(channel), ['url', 'publicKey']);
  assert.match(channel.url, /^https:\/\/[a-z0-9.-]+\/version\.txt$/);
  assert.equal(createPublicKey({ key: Buffer.from(channel.publicKey, 'base64'), format: 'der', type: 'spki' }).asymmetricKeyType, 'ed25519');
  const files = require('../electron-builder.cjs').files;
  for (const file of ['updates.cjs', 'update-channel.json']) assert.ok(files.includes(file), file);
  const install = /async function installUpdate[\s\S]*?\n}\r?\n/.exec(fs.readFileSync(path.join(__dirname, '..', 'main.cjs'), 'utf8'))[0];
  const order = ['saveBeforeLeaving()', 'stopCurrentServer()', 'copyBeforeUpdate(', 'requireSignedFile(', 'spawn('].map(step => install.indexOf(step));
  assert.ok(order.every((position, index) => position > (order[index - 1] ?? -1)), String(order));
});
