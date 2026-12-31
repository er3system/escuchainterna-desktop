const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { spawnSync } = require('node:child_process');

// El programa trae un solo Node: el de Electron. Con ELECTRON_RUN_AS_NODE el mismo ejecutable se comporta
// como node.exe, sin ventana. En las pruebas, que corren con Node, es el propio Node.
const NODE = process.execPath;
const nodeEnvironment = () => ({ ...process.env, ELECTRON_RUN_AS_NODE: '1' });

function validateDatabase(databasePath) {
  const script = "const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync(process.argv[1]);const checks=db.prepare('PRAGMA quick_check').all();if(!checks.length||checks.some(r=>r.quick_check!=='ok'))throw Error('integrity');for(const table of ['users','patients','platform_settings'])db.prepare('SELECT count(*) FROM '+table).get();db.exec('PRAGMA wal_checkpoint(TRUNCATE)');db.close();";
  const result = spawnSync(NODE, ['-e', script, databasePath], { windowsHide: true, stdio: 'ignore', timeout: 30_000, env: nodeEnvironment() });
  if (result.status !== 0) throw new Error('La base de datos del respaldo está dañada o no pertenece a EscuchaInterna. La consulta actual se conserva.');
}

// Logical content ignores WAL layout, VACUUM and checkpoint artifacts. The
// read transaction produces one consistent view without exposing rows to logs.
const FINGERPRINT_SCRIPT = `const {DatabaseSync}=require('node:sqlite');const {createHash}=require('node:crypto');const db=new DatabaseSync(process.argv[1],{readOnly:true});const hash=createHash('sha256');const stringify=v=>JSON.stringify(v,(_,x)=>typeof x==='bigint'?x.toString():x);db.exec('BEGIN');for(const table of db.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' ORDER BY name").all()){hash.update(stringify(table));const name='"'+table.name.replaceAll('"','""')+'"';const statement=db.prepare('SELECT * FROM '+name);statement.setReadBigInts(true);for(const row of statement.all().map(stringify).sort())hash.update(row).update('\\0');}db.exec('COMMIT');db.close();console.log(hash.digest('hex'));`;

function databaseFingerprint(databasePath) {
  const result = spawnSync(NODE, ['-e', FINGERPRINT_SCRIPT, databasePath], { windowsHide: true, encoding: 'utf8', timeout: 30_000, env: nodeEnvironment() });
  const value = result.stdout?.trim();
  if (result.status !== 0 || !/^[a-f0-9]{64}$/.test(value)) throw new Error('No se pudo comprobar el estado local de la consulta.');
  return value;
}

/**
 * Copia la base de datos en un solo instante, aunque la consulta esté abierta, y devuelve su huella
 * (la misma que `databaseFingerprint`). No bloquea la ventana.
 */
function snapshotDatabase(databasePath, destination) {
  const script = "const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync(process.argv[1]);db.exec('PRAGMA busy_timeout=10000');db.prepare('VACUUM INTO ?').run(process.argv[2]);db.close();";
  const run = args => new Promise((resolve, reject) => {
    const child = spawn(NODE, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'], timeout: 120_000, env: nodeEnvironment() });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve(output.trim()) : reject(new Error('No se pudo comprobar el estado local de la consulta.')));
  });
  return run(['-e', script, databasePath, destination]).then(() => run(['-e', FINGERPRINT_SCRIPT, destination])).then(value => {
    if (!/^[a-f0-9]{64}$/.test(value)) throw new Error('No se pudo comprobar el estado local de la consulta.');
    return value;
  });
}

/** Cuántas cuentas tiene la consulta de esta PC: sin ninguna, está vacía. */
function countAccounts(databasePath) {
  const script = "const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync(process.argv[1],{readOnly:true});console.log(db.prepare('SELECT count(*) n FROM users').get().n);db.close();";
  const result = spawnSync(NODE, ['-e', script, databasePath], { windowsHide: true, encoding: 'utf8', timeout: 30_000, env: nodeEnvironment() });
  if (result.status !== 0 || !/^\d+$/.test(result.stdout.trim())) throw new Error('No se pudo comprobar el estado local de la consulta.');
  return Number(result.stdout.trim());
}

function runtimeEnvironment({ parent = process.env, resources, workspace, port, secrets, receptionDeviceId }) {
  // Catálogos privados se instalan aparte; no forman parte del respaldo clínico.
  const catalogs = path.join(path.dirname(workspace), 'catalogos');
  const localManifest = path.join(catalogs, 'data', 'publicaciones', 'manifest.json');
  const localCie11 = path.join(catalogs, 'data', 'cie11', 'cie11.json');
  const env = {};
  for (const key of ['PATH', 'SYSTEMROOT', 'SystemRoot', 'WINDIR', 'COMSPEC', 'TEMP', 'TMP', 'APPDATA', 'LOCALAPPDATA', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH']) {
    if (typeof parent[key] === 'string') env[key] = parent[key];
  }
  return Object.assign(env, {
    ELECTRON_RUN_AS_NODE: '1',
    NODE_ENV: 'production', APP_ENV: 'desktop', NEXT_TELEMETRY_DISABLED: '1',
    ESCUCHAINTERNA_DESKTOP: '1', HOSTNAME: '127.0.0.1', PORT: String(port),
    APP_URL: `http://127.0.0.1:${port}`, NEXT_PUBLIC_APP_URL: `http://127.0.0.1:${port}`,
    DATABASE_PATH: path.join(workspace, 'escuchainterna.db'),
    UPLOADS_PATH: path.join(workspace, 'uploads'),
    CIE11_DATASET_PATH: fs.existsSync(localCie11) ? localCie11 : path.join(resources, 'server', 'data', 'cie11', 'cie11.json'),
    PUBLICACIONES_MANIFEST_PATH: fs.existsSync(localManifest) ? localManifest : path.join(resources, 'server', 'data', 'publicaciones', 'manifest.json'),
    PUBLICACIONES_ROOT_PATH: fs.existsSync(localManifest) ? catalogs : path.join(resources, 'server'),
    BIBLIOTECA_PATH: fs.existsSync(path.join(catalogs, 'biblioteca')) ? path.join(catalogs, 'biblioteca') : path.join(workspace, 'biblioteca'),
    SESSION_SECRET: secrets.SESSION_SECRET, DATA_ENCRYPTION_KEY: secrets.DATA_ENCRYPTION_KEY,
    CONSENT_RECEPTION_DEVICE_ID: receptionDeviceId ?? '',
  });
}

function loopbackPort(wanted) {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(wanted, '127.0.0.1', () => probe.close(error => error ? reject(error) : resolve(wanted)));
  });
}

function unusedLoopbackPort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(error => error ? reject(error) : resolve(port));
    });
  });
}

async function startServer(options) {
  // Al recuperar un servidor caído se pide su mismo puerto, para no perder la pantalla abierta.
  const port = options.preferredPort ? await loopbackPort(options.preferredPort).catch(() => unusedLoopbackPort()) : await unusedLoopbackPort();
  const cwd = path.join(options.resources, 'server');
  if (!fs.existsSync(path.join(cwd, 'server.js'))) {
    throw new Error('Faltan recursos del servidor. Ejecuta npm run desktop:build antes de iniciar.');
  }
  const child = spawn(options.node ?? NODE, ['server.js'], {
    cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: runtimeEnvironment({ ...options, port }),
  });
  // Drain without storing clinical data or credentials in persistent logs.
  child.stdout.resume(); child.stderr.resume();
  let exited = false;
  child.once('exit', () => { exited = true; });
  let spawnError;
  child.once('error', error => { spawnError = error; });
  const origin = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (spawnError || exited) throw new Error('El servidor local no pudo iniciarse. Los datos de la consulta se conservan.');
    try {
      const response = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (response.ok && (await response.json()).status === 'ok') return { child, origin, port };
    } catch { /* Readiness polling while migrations initialize an empty workspace. */ }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  await stopServer(child);
  throw new Error('El servidor local tardó demasiado en iniciar. Los datos de la consulta se conservan.');
}

// Servidores que paró el programa: su salida es esperada.
const stopping = new WeakSet();

/** Avisa si un servidor ya en marcha se cierra sin que el programa lo haya parado. */
function onUnexpectedExit(child, listener) {
  const notify = () => { if (!stopping.has(child)) listener(); };
  if (child.exitCode !== null || child.signalCode !== null) notify();
  else child.once('exit', notify);
}

function stopServer(child) {
  if (child) stopping.add(child);
  if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise(resolve => {
    const timer = setTimeout(() => { child.kill('SIGKILL'); }, 5000);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    child.kill('SIGTERM');
  });
}

module.exports = { runtimeEnvironment, unusedLoopbackPort, startServer, stopServer, onUnexpectedExit, validateDatabase, databaseFingerprint, snapshotDatabase, countAccounts };
