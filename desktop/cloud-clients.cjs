// Identificadores con los que el programa se presenta ante Google y Microsoft. No abren ninguna
// cuenta por sí solos, pero son los de quien publica el instalador: se escriben al construirlo
// (`scripts/desktop-cloud-clients.mjs`) y no viven en el repositorio.
const fs = require('node:fs');
const path = require('node:path');

const GOOGLE_CLIENT = /^[a-zA-Z0-9_-]{8,240}\.apps\.googleusercontent\.com$/;
const MICROSOFT_CLIENT = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

/** Solo los servicios registrados en esta compilación; sin archivo, ninguno. */
function cloudClients(file = path.join(__dirname, 'cloud-clients.json'), fileSystem = fs) {
  let value;
  try { value = JSON.parse(fileSystem.readFileSync(file, 'utf8')); } catch { return {}; }
  const clients = {};
  if (GOOGLE_CLIENT.test(value?.google?.id ?? '')) clients.google = { id: value.google.id, secret: typeof value.google.secret === 'string' ? value.google.secret : '' };
  if (MICROSOFT_CLIENT.test(value?.microsoft?.id ?? '')) clients.microsoft = { id: value.microsoft.id, secret: '' };
  return clients;
}

module.exports = { cloudClients };
