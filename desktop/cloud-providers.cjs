// Google Drive y OneDrive detrás del mismo contrato: listar, leer, subir y retirar copias. Aquí solo
// pasan archivos ya cifrados.
const { refreshAccess, failure, refused, offline, badAnswer } = require('./cloud-oauth.cjs');

const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const GRAPH = 'https://graph.microsoft.com/v1.0/me/drive';
// Graph pide múltiplos de 320 KiB y menos de 60 MB por parte.
const GRAPH_CHUNK = 32 * 320 * 1024;
const full = () => failure('full', new Error('No queda espacio en tu nube. Libera espacio y la copia se subirá sola.'));

class CloudAccount {
  /** `tokens`: { refreshToken, accessToken?, expires? }. `onRefresh` guarda la llave si el servicio la cambia. */
  constructor({ provider, client, fetch, tokens, onRefresh = () => {}, wait = ms => new Promise(resolve => setTimeout(resolve, ms)) }) {
    Object.assign(this, { provider, client, fetch, tokens, onRefresh, wait });
  }

  async token(force = false) {
    if (!force && this.tokens.accessToken && Date.now() < this.tokens.expires) return this.tokens.accessToken;
    this.refreshing ??= refreshAccess({ provider: this.provider, client: this.client, fetch: this.fetch, refreshToken: this.tokens.refreshToken })
      .then(next => { const changed = next.refreshToken !== this.tokens.refreshToken; this.tokens = next; if (changed) this.onRefresh(next.refreshToken); })
      .finally(() => { this.refreshing = null; });
    await this.refreshing;
    return this.tokens.accessToken;
  }

  /** `open`: la dirección ya lleva su propio permiso y no debe recibir la llave de la cuenta. */
  async send(url, { method = 'GET', headers = {}, body, open = false, accept = [], timeout = 60_000, attempts = 3 } = {}) {
    let renewed = false;
    for (let attempt = 0; ; attempt++) {
      const authorization = open ? {} : { Authorization: `Bearer ${await this.token(false)}` };
      let response;
      try { response = await this.fetch(url, { method, headers: { ...authorization, ...headers }, body, signal: AbortSignal.timeout(timeout) }); }
      catch { if (attempt < attempts - 1) { await this.wait(1000 * 2 ** attempt); continue; } throw offline(); }
      if (response.ok || accept.includes(response.status)) return response;
      const detail = await response.text().catch(() => '');
      if (response.status === 401 && !open) { if (renewed) throw refused(); renewed = true; await this.token(true); continue; }
      if (response.status === 507 || /storageQuotaExceeded|quotaLimitReached/.test(detail)) throw full();
      if (response.status === 429 || response.status >= 500 || /rateLimitExceeded|userRateLimitExceeded/i.test(detail)) {
        if (attempt < attempts) { await this.wait(Math.min(Number(response.headers.get('retry-after')) * 1000 || 1000 * 2 ** attempt, 30_000)); continue; }
        throw offline();
      }
      throw badAnswer();
    }
  }

  async json(url, options) {
    try { return await (await this.send(url, options)).json(); }
    catch (error) { throw error.code ? error : badAnswer(); }
  }

  async bytes(url, options) {
    const response = await this.send(url, options);
    try { return Buffer.from(await response.arrayBuffer()); } catch { throw offline(); }
  }
}

// Una copia grande con una conexión lenta: 20 minutos como máximo por petición.
const TRANSFER_MS = 20 * 60_000;
const json = value => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });

class GoogleDrive extends CloudAccount {
  async query(q) {
    const files = [];
    let pageToken;
    do {
      const page = await this.json(`${DRIVE}?${new URLSearchParams({ q, spaces: 'drive', pageSize: '1000', fields: 'nextPageToken,files(id,name,size)', ...(pageToken ? { pageToken } : {}) })}`);
      if (!Array.isArray(page.files)) throw badAnswer();
      files.push(...page.files);
      pageToken = page.nextPageToken;
    } while (pageToken);
    return files;
  }

  // Las copias se reconocen por su marca: si la persona las mueve de carpeta, siguen encontrándose.
  async list() {
    return (await this.query("trashed = false and appProperties has { key='escuchainterna' and value='copia' }")).map(file => ({ id: file.id, name: file.name, size: Number(file.size) }));
  }

  read(item, end) {
    return this.bytes(`${DRIVE}/${encodeURIComponent(item.id)}?alt=media`, { headers: end ? { Range: `bytes=0-${end - 1}` } : {}, timeout: end ? 60_000 : TRANSFER_MS });
  }

  async folder() {
    const [existing] = await this.query("trashed = false and mimeType = 'application/vnd.google-apps.folder' and appProperties has { key='escuchainterna' and value='carpeta' }");
    if (existing) return existing.id;
    return (await this.json(`${DRIVE}?fields=id`, { method: 'POST', ...json({ name: 'EscuchaInterna', mimeType: 'application/vnd.google-apps.folder', appProperties: { escuchainterna: 'carpeta' } }) })).id;
  }

  // Una subida cortada empieza de nuevo: la sesión a medias caduca sola y no deja archivo.
  async upload(name, bytes) {
    const parent = await this.folder();
    for (let attempt = 1; ; attempt++) {
      try { return await this.uploadOnce(parent, name, bytes); }
      catch (error) { if (error.code !== 'offline' || attempt === 3) throw error; await this.wait(1000 * 2 ** attempt); }
    }
  }

  async uploadOnce(parent, name, bytes) {
    const session = await this.send(`${DRIVE_UPLOAD}?uploadType=resumable&fields=id,name,size`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Upload-Content-Type': 'application/octet-stream', 'X-Upload-Content-Length': String(bytes.length) }, body: JSON.stringify({ name, parents: [parent], appProperties: { escuchainterna: 'copia' } }) });
    const location = session.headers.get('location');
    if (!location || new URL(location).origin !== 'https://www.googleapis.com') throw badAnswer();
    const file = await this.json(location, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: bytes, timeout: TRANSFER_MS, attempts: 1 });
    if (Number(file.size) !== bytes.length) throw badAnswer();
    return { id: file.id, name: file.name, size: bytes.length };
  }

  async remove(item) { await this.send(`${DRIVE}/${encodeURIComponent(item.id)}`, { method: 'DELETE', accept: [404] }); }
}

class OneDrive extends CloudAccount {
  async list() {
    const files = [];
    let url = `${GRAPH}/special/approot/children?$top=200`;
    while (url) {
      const page = await this.json(url);
      if (!Array.isArray(page.value)) throw badAnswer();
      files.push(...page.value.filter(item => item.file).map(item => ({ id: item.id, name: item.name, size: item.size })));
      url = page['@odata.nextLink'];
      if (url && new URL(url).origin !== 'https://graph.microsoft.com') throw badAnswer();
    }
    return files;
  }

  read(item, end) {
    return this.bytes(`${GRAPH}/items/${encodeURIComponent(item.id)}/content`, { headers: end ? { Range: `bytes=0-${end - 1}` } : {}, timeout: end ? 60_000 : TRANSFER_MS });
  }

  async upload(name, bytes) {
    const session = await this.json(`${GRAPH}/special/approot:/${encodeURIComponent(name)}:/createUploadSession`, { method: 'POST', ...json({ item: { '@microsoft.graph.conflictBehavior': 'replace' } }) });
    if (typeof session.uploadUrl !== 'string' || !session.uploadUrl.startsWith('https://')) throw badAnswer();
    let item;
    for (let start = 0; start < bytes.length; start += GRAPH_CHUNK) {
      const chunk = bytes.subarray(start, start + GRAPH_CHUNK);
      item = await this.json(session.uploadUrl, { method: 'PUT', open: true, headers: { 'Content-Range': `bytes ${start}-${start + chunk.length - 1}/${bytes.length}` }, body: chunk, timeout: TRANSFER_MS });
    }
    if (typeof item?.id !== 'string' || item.size !== bytes.length) throw badAnswer();
    return { id: item.id, name: item.name, size: item.size };
  }

  async remove(item) { await this.send(`${GRAPH}/items/${encodeURIComponent(item.id)}`, { method: 'DELETE', accept: [404] }); }
}

function cloudAccount(options) { return new { google: GoogleDrive, microsoft: OneDrive }[options.provider](options); }

module.exports = { cloudAccount, GRAPH_CHUNK };
