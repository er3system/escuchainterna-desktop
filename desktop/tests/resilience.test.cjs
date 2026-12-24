const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { flushPendingWork } = require('../pending-work.cjs');
const { createRestartBudget, MAX_RESTARTS, WINDOW_MS } = require('../server-recovery.cjs');
const { onUnexpectedExit, stopServer, startServer } = require('../runtime.cjs');
const { removableWorkspaces } = require('../data-location.cjs');

const page = execute => ({ isDestroyed: () => false, isCrashed: () => false, executeJavaScript: execute });

test('antes de cerrar se espera a que la página guarde; sin respuesta o con error no se da por guardado', async () => {
  assert.equal(await flushPendingWork(page(async () => true)), true);
  assert.equal(await flushPendingWork(page(async () => false)), false);
  assert.equal(await flushPendingWork(page(async () => { throw new Error('página rota'); })), false);
  assert.equal(await flushPendingWork(page(() => new Promise(() => {})), 20), false);
  assert.equal(await flushPendingWork({ isDestroyed: () => true }), true);
});

test('la ventana, el respaldo y la sincronización guardan antes de seguir', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.cjs'), 'utf8');
  for (const name of ['function requestClose', 'async function openScreen', 'async function useDriveFolder', 'async function synchronize', 'async function backup']) {
    const start = main.indexOf(name);
    assert.ok(start > 0 && main.slice(start, start + 700).includes('saveBeforeLeaving()'), name);
  }
});

test('se deja de reintentar tras varios fallos seguidos, y el paso del tiempo lo renueva', () => {
  let time = 0;
  const budget = createRestartBudget(() => time);
  for (let index = 0; index < MAX_RESTARTS; index++) assert.equal(budget.take(), true);
  assert.equal(budget.take(), false);
  time = WINDOW_MS + 1;
  assert.equal(budget.take(), true);
});

test('solo se avisa de un cierre del servidor que el programa no pidió', async () => {
  const run = () => spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  let unexpected = 0;
  const stopped = run(); onUnexpectedExit(stopped, () => { unexpected++; });
  await stopServer(stopped);
  assert.equal(unexpected, 0);
  const crashed = run(); onUnexpectedExit(crashed, () => { unexpected++; });
  const exit = once(crashed, 'exit'); crashed.kill('SIGKILL'); await exit;
  assert.equal(unexpected, 1);
});

test('el servidor vuelve al mismo puerto y usa otro si está ocupado', async t => {
  const resources = fs.mkdtempSync(path.join(os.tmpdir(), 'ei-runtime-test-'));
  t.after(() => fs.rmSync(resources, { recursive: true, force: true }));
  fs.mkdirSync(path.join(resources, 'node')); fs.mkdirSync(path.join(resources, 'server'));
  fs.copyFileSync(process.execPath, path.join(resources, 'node', 'node.exe'));
  fs.writeFileSync(path.join(resources, 'server', 'server.js'), "require('node:http').createServer((q,s)=>s.end('{\"status\":\"ok\"}')).listen(+process.env.PORT,'127.0.0.1')");
  const options = { resources, workspace: path.join(resources, 'workspace'), secrets: { SESSION_SECRET: 'a', DATA_ENCRYPTION_KEY: 'b' } };
  const first = await startServer(options);
  await stopServer(first.child);
  const second = await startServer({ ...options, preferredPort: first.port });
  assert.equal(second.port, first.port);
  await stopServer(second.child);
  const other = net.createServer().listen(first.port, '127.0.0.1'); await once(other, 'listening');
  const third = await startServer({ ...options, preferredPort: first.port });
  assert.notEqual(third.port, first.port);
  await stopServer(third.child); other.close();
});

test('de las consultas anteriores solo se ofrecen las antiguas, nunca la más reciente ni la actual', t => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'ei-previous-test-'));
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }));
  assert.deepEqual(removableWorkspaces(userData), { latest: null, folders: [], bytes: 0 });
  for (const name of ['workspace', 'workspace.previous-2026-10-01', 'workspace.previous-2026-11-23']) {
    fs.mkdirSync(path.join(userData, name, 'uploads'), { recursive: true });
    fs.writeFileSync(path.join(userData, name, 'uploads', 'x'), 'diez bytes');
  }
  assert.deepEqual(removableWorkspaces(userData), { latest: 'workspace.previous-2026-11-23', folders: [path.join(userData, 'workspace.previous-2026-10-01')], bytes: 10 });
});

test('la contraseña nueva se escribe dos veces y la existente, una', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.cjs'), 'utf8');
  assert.match(main, /passwordDialog\(\{ restoring, confirm: !restoring \}\)/);
  assert.equal(main.match(/passwordDialog\(\{ synchronizing: true, confirm: !hasChannel\(/g).length, 2);
});

test('el paquete lleva todos los módulos que usa la parte nativa', () => {
  const folder = path.join(__dirname, '..'), { files } = require('../electron-builder.cjs');
  for (const name of files.filter(file => file.endsWith('.cjs'))) {
    for (const [, needed] of fs.readFileSync(path.join(folder, name), 'utf8').matchAll(/require\('\.\/([\w-]+\.cjs)'\)/g)) assert.ok(files.includes(needed), `${name} necesita ${needed}`);
  }
});
