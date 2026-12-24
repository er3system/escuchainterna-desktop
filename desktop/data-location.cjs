const path = require('node:path');

// La consulta vive SIEMPRE en la misma carpeta del perfil de Windows. Estos
// nombres no dependen del nombre del paquete, del producto ni de la versión:
// si alguno cambia en una actualización, el programa debe seguir encontrando
// la consulta existente en lugar de arrancar vacío. No los renombres; para
// mover los datos haría falta una migración explícita que conserve la carpeta
// anterior.
const DATA_FOLDER = 'escuchainterna-desktop';
const WORKSPACE_FOLDER = 'workspace';
const PREVIOUS_PREFIX = `${WORKSPACE_FOLDER}.previous-`;

function dataDirectory(appData) {
  if (typeof appData !== 'string' || !path.isAbsolute(appData)) throw new Error('No se pudo ubicar la carpeta de datos de Windows.');
  return path.join(appData, DATA_FOLDER);
}

function workspaceDirectory(userData) {
  return path.join(userData, WORKSPACE_FOLDER);
}

// Consultas anteriores que el programa conservó al restaurar o recibir otra
// (la más reciente primero). Solo nombres de carpeta: no abre ninguna.
function previousWorkspaces(userData, fileSystem = require('node:fs')) {
  try {
    return fileSystem.readdirSync(userData, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && entry.name.startsWith(PREVIOUS_PREFIX))
      .map(entry => entry.name)
      .sort()
      .reverse();
  } catch { return []; }
}

/** Tamaño en disco de una carpeta, sin seguir enlaces. */
function folderBytes(directory, fileSystem = require('node:fs')) {
  let bytes = 0;
  for (const entry of fileSystem.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) bytes += folderBytes(absolute, fileSystem);
    else if (entry.isFile()) bytes += fileSystem.statSync(absolute).size;
  }
  return bytes;
}

/**
 * Consultas anteriores que se pueden retirar cuando la persona lo pide: todas menos la más
 * reciente, que siempre se conserva. Nada se retira solo.
 */
function removableWorkspaces(userData, fileSystem = require('node:fs')) {
  const [latest, ...older] = previousWorkspaces(userData, fileSystem);
  const folders = older.map(name => path.join(userData, name));
  return { latest: latest ?? null, folders, bytes: folders.reduce((total, folder) => total + folderBytes(folder, fileSystem), 0) };
}

module.exports = { DATA_FOLDER, WORKSPACE_FOLDER, dataDirectory, workspaceDirectory, previousWorkspaces, removableWorkspaces };
