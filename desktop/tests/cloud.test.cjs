const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { CloudConsultation, newRecoveryCode, parseRecoveryCode, expendable, clearLocal } = require('../cloud.cjs');
const { CloudDesk, STAGING_PREFIX } = require('../cloud-desk.cjs');
const { packConsultation } = require('../cloud-pack.cjs');
const { cloudClients } = require('../cloud-clients.cjs');
const { GRAPH_CHUNK } = require('../cloud-providers.cjs');
const { loadSecrets } = require('../storage.cjs');
const { validateDatabase, databaseFingerprint, snapshotDatabase, countAccounts } = require('../runtime.cjs');
const { TEXTS } = require('../texts.cjs');
const { fakeCloud } = require('./FakeCloud.cjs');

const CLIENTS = { google: { id: '123456789-prueba.apps.googleusercontent.com', secret: 'secreto-ficticio' }, microsoft: { id: '11111111-2222-4333-8444-555555555555', secret: '' } };
function office(t, provider) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ei-nube-')), resources = path.join(root, 'resources');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(resources, 'node'), { recursive: true });
  fs.symlinkSync(process.execPath, path.join(resources, 'node', 'node.exe'));
  const cloud = fakeCloud(provider);
  function computer(name, { patients = null, version = '0.10.0' } = {}) {
    const userData = path.join(root, name), workspace = path.join(userData, 'workspace');
    fs.mkdirSync(userData, { recursive: true });
    const safeStorage = { isEncryptionAvailable: () => true, encryptString: value => Buffer.from(`${name}:${Buffer.from(value).toString('base64')}`), decryptString: value => { assert.ok(value.toString().startsWith(`${name}:`)); return Buffer.from(value.toString().slice(name.length + 1), 'base64').toString(); } };
    const file = path.join(workspace, 'escuchainterna.db');
    const pc = { userData, workspace, asked: [], codes: [], answers: [], answerCode: () => null, running: true, waits: 0 };
    pc.sql = (query, ...values) => { const db = new DatabaseSync(file); try { return db.prepare(query).all(...values); } finally { db.close(); } };
    pc.patients = () => pc.sql('SELECT content FROM patients ORDER BY content').map(row => row.content);
    pc.write = content => pc.sql('INSERT INTO patients VALUES (?)', content);
    let secrets = null;
    if (!fs.existsSync(path.join(userData, 'cloud.bin'))) {
      secrets = loadSecrets(workspace, safeStorage);
      const db = new DatabaseSync(file);
      db.exec('PRAGMA journal_mode=WAL; CREATE TABLE users(id TEXT); CREATE TABLE patients(content TEXT); CREATE TABLE platform_settings(value TEXT);');
      if (patients) { db.exec("INSERT INTO users VALUES ('cuenta')"); for (const content of patients) db.prepare('INSERT INTO patients VALUES (?)').run(content); }
      db.close();
    }
    pc.consultation = new CloudConsultation({ configFile: path.join(userData, 'cloud.bin'), safeStorage, clients: CLIENTS, fetch: cloud.fetch, version });
    const account = pc.consultation.accounts;
    pc.consultation.accounts = options => account({ ...options, wait: async () => {} });
    pc.desk = new CloudDesk({
      cloud: pc.consultation, userData, workspace, safeStorage, secrets: () => secrets ??= loadSecrets(workspace, safeStorage),
      database: { snapshot: (from, to) => snapshotDatabase(resources, from, to), fingerprint: value => databaseFingerprint(resources, value), validate: value => validateDatabase(resources, value), accounts: value => countAccounts(resources, value) },
      runJob: async data => packConsultation(structuredClone(data)),
      ask: async options => { pc.asked.push(options); return pc.answers.length ? pc.answers.shift() : 0; },
      codeWindow: async options => { pc.codes.push(options); return options.purpose === 'new' ? 'done' : pc.answerCode(options); },
      wait: () => { pc.waits++; return { close: () => {}, pressed: pc.skip ?? new Promise(() => {}) }; },
      openBrowser: cloud.browser, page: ok => String(ok), pause: async () => { pc.running = false; return true; }, resume: async () => { secrets = loadSecrets(workspace, safeStorage); pc.running = true; },
      openScreen: async () => {}, texts: () => ({ ...TEXTS.es.cloud, cancel: 'Cancelar' }), said: error => error.message,
    });
    return pc;
  }
  /** Primera PC con la nube ya conectada. */
  async function connected(mode = 'mixto') {
    const pc = computer('A', { patients: ['Ana'] });
    await pc.desk.connect({ provider, mode });
    return { pc, code: pc.codes[0].code };
  }
  async function second(code, mode = 'mixto') {
    const pc = computer('B'); pc.answerCode = () => code;
    await pc.desk.connect({ provider, mode });
    return pc;
  }
  return { root, cloud, computer, connected, second };
}

for (const provider of ['google', 'microsoft']) {
  test(`${provider}: conectar sube la consulta cifrada y otra PC la abre con el código`, async t => {
    const { cloud, connected, second } = office(t, provider), { pc, code } = await connected();
    const status = pc.desk.status();
    assert.deepEqual([status.connected, status.state, status.account, status.mode], [true, 'al-dia', 'psicologa@example.test', 'mixto']);
    assert.equal(cloud.copies().length, 1);
    for (const file of cloud.files.values()) for (const secret of ['Ana', code, 'psicologa']) assert.ok(!file.bytes.includes(secret), secret);
    assert.ok(!cloud.requests.some(request => request.url.includes(code)));
    assert.match(cloud.scope, provider === 'google' ? /drive\.file$/ : /Files\.ReadWrite\.AppFolder$/);
    assert.match(cloud.redirect, provider === 'google' ? /^http:\/\/127\.0\.0\.1:\d+\/$/ : /^http:\/\/localhost:\d+$/);
    const other = await second(code.toLowerCase().replaceAll('-', ' '));
    assert.deepEqual(other.patients(), ['Ana']);
    assert.equal(other.running, true);
    assert.deepEqual(fs.readdirSync(other.userData).sort(), ['cloud.bin', 'workspace']);
  });

  test(`${provider}: los cambios van y vienen entre dos PCs sin preguntar`, async t => {
    const { cloud, connected, second } = office(t, provider), { pc, code } = await connected(), other = await second(code);
    pc.write('Bruno'); await pc.desk.syncNow();
    assert.equal(cloud.copies().length, 2);
    await pc.desk.syncNow();
    assert.equal(cloud.copies().length, 2, 'sin cambios no se sube nada');
    assert.equal(await other.desk.opening(), true);
    assert.deepEqual(other.patients(), ['Ana', 'Bruno']);
    other.write('Carla'); await other.desk.closing();
    await pc.desk.opening();
    assert.deepEqual(pc.patients(), ['Ana', 'Bruno', 'Carla']);
    assert.equal(pc.asked.length + other.asked.length, 0);
    assert.ok(!fs.readdirSync(pc.userData).some(name => name.includes('previous') || name.startsWith(STAGING_PREFIX)));
  });

  test(`${provider}: solo en la nube deja la PC vacía al cerrar y la trae al abrir`, async t => {
    const { connected } = office(t, provider), { pc } = await connected('nube');
    pc.write('Bruno');
    fs.mkdirSync(path.join(pc.workspace, 'uploads')); fs.writeFileSync(path.join(pc.workspace, 'uploads', 'informe.txt'), 'adjunto');
    fs.mkdirSync(path.join(pc.userData, require('../updates.cjs').COPIES_FOLDER, 'copia'), { recursive: true });
    await pc.desk.closing();
    assert.deepEqual(fs.readdirSync(pc.userData), ['cloud.bin']);
    assert.equal(await pc.desk.opening(), true);
    assert.deepEqual(pc.patients(), ['Ana', 'Bruno']);
    assert.equal(fs.readFileSync(path.join(pc.workspace, 'uploads', 'informe.txt'), 'utf8'), 'adjunto');
    assert.equal(pc.consultation.config().away, false);
  });

  test(`${provider}: sin espacio o sin permiso lo dice y conserva la consulta`, async t => {
    const { cloud, connected } = office(t, provider), { pc } = await connected();
    pc.write('Bruno'); cloud.full = true;
    assert.equal((await pc.desk.syncNow()).state, 'llena');
    cloud.full = false; cloud.revoked = true; pc.consultation.current = null;
    assert.equal((await pc.desk.syncNow()).state, 'reconectar');
    await pc.desk.reconnect();
    assert.equal((await pc.desk.syncNow()).state, 'al-dia');
    assert.equal(cloud.copies().length, 2);
    assert.deepEqual(pc.patients(), ['Ana', 'Bruno']);
  });
}

test('si dos PCs escriben a la vez decide la persona y nada se pierde en silencio', async t => {
  const { connected, second } = office(t, 'google'), { pc, code } = await connected(), other = await second(code);
  pc.write('Bruno'); other.write('Carla');
  await pc.desk.syncNow();
  const status = await other.desk.syncNow();
  assert.equal(status.state, 'elegir'); assert.equal(status.copies.length, 1); assert.equal(status.copies[0].thisDevice, false);
  await other.desk.choose(status.copies[0].id);
  assert.deepEqual(other.patients(), ['Ana', 'Carla'], 'cancelar no cambia nada');
  other.answers = [1];
  await other.desk.choose(status.copies[0].id);
  assert.deepEqual(other.patients(), ['Ana', 'Bruno']);
  const kept = fs.readdirSync(other.userData).find(name => name.startsWith('workspace.previous-'));
  const db = new DatabaseSync(path.join(other.userData, kept, 'escuchainterna.db'));
  assert.equal(db.prepare("SELECT count(*) n FROM patients WHERE content='Carla'").get().n, 1); db.close();
});

test('elegir la de esta PC la convierte en la vigente para todas', async t => {
  const { connected, second } = office(t, 'google'), { pc, code } = await connected(), other = await second(code);
  pc.write('Bruno'); other.write('Carla');
  await pc.desk.syncNow(); await other.desk.syncNow();
  other.answers = [1]; await other.desk.choose('esta-pc');
  assert.equal(other.desk.status().state, 'al-dia');
  // La barra de la consulta solo recibe la nube y si la copia está al día: ni cuenta ni copias.
  assert.deepEqual(other.desk.summary(), { provider: other.desk.status().provider, saved: true });
  assert.equal((await pc.desk.syncNow()).state, 'traer');
  pc.answers = [1]; await pc.desk.choose(pc.desk.status().copies[0].id);
  assert.deepEqual(pc.patients(), ['Ana', 'Carla']);
});

test('dos subidas simultáneas quedan como dos versiones y se pregunta', async t => {
  const { connected, second } = office(t, 'google'), { pc, code } = await connected(), other = await second(code);
  pc.write('Bruno'); other.write('Carla');
  const packedA = await pc.desk.pack(null, code), packedB = await other.desk.pack(null, code);
  const inspect = other.consultation.inspect.bind(other.consultation), before = await inspect();
  await pc.consultation.publish(packedA);
  other.consultation.inspect = async () => before;
  await other.consultation.publish(packedB);
  other.consultation.inspect = inspect;
  for (const computer of [pc, other]) {
    const status = await computer.desk.syncNow();
    assert.equal(status.state, 'elegir'); assert.equal(status.copies.length, 1);
  }
  pc.answers = [1]; await pc.desk.choose(pc.desk.status().copies[0].id); await pc.desk.syncNow();
  assert.equal((await pc.consultation.inspect()).heads.length, 1);
});

test('una subida que no llegó a anotarse se reconoce al volver', async t => {
  const { cloud, connected } = office(t, 'google'), { pc } = await connected();
  const before = pc.consultation.config();
  pc.write('Bruno'); await pc.desk.syncNow();
  pc.consultation.save({ base: before.base, baseline: before.baseline, known: before.known });
  assert.equal((await pc.desk.syncNow()).state, 'al-dia');
  assert.equal(cloud.copies().length, 2);
});

test('sin internet se trabaja igual en modo mixto y se sube después', async t => {
  const { cloud, connected } = office(t, 'google'), { pc } = await connected();
  cloud.online = false; pc.write('Bruno');
  assert.equal(await pc.desk.opening(), true);
  assert.equal((await pc.desk.syncNow()).state, 'sin-conexion');
  await pc.desk.closing();
  assert.equal(pc.asked.length, 0);
  assert.deepEqual(pc.patients(), ['Ana', 'Bruno']);
  cloud.online = true;
  assert.equal((await pc.desk.syncNow()).state, 'al-dia');
  assert.equal(cloud.copies().length, 2);
});

test('solo en la nube nunca borra la consulta si la copia no se pudo subir o comprobar', async t => {
  const { cloud, connected } = office(t, 'google'), { pc } = await connected('nube');
  cloud.online = false; pc.write('Bruno');
  await pc.desk.closing();
  assert.equal(pc.asked.length, 1);
  assert.deepEqual(pc.patients(), ['Ana', 'Bruno']);
  cloud.online = true;
  // La nube guarda la copia pero al volver a bajarla no es la misma.
  const inner = cloud.fetch; let damage = false;
  pc.consultation.fetch = async (url, options) => { const response = await inner(url, options); return damage && url.includes('alt=media') && !options.headers.Range ? new Response(Buffer.alloc(500)) : response; };
  pc.consultation.current = null; damage = true;
  await pc.desk.closing();
  assert.equal(pc.asked.length, 2);
  assert.deepEqual(pc.patients(), ['Ana', 'Bruno']);
  // «Cerrar sin esperar» también la deja en la PC.
  damage = false; pc.skip = Promise.resolve();
  await pc.desk.closing(); await pc.desk.queue;
  assert.deepEqual(pc.patients(), ['Ana', 'Bruno']);
});

test('solo en la nube no abre una consulta vacía si no puede traer la suya', async t => {
  const { cloud, connected } = office(t, 'google'), { pc } = await connected('nube');
  await pc.desk.closing();
  cloud.online = false;
  assert.equal(await pc.desk.opening(), false);
  assert.equal(fs.existsSync(pc.workspace), false);
  cloud.online = true;
  const files = new Map(cloud.files); cloud.files.clear();
  assert.equal(await pc.desk.opening(), false);
  assert.match(pc.asked.at(-1).message, /No encontramos tu consulta/);
  for (const [id, file] of files) cloud.files.set(id, file);
  // El permiso caducó: se vuelve a dar desde el mismo aviso.
  cloud.revoked = true; pc.consultation.current = null; pc.answers = [1];
  assert.equal(await pc.desk.opening(), true);
  assert.deepEqual(pc.patients(), ['Ana']);
});

test('el código equivocado, la cancelación y el permiso incompleto no cambian nada', async t => {
  const { cloud, computer, connected } = office(t, 'google'), fresh = computer('C', { patients: ['Zoe'] });
  cloud.deny = true; await assert.rejects(fresh.desk.connect({ provider: 'google', mode: 'mixto' }), /No se dio el permiso/);
  cloud.deny = false; cloud.partial = true; await assert.rejects(fresh.desk.connect({ provider: 'google', mode: 'mixto' }), /Falta marcar el permiso/);
  cloud.partial = false;
  const blank = computer('D'); await assert.rejects(blank.desk.connect({ provider: 'google', mode: 'mixto' }), /no hay una consulta guardada/);
  assert.equal(cloud.files.size, 0);
  const { code } = await connected();
  const tries = [newRecoveryCode(), null]; fresh.answerCode = () => tries.shift();
  const status = await fresh.desk.connect({ provider: 'google', mode: 'mixto' });
  assert.equal(status.connected, false);
  assert.match(fresh.codes[1].error, /Ese código no abre/);
  assert.deepEqual(fresh.patients(), ['Zoe']);
  // Otra consulta distinta en la misma cuenta: no se reemplaza ninguna sin preguntar.
  fresh.answerCode = () => code;
  assert.equal((await fresh.desk.connect({ provider: 'google', mode: 'mixto' })).state, 'elegir');
  assert.deepEqual(fresh.patients(), ['Zoe']);
  assert.equal(cloud.copies().length, 1);
});

test('sin el código se puede empezar una copia nueva sin tocar la que había', async t => {
  const { cloud, computer, connected } = office(t, 'google'); await connected();
  const other = computer('C', { patients: ['Zoe'] }); other.answerCode = () => 'lost'; other.answers = [1];
  assert.equal((await other.desk.connect({ provider: 'google', mode: 'mixto' })).state, 'al-dia');
  assert.equal(cloud.copies().length, 2);
  assert.equal((await other.consultation.inspect()).copies.length, 1);
});

test('una PC con el programa sin actualizar no recibe una consulta más nueva', async t => {
  const { computer, connected } = office(t, 'google'), { code } = await connected();
  const old = computer('B', { version: '0.9.9' }); old.answerCode = () => code;
  await assert.rejects(old.desk.connect({ provider: 'google', mode: 'mixto' }), /Actualiza el programa/);
  assert.equal(old.desk.status().connected, false);
  assert.equal(old.desk.summary(), null);
});

test('OneDrive recibe las copias grandes por partes', async t => {
  const { cloud, connected } = office(t, 'microsoft'), { pc } = await connected();
  cloud.chunks = 0;
  const account = pc.consultation.account();
  await account.upload('grande.eicloud', Buffer.alloc(GRAPH_CHUNK * 2 + 5, 1));
  assert.equal(cloud.chunks, 3);
});

test('se retiran las copias viejas y se conservan las recientes, las diarias y las semanales', () => {
  const now = Date.parse('2026-12-25T12:00:00.000Z');
  const copies = Array.from({ length: 24 * 100 }, (_, hours) => ({ id: String(hours), createdAt: new Date(now - hours * 3_600_000).toISOString() }));
  const gone = new Set(expendable(copies, [copies[0]], now).map(copy => copy.id));
  const kept = copies.filter(copy => !gone.has(copy.id));
  assert.ok(kept.length >= 25 && kept.length <= 36, String(kept.length));
  assert.ok(copies.slice(0, 10).every(copy => !gone.has(copy.id)));
  assert.ok(kept.some(copy => now - Date.parse(copy.createdAt) > 45 * 86_400_000));
  assert.ok(kept.every(copy => now - Date.parse(copy.createdAt) <= 60 * 86_400_000));
  assert.deepEqual(expendable(copies.slice(-1), copies.slice(-1), now), []);
});

test('retirar copias no confunde a las PCs que siguen al día', async t => {
  const { cloud, connected, second } = office(t, 'google'), { pc, code } = await connected(), other = await second(code);
  for (let number = 0; number < 14; number++) { pc.write(`P${number}`); await pc.desk.syncNow(); }
  assert.ok(cloud.copies().length <= 11);
  other.consultation.save({ savedAt: '2026-01-01T00:00:00.000Z' });
  await other.desk.opening();
  assert.equal(other.patients().length, 15); assert.equal(other.asked.length, 0);
});

test('el código de recuperación tolera cómo se escribe y no admite otra cosa', () => {
  const code = newRecoveryCode();
  assert.match(code, /^([A-Z2-9]{5}-){5}[A-Z2-9]{5}$/);
  assert.notEqual(code, newRecoveryCode());
  assert.equal(parseRecoveryCode(` ${code.toLowerCase().replaceAll('-', ' ')} `), code);
  for (const value of ['', null, code.slice(1), code.replace(/^./, '0')]) assert.equal(parseRecoveryCode(value), null);
});

test('solo se ofrecen las nubes registradas en el instalador y la limpieza no sale de sus carpetas', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ei-clientes-')); t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const file = path.join(folder, 'clientes.json');
  assert.deepEqual(cloudClients(file), {});
  fs.writeFileSync(file, JSON.stringify({ google: { id: 'otra-cosa' }, microsoft: CLIENTS.microsoft }));
  assert.deepEqual(Object.keys(cloudClients(file)), ['microsoft']);
  assert.throws(() => clearLocal({ userData: folder, workspace: path.dirname(folder), copiesFolder: 'x' }));
  assert.equal(fs.existsSync(folder), true);
});
