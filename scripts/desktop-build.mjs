/** Build an isolated desktop snapshot. No SaaS environment or private data is read. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buildRoot = path.join(root, '.desktop-build');
const source = path.join(buildRoot, 'source');
const resources = path.join(buildRoot, 'resources');

if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('El instalador actual se construye en Windows x64.');
if (Number(process.versions.node.split('.')[0]) !== 24) throw new Error('Usa Node.js 24 LTS para construir EscuchaInterna.');

function cleanGenerated(directory) {
  const relative = path.relative(buildRoot, path.resolve(directory));
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Directorio de build fuera del espacio generado.');
  fs.rmSync(directory, { recursive: true, force: true });
  fs.mkdirSync(directory, { recursive: true });
}

function copyAllowed(relative) {
  const from = path.join(root, relative);
  if (fs.existsSync(from)) fs.cpSync(from, path.join(source, relative), { recursive: true, dereference: false, filter: file => !path.basename(file).startsWith('.env') });
}

function copyDependencies(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (entry.name === '.cache' || entry.name === 'electron' || entry.name === 'electron-builder') continue;
    const origin = path.join(from, entry.name), destination = path.join(to, entry.name);
    if (entry.isDirectory()) copyDependencies(origin, destination);
    else if (entry.isFile()) {
      try { fs.linkSync(origin, destination); } catch { fs.copyFileSync(origin, destination); }
    } else if (entry.isSymbolicLink()) fs.cpSync(origin, destination, { recursive: true, dereference: true });
  }
}

/** El programa usa el Node que ya trae Electron: aquí se comprueba que sirve para la consulta. */
function checkRuntime() {
  const electron = createRequire(import.meta.url)('electron');
  const script = "const {DatabaseSync}=require('node:sqlite'); const db=new DatabaseSync(':memory:'); db.exec('SELECT 1'); db.close(); console.log(JSON.stringify({electron:process.versions.electron,node:process.versions.node}))";
  const probe = spawnSync(electron, ['-e', script], { windowsHide: true, encoding: 'utf8', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
  if (probe.status !== 0) throw new Error('El Node de Electron no ofrece node:sqlite.');
  const versions = JSON.parse(probe.stdout);
  if (Number(versions.node.split('.')[0]) !== 24) throw new Error(`Electron trae Node ${versions.node} y la consulta necesita Node 24.`);
  return versions;
}

const licensesOnly = process.argv.includes('--licenses-only');
if (!licensesOnly) cleanGenerated(resources);
const reuseBuild = licensesOnly || process.argv.includes('--reuse-build');
if (!reuseBuild) {
cleanGenerated(source);
console.log('Preparando snapshot sin .env, cuentas demo, base de datos ni catálogo de terceros…');
for (const file of ['src', 'package.json', 'package-lock.json', 'next.config.ts', 'tsconfig.json', 'postcss.config.mjs', 'eslint.config.mjs']) copyAllowed(file);
function anonymizePublicFixtures(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) anonymizePublicFixtures(file);
    else if (/\.(ts|tsx)$/.test(entry.name)) {
      const content = fs.readFileSync(file, 'utf8');
      if (content.includes('admin@demo.test')) fs.writeFileSync(file, content.replaceAll('admin@demo.test', 'admin@demo.test'));
    }
  }
}
anonymizePublicFixtures(path.join(source, 'src'));
for (const file of ['public/icons', 'public/logo.svg', 'public/manifest.webmanifest', 'public/offline.html', 'public/sw.js']) copyAllowed(file);
// Los dibujos que usa el programa (globals.css). Los demás de esa carpeta son de la portada web.
for (const name of ['franja', 'franja-noche', 'rama', 'rama-noche']) copyAllowed(`public/ilustraciones/${name}.webp`);
// Original datasets are deliberately outside the distribution. Empty catalogs let
// contributors add independently licensed data without an application dependency.
fs.mkdirSync(path.join(source, 'data', 'cie11'), { recursive: true });
fs.writeFileSync(path.join(source, 'data', 'cie11', 'cie11.json'), '{"entries":[]}\n');
fs.mkdirSync(path.join(source, 'data', 'publicaciones'), { recursive: true });
fs.writeFileSync(path.join(source, 'data', 'publicaciones', 'manifest.json'), '[]\n');
console.log('Preparando dependencias del snapshot…');
copyDependencies(path.join(root, 'node_modules'), path.join(source, 'node_modules'));
const buildEnv = {};
for (const key of ['PATH', 'SYSTEMROOT', 'SystemRoot', 'WINDIR', 'COMSPEC', 'TEMP', 'TMP', 'APPDATA', 'LOCALAPPDATA', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH']) if (process.env[key]) buildEnv[key] = process.env[key];
Object.assign(buildEnv, { NODE_ENV: 'production', NEXT_DIST_DIR: '.next-desktop', NEXT_TELEMETRY_DISABLED: '1', ESCUCHAINTERNA_DESKTOP_BUILD: '1', ESCUCHAINTERNA_DESKTOP: '1', SESSION_SECRET: randomBytes(32).toString('hex'), DATA_ENCRYPTION_KEY: randomBytes(32).toString('hex') });
const next = spawnSync(process.execPath, [path.join(source, 'node_modules', 'next', 'dist', 'bin', 'next'), 'build'], { cwd: source, stdio: 'inherit', windowsHide: true, env: buildEnv });
if (next.status !== 0) process.exit(next.status ?? 1);
}
const standalone = path.join(source, '.next-desktop', 'standalone');
// Las guías descargables son estáticas y también deben entrar al reutilizar
// una compilación existente. Nunca se copia el catálogo privado de public.
copyAllowed('public/google-consent-reception.gs.txt');
if (!fs.existsSync(path.join(standalone, 'server.js'))) throw new Error('Next no produjo un servidor standalone en la raíz del snapshot.');
const server = path.join(resources, 'server');
if (!licensesOnly) {
fs.cpSync(standalone, server, { recursive: true, filter: file => {
  const relative = path.relative(standalone, file).split(path.sep).join('/');
  return !relative.split('/').some(segment => segment.startsWith('.env') || segment === 'uploads') && !/\.db(?:-(?:wal|shm|journal))?$/.test(relative);
} });
fs.cpSync(path.join(source, '.next-desktop', 'static'), path.join(server, '.next-desktop', 'static'), { recursive: true });
fs.cpSync(path.join(source, 'public'), path.join(server, 'public'), { recursive: true });
fs.cpSync(path.join(source, 'data'), path.join(server, 'data'), { recursive: true, filter: file => !/\.db(?:-(?:wal|shm|journal))?$/.test(file) });
}
// File tracing omits many license texts. Preserve every root and bundled license
// belonging to packages that actually ship with the standalone server.
const licenseTexts = new Map();
const dependencyRoot = path.join(server, 'node_modules');
function collectLicenses(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) collectLicenses(target);
    else if (entry.name === 'package.json') {
      const relative = path.relative(dependencyRoot, directory);
      const original = path.join(source, 'node_modules', relative);
      if (!fs.existsSync(original)) continue;
      function readLicenses(folder) {
        for (const candidate of fs.readdirSync(folder, { withFileTypes: true })) {
          const file = path.join(folder, candidate.name);
          if (candidate.isDirectory() && candidate.name !== 'node_modules') readLicenses(file);
          else if (candidate.isFile() && /^(licen[cs]e|notice|copying)(?:\.|$)/i.test(candidate.name)) {
            const location = path.relative(path.join(source, 'node_modules'), file);
            if (!licenseTexts.has(location)) licenseTexts.set(location, `\n===== ${location} =====\n${fs.readFileSync(file, 'utf8')}\n`);
          }
        }
      }
      readLicenses(original);
    }
  }
}
if (fs.existsSync(dependencyRoot)) collectLicenses(dependencyRoot);
fs.writeFileSync(path.join(resources, 'DEPENDENCY_LICENSES.txt'), [...licenseTexts.values()].join('\n'));
if (licensesOnly) { console.log('Licencias del servidor standalone conservadas.'); process.exit(0); }
const runtime = checkRuntime();
const metadata = { app: 'EscuchaInterna', version: JSON.parse(fs.readFileSync(path.join(root, 'desktop', 'package.json'))).version, builtAt: new Date().toISOString(), runtime, privateDataIncluded: false, catalogsIncluded: false };
fs.writeFileSync(path.join(resources, 'build-info.json'), JSON.stringify(metadata, null, 2));
console.log(`Servidor standalone listo para Electron ${runtime.electron} (Node.js ${runtime.node}). Ejecuta npm run desktop:package.`);
