/**
 * Escribe `desktop/cloud-clients.json` con los identificadores de Google y Microsoft de quien publica.
 * Sin ellos el instalador se construye igual y la conexión directa aparece como no disponible.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import clients from '../desktop/cloud-clients.cjs';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'desktop', 'cloud-clients.json');
const { ESCUCHAINTERNA_GOOGLE_CLIENT_ID: google, ESCUCHAINTERNA_GOOGLE_CLIENT_SECRET: secret, ESCUCHAINTERNA_MICROSOFT_CLIENT_ID: microsoft } = process.env;
if (google || microsoft) {
  fs.writeFileSync(file, JSON.stringify({ ...(google ? { google: { id: google.trim(), secret: (secret ?? '').trim() } } : {}), ...(microsoft ? { microsoft: { id: microsoft.trim() } } : {}) }));
  const known = clients.cloudClients(file);
  if ((google && !known.google) || (microsoft && !known.microsoft)) { fs.rmSync(file); throw new Error('Un identificador de la nube no tiene el formato esperado.'); }
}
const available = Object.keys(clients.cloudClients(file));
console.log(available.length ? `Nubes disponibles en este instalador: ${available.join(', ')}.` : 'Este instalador no lleva conexión directa con la nube (faltan los identificadores).');
