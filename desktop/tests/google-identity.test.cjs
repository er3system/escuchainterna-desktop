const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHmac } = require('node:crypto');
const { CloudConsultation } = require('../cloud.cjs');
const { CloudDesk } = require('../cloud-desk.cjs');
const { isGoogleIdentitySender, signGoogleIdentity } = require('../google-identity.cjs');
const { fakeCloud } = require('./FakeCloud.cjs');

const CLIENTS = { google: { id: '123456789-prueba.apps.googleusercontent.com', secret: 'secreto-ficticio' } };
function desk(t) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'ei-google-'));
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }));
  const cloud = fakeCloud('google');
  let opened = 0;
  const safeStorage = { isEncryptionAvailable: () => true, encryptString: value => Buffer.from(value), decryptString: value => value.toString() };
  const consultation = new CloudConsultation({ configFile: path.join(userData, 'cloud.bin'), safeStorage, clients: CLIENTS, fetch: cloud.fetch, version: '0.10.0' });
  const value = new CloudDesk({ cloud: consultation, userData, workspace: path.join(userData, 'workspace'), openBrowser: address => { opened++; return cloud.browser(address); }, page: String,
    database: { accounts: () => 1 }, codeWindow: async () => null });
  return { cloud, desk: value, opened: () => opened };
}

test('entrar con Google solo pide saber quién es y no guarda ningún permiso', async t => {
  const pc = desk(t);
  assert.deepEqual(await pc.desk.identify(), { subject: 'persona-1', email: 'psicologa@example.test', files: false });
  assert.equal(pc.cloud.asked, 'openid email');
  assert.equal(pc.cloud.prompt, 'select_account');
  assert.equal(pc.desk.permission, null);
  assert.equal(pc.desk.configured(), null);
});

test('si también acepta Drive, conectar no vuelve a abrir el navegador, y solo una vez', async t => {
  const pc = desk(t);
  assert.equal((await pc.desk.identify({ files: true })).files, true);
  await pc.desk.connect({ provider: 'google', mode: 'mixto' }, '/');
  assert.equal(pc.opened(), 1);
  assert.equal(pc.desk.permission, null);
  await pc.desk.connect({ provider: 'google', mode: 'mixto' }, '/');
  assert.equal(pc.opened(), 2);
});

test('si desmarca Drive en Google, igual puede entrar', async t => {
  const pc = desk(t);
  pc.cloud.partial = true;
  assert.equal((await pc.desk.identify({ files: true })).files, false);
  assert.equal(pc.desk.permission, null);
});

test('un permiso de Drive viejo no se usa', async t => {
  const pc = desk(t);
  await pc.desk.identify({ files: true });
  pc.desk.permission.until = Date.now() - 1;
  assert.equal(pc.desk.takePermission('google'), undefined);
});

test('no se acepta una identidad de otra petición, de otro programa, vencida o sin correo comprobado', async t => {
  for (const claims of [{ nonce: 'otro' }, { nonce: undefined }, { aud: 'otro-programa' }, { iss: 'https://otro.example.test' }, { exp: Date.now() / 1000 - 1 }, { email_verified: false }, { email_verified: 'true' }, { email: undefined }, { sub: '' }]) {
    const pc = desk(t);
    pc.cloud.claims = claims;
    await assert.rejects(pc.desk.identify({ files: true }), JSON.stringify(claims));
    assert.equal(pc.desk.permission, null);
    assert.equal(pc.desk.connecting, null);
  }
});

test('cancelar o quedarse sin internet no deja nada a medias', async t => {
  const pc = desk(t);
  pc.cloud.deny = true;
  await assert.rejects(pc.desk.identify(), { code: 'canceled' });
  pc.cloud.deny = false; pc.cloud.online = false;
  await assert.rejects(pc.desk.identify(), { code: 'offline' });
  pc.cloud.online = true;
  assert.equal((await pc.desk.identify()).email, 'psicologa@example.test');
});

test('solo las pantallas de la cuenta pueden preguntar a Google y la respuesta va firmada', () => {
  const origin = 'http://127.0.0.1:4000', frame = { url: '' }, contents = { mainFrame: frame };
  const from = url => { frame.url = url; return isGoogleIdentitySender({ sender: contents, senderFrame: frame }, contents, origin); };
  for (const screen of ['/login', '/registro', '/configuracion/seguridad']) assert.equal(from(origin + screen), true);
  for (const url of [`${origin}/pacientes`, `${origin}/login/totp`, 'http://127.0.0.1:4001/login', 'https://example.test/login', '']) assert.equal(from(url), false);
  frame.url = `${origin}/login`;
  assert.equal(isGoogleIdentitySender({ sender: contents, senderFrame: { url: frame.url } }, contents, origin), false);
  const [encoded, signature] = signGoogleIdentity({ subject: 'persona-1', email: 'a@example.test' }, origin, 'secreto').split('.');
  assert.equal(signature, createHmac('sha256', 'secreto').update(`desktop-google-identity:${encoded}`).digest('base64url'));
});
