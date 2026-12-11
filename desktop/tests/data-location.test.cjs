const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DATA_FOLDER, WORKSPACE_FOLDER, dataDirectory, workspaceDirectory, previousWorkspaces } = require('../data-location.cjs');

test('the consultation folder never follows the package or product name', () => {
  // Cambiar estos valores haría que una actualización arrancara vacía, con la
  // consulta real intacta pero invisible en la carpeta anterior.
  assert.equal(DATA_FOLDER, 'escuchainterna-desktop');
  assert.equal(WORKSPACE_FOLDER, 'workspace');
  const appData = path.join(os.tmpdir(), 'AppData', 'Roaming');
  assert.equal(dataDirectory(appData), path.join(appData, 'escuchainterna-desktop'));
  assert.equal(workspaceDirectory(dataDirectory(appData)), path.join(appData, 'escuchainterna-desktop', 'workspace'));
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.cjs'), 'utf8');
  assert.match(main, /app\.setPath\('userData', dataDirectory\(app\.getPath\('appData'\)\)\)/);
  assert.match(main, /workspace = workspaceDirectory\(app\.getPath\('userData'\)\)/);
  assert.ok(require('../electron-builder.cjs').files.includes('data-location.cjs'));
});

test('the data folder is refused when Windows gives no absolute profile path', () => {
  for (const value of ['', 'Roaming', undefined, null, 42]) assert.throws(() => dataDirectory(value), /carpeta de datos/);
});

test('preserved consultations are listed newest first without opening them', t => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'escuchainterna-location-'));
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }));
  for (const name of ['workspace', 'workspace.previous-2026-10-01T10-00-00-000Z', 'workspace.previous-2026-11-23T18-01-11-789Z', 'workspace.restore-abc', 'catalogos']) fs.mkdirSync(path.join(userData, name));
  fs.writeFileSync(path.join(userData, 'workspace.previous-archivo'), 'no es una carpeta');
  assert.deepEqual(previousWorkspaces(userData), ['workspace.previous-2026-11-23T18-01-11-789Z', 'workspace.previous-2026-10-01T10-00-00-000Z']);
  assert.deepEqual(previousWorkspaces(path.join(userData, 'no-existe')), []);
});
