// Prepara la copia cifrada fuera del proceso de la ventana, para que el programa no se quede quieto.
const fs = require('node:fs');
const path = require('node:path');
const { encodeBackup, KEY_FILE } = require('./storage.cjs');
const { workspaceFingerprint } = require('./synchronization.cjs');

/**
 * `staging` ya trae la base de datos, copiada en un solo instante; aquí se suman los archivos.
 * Devuelve la huella y, si cambió respecto a `baseline`, la copia cifrada.
 */
function packConsultation({ workspace, staging, databaseDigest, baseline, secrets, password }) {
  for (const entry of fs.readdirSync(workspace, { withFileTypes: true })) {
    if (entry.name === KEY_FILE || /^escuchainterna\.db(?:-(?:wal|shm|journal))?$/.test(entry.name)) continue;
    fs.cpSync(path.join(workspace, entry.name), path.join(staging, entry.name), { recursive: true, verbatimSymlinks: true });
  }
  const fingerprint = workspaceFingerprint(staging, databaseDigest);
  return { fingerprint, backup: fingerprint === baseline ? null : encodeBackup(staging, secrets, password) };
}

if (process.parentPort) process.parentPort.once('message', ({ data }) => {
  let answer;
  try { answer = packConsultation(data); } catch (error) { answer = { error: error.message }; }
  process.parentPort.postMessage(answer);
});

module.exports = { packConsultation };
