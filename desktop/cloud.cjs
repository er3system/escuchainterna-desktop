// La consulta en la nube de la persona. Cada copia es completa, va cifrada antes de salir de esta PC
// y nunca se modifica; las viejas se retiran. Sin servidor propio de por medio.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, randomUUID, scryptSync, createHash, createHmac, timingSafeEqual, createCipheriv, createDecipheriv } = require('node:crypto');
const { decodeBackup, writeAtomicFile } = require('./storage.cjs');
const { authorize, failure } = require('./cloud-oauth.cjs');
const { cloudAccount } = require('./cloud-providers.cjs');

const CHANNEL_MAGIC = Buffer.from('EICHANNEL1');
const COPY_MAGIC = Buffer.from('EICLOUD1');
const HEADER_LIMIT = 16 * 1024;
const PREFIX = COPY_MAGIC.length + 4;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const HEX64 = /^[a-f0-9]{64}$/;
const VERSION = /^\d{1,5}\.\d{1,5}\.\d{1,5}$/;
const COPY_FILE = /([a-f0-9-]{36})\.eicloud$/;
const CHANNEL_FILE = /([a-f0-9-]{36})\.eichannel$/;
const MODES = ['mixto', 'nube'];
const PROVIDERS = ['google', 'microsoft'];
const DAY_MS = 86_400_000;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const deriveKey = (password, salt) => scryptSync(password, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });

const damaged = () => failure('damaged', new Error('La copia de la nube está incompleta o dañada. No se han reemplazado tus datos.'));
const newer = () => failure('version', new Error('La copia de la nube es de una versión más nueva de EscuchaInterna. Actualiza el programa en esta PC para traerla.'));
const conflicted = () => failure('conflict', new Error('Hay cambios de otra PC. Elige con cuál versión quieres seguir.'));

// Sin letras ni números que se confundan al leerlos en papel (0/O, 1/I/L, U/V).
const ALPHABET = 'ABCDEFGHJKMNPQRSTWXYZ23456789';
/** Código de recuperación: 6 grupos de 5, unos 145 bits. Es la llave de la copia. */
function newRecoveryCode(random = randomBytes) {
  let code = '';
  while (code.length < 30) for (const byte of random(48)) if (byte < 232 && code.length < 30) code += ALPHABET[byte % ALPHABET.length];
  return code.match(/.{5}/g).join('-');
}
/** Lo que la persona escribe, con o sin guiones y en minúsculas; `null` si no puede ser un código. */
function parseRecoveryCode(value) {
  const code = String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length === 30 && [...code].every(letter => ALPHABET.includes(letter)) ? code.match(/.{5}/g).join('-') : null;
}

function compareVersions(left, right) {
  const a = left.split('.').map(Number), b = right.split('.').map(Number);
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

/**
 * Copias que se pueden retirar: se quedan las 10 últimas, la última de cada día durante dos semanas y
 * la última de cada semana durante dos meses. Las vigentes nunca se tocan.
 */
function expendable(copies, heads, now) {
  const sorted = [...copies].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const keep = new Set([...heads.map(copy => copy.id), ...sorted.slice(0, 10).map(copy => copy.id)]);
  const seen = new Set();
  for (const copy of sorted) {
    const age = now - Date.parse(copy.createdAt);
    const day = Math.floor(Date.parse(copy.createdAt) / DAY_MS);
    const slot = age <= 14 * DAY_MS ? `d${day}` : age <= 60 * DAY_MS ? `s${Math.floor(day / 7)}` : null;
    if (slot && !seen.has(slot)) { seen.add(slot); keep.add(copy.id); }
  }
  return sorted.filter(copy => !keep.has(copy.id));
}

class CloudConsultation {
  constructor({ configFile, safeStorage, clients, fetch, version, now = Date.now, accounts = cloudAccount }) {
    Object.assign(this, { configFile, safeStorage, clients, fetch, version, now, accounts });
    this.headers = new Map();
  }

  config() {
    if (!fs.existsSync(this.configFile)) return null;
    try {
      const value = JSON.parse(this.safeStorage.decryptString(fs.readFileSync(this.configFile)));
      if (value.format !== 1 || !PROVIDERS.includes(value.provider) || !MODES.includes(value.mode) || typeof value.refreshToken !== 'string' || typeof value.account !== 'string'
        || !parseRecoveryCode(value.code) || !HEX64.test(value.key) || !UUID.test(value.channel) || !UUID.test(value.device) || typeof value.away !== 'boolean'
        || (value.base !== null && !UUID.test(value.base)) || (value.baseline !== null && !HEX64.test(value.baseline)) || !Array.isArray(value.known) || value.known.some(id => !UUID.test(id))) throw Error();
      return value;
    } catch { throw new Error('Windows no pudo abrir la conexión con la nube. Vuelve a conectar tu cuenta; las copias se conservan.'); }
  }

  save(change) {
    if (!this.safeStorage.isEncryptionAvailable()) throw new Error('Windows no pudo proteger la conexión con la nube.');
    const next = { ...this.config(), ...change };
    writeAtomicFile(this.configFile, this.safeStorage.encryptString(JSON.stringify(next)));
    return next;
  }

  account(config = this.config()) {
    if (this.current?.channel !== config.channel || this.current.source !== config.refreshToken) {
      const client = this.clients[config.provider];
      if (!client) throw new Error('Esta versión del programa no puede conectarse a esa nube.');
      const current = { channel: config.channel, source: config.refreshToken };
      current.account = this.accounts({ provider: config.provider, client, fetch: this.fetch, tokens: { refreshToken: config.refreshToken },
        onRefresh: refreshToken => { current.source = refreshToken; if (this.config()?.channel === config.channel) this.save({ refreshToken }); } });
      this.current = current;
    }
    return this.current.account;
  }

  /** Pide permiso en el navegador y mira qué hay en la cuenta. Aún no cambia nada en esta PC. */
  client(provider) {
    const client = PROVIDERS.includes(provider) && this.clients[provider];
    if (!client) throw new Error('Esta versión del programa no puede conectarse a esa nube.');
    return client;
  }

  /** Quién es la persona en Google y, si `files` y lo acepta, el permiso para guardar sus copias. */
  identify({ files, openBrowser, page, signal }) {
    return authorize({ provider: 'google', client: this.client('google'), fetch: this.fetch, openBrowser, page, signal, identify: true, files });
  }

  /** `tokens`: un permiso recién dado; sin él se pide en el navegador. */
  async open({ provider, tokens, openBrowser, page, signal }) {
    const client = this.client(provider);
    tokens ??= await authorize({ provider, client, fetch: this.fetch, openBrowser, page, signal });
    const account = this.accounts({ provider, client, fetch: this.fetch, tokens });
    const channels = (await account.list()).filter(item => CHANNEL_FILE.test(item.name));
    return { provider, email: tokens.account, account, channels };
  }

  /** Vuelve a dar permiso a la misma cuenta sin tocar la consulta ni el código. */
  async reopen(options) {
    const config = this.config();
    const session = await this.open({ ...options, provider: config.provider });
    if (!session.channels.some(item => CHANNEL_FILE.exec(item.name)[1] === config.channel)) throw new Error('En esa cuenta no está tu consulta. Entra con la misma cuenta que usaste al conectar.');
    this.current = null;
    return this.save({ refreshToken: session.account.tokens.refreshToken, account: session.email });
  }

  settle(session, { code, key, channel, mode }) {
    let device;
    try { device = this.config()?.device; } catch { /* Se crea otro. */ }
    fs.rmSync(this.configFile, { force: true });
    this.current = null; this.headers.clear();
    return this.save({ format: 1, provider: session.provider, account: session.email, refreshToken: session.account.tokens.refreshToken, mode, code, key: key.toString('hex'), channel, device: device ?? randomUUID(), base: null, baseline: null, known: [], savedAt: null, away: false });
  }

  /** Primera vez en esta cuenta: sube la marca de la consulta, que sirve para comprobar el código. */
  async create(session, code, mode) {
    const channel = randomUUID(), salt = randomBytes(32), key = deriveKey(code, salt);
    const proof = createHmac('sha256', key).update(channel).digest();
    await session.account.upload(`EscuchaInterna ${channel}.eichannel`, Buffer.concat([CHANNEL_MAGIC, salt, Buffer.from(channel), proof]));
    return this.settle(session, { code, key, channel, mode });
  }

  /** La cuenta ya tenía una consulta: el código tiene que abrirla. */
  async join(session, value, mode) {
    const code = parseRecoveryCode(value);
    if (code) for (const item of session.channels) {
      const bytes = await session.account.read(item);
      if (bytes.length !== CHANNEL_MAGIC.length + 100 || !bytes.subarray(0, CHANNEL_MAGIC.length).equals(CHANNEL_MAGIC)) continue;
      const salt = bytes.subarray(CHANNEL_MAGIC.length, CHANNEL_MAGIC.length + 32), channel = bytes.subarray(CHANNEL_MAGIC.length + 32, CHANNEL_MAGIC.length + 68).toString();
      const key = deriveKey(code, salt);
      if (UUID.test(channel) && timingSafeEqual(createHmac('sha256', key).update(channel).digest(), bytes.subarray(CHANNEL_MAGIC.length + 68))) return this.settle(session, { code, key, channel, mode });
    }
    throw failure('code', new Error('Ese código no abre la copia de esta cuenta. Revísalo en tu hoja de recuperación.'));
  }

  readHeader(bytes, config, id) {
    if (bytes.length < PREFIX + 30 || !bytes.subarray(0, COPY_MAGIC.length).equals(COPY_MAGIC)) throw damaged();
    const length = bytes.readUInt32BE(COPY_MAGIC.length);
    if (length < 30 || length > HEADER_LIMIT - PREFIX || bytes.length < PREFIX + length) throw damaged();
    try {
      const sealed = bytes.subarray(PREFIX, PREFIX + length);
      const cipher = createDecipheriv('aes-256-gcm', Buffer.from(config.key, 'hex'), sealed.subarray(0, 12));
      cipher.setAuthTag(sealed.subarray(12, 28));
      const meta = JSON.parse(Buffer.concat([cipher.update(sealed.subarray(28)), cipher.final()]).toString());
      if (meta.format !== 1 || meta.id !== id || meta.channel !== config.channel || !UUID.test(meta.device) || !Array.isArray(meta.replaces) || meta.replaces.some(other => !UUID.test(other) || other === id)
        || !HEX64.test(meta.backupHash) || !HEX64.test(meta.fingerprint) || !VERSION.test(meta.version) || new Date(meta.createdAt).toISOString() !== meta.createdAt) throw Error();
      return { ...meta, offset: PREFIX + length };
    } catch { throw damaged(); }
  }

  /** Copias de esta consulta, las vigentes (nadie las reemplazó) y las que esta PC aún no conoce. */
  async inspect(config = this.config()) {
    const account = this.account(config);
    const copies = [];
    for (const item of await account.list()) {
      const id = COPY_FILE.exec(item.name)?.[1];
      if (!id || !UUID.test(id)) continue;
      let meta = this.headers.get(id);
      if (meta === undefined) {
        const bytes = await account.read(item, HEADER_LIMIT);
        // Otra consulta en la misma cuenta, o un archivo tocado a mano: no se usa ni se borra.
        try { meta = this.readHeader(bytes, config, id); } catch { meta = null; }
        this.headers.set(id, meta);
      }
      if (meta) copies.push({ ...meta, item });
    }
    const replaced = new Set(copies.flatMap(copy => copy.replaces));
    const heads = copies.filter(copy => !replaced.has(copy.id));
    // `known` evita que un listado atrasado presente como nueva una copia que esta PC ya reemplazó.
    const known = new Set([config.base, ...config.known]);
    return { copies, heads, news: heads.filter(copy => !known.has(copy.id)) };
  }

  /**
   * Qué toca hacer, sin hacerlo: `al-dia`, `subir`, `traer` o `elegir`.
   * `fingerprint`: huella actual de la consulta en esta PC.
   */
  async plan(fingerprint) {
    let config = this.config();
    const state = await this.inspect(config);
    // La subida terminó pero el programa se cerró antes de anotarlo.
    const same = state.news.length === 1 && state.news[0].fingerprint === fingerprint ? state.news[0] : null;
    if (same) { config = this.save({ base: same.id, baseline: fingerprint, known: same.replaces, savedAt: same.createdAt }); state.news = []; }
    const changed = config.baseline !== fingerprint;
    const stored = state.copies.some(copy => copy.id === config.base);
    // Solo se trae sin preguntar una copia que continúa la de esta PC. Si dos PCs subieron a la vez,
    // ninguna contiene a la otra y decide la persona. Una base ausente es una que ya se retiró por vieja.
    const continues = state.news.length === 1 && (state.news[0].replaces.includes(config.base) || (!stored && config.savedAt !== null && this.now() - Date.parse(config.savedAt) > DAY_MS));
    const action = state.news.length ? (continues && !changed ? 'traer' : 'elegir') : changed || !stored ? 'subir' : 'al-dia';
    return { ...state, action, changed };
  }

  /** Sube una copia. Con `force` reemplaza también las de otras PCs: la persona ya eligió esta. */
  async publish({ fingerprint, backup, force = false }) {
    const config = this.config();
    const { copies, news } = await this.inspect(config);
    if (news.length && !force) throw conflicted();
    const id = randomUUID(), createdAt = new Date(this.now()).toISOString();
    const replaces = [...new Set([...copies.map(copy => copy.id), ...(config.base ? [config.base] : [])])];
    const meta = { format: 1, id, channel: config.channel, device: config.device, version: this.version, replaces, fingerprint, backupHash: digest(backup), createdAt };
    const nonce = randomBytes(12), cipher = createCipheriv('aes-256-gcm', Buffer.from(config.key, 'hex'), nonce);
    const body = Buffer.concat([cipher.update(JSON.stringify(meta)), cipher.final()]);
    const header = Buffer.concat([nonce, cipher.getAuthTag(), body]);
    if (header.length > HEADER_LIMIT - PREFIX) throw damaged();
    const prefix = Buffer.alloc(PREFIX); COPY_MAGIC.copy(prefix); prefix.writeUInt32BE(header.length, COPY_MAGIC.length);
    const bytes = Buffer.concat([prefix, header, backup]);
    const item = await this.account(config).upload(`EscuchaInterna ${createdAt.slice(0, 16).replace('T', ' ').replace(':', '.')} ${id}.eicloud`, bytes);
    this.headers.set(id, { ...meta, offset: PREFIX + header.length });
    this.save({ base: id, baseline: fingerprint, known: replaces, savedAt: createdAt });
    this.uploaded = { id, hash: digest(bytes), item };
    // Retirar copias viejas nunca hace fallar una subida que ya terminó.
    const fresh = { ...meta, item };
    for (const copy of expendable([...copies, fresh], [fresh], this.now())) {
      try { await this.account().remove(copy.item); this.headers.delete(copy.id); } catch { break; }
    }
    return { id, createdAt };
  }

  /** Descarga una copia y la comprueba entera antes de que sustituya nada. */
  async download(copy) {
    if (compareVersions(copy.version, this.version) > 0) throw newer();
    const config = this.config();
    const bytes = await this.account(config).read(copy.item);
    const meta = this.readHeader(bytes, config, copy.id);
    const backup = bytes.subarray(meta.offset);
    if (digest(backup) !== meta.backupHash) throw damaged();
    return { meta, payload: decodeBackup(backup, config.code) };
  }

  /**
   * La copia ya está en esta PC. Si `others` trae más copias vigentes, la próxima subida las
   * reemplaza; por eso se olvida la huella y se vuelve a subir.
   */
  received(copy, fingerprint, others = []) {
    return this.save({ base: copy.id, baseline: others.length ? null : fingerprint, known: [...new Set([...copy.replaces, ...others.flatMap(other => [other.id, ...other.replaces])])], savedAt: copy.createdAt, away: false });
  }

  /** `true` si la última copia se puede volver a bajar íntegra. Se exige antes de quitar la de esta PC. */
  async confirm() {
    const config = this.config();
    const copy = (await this.inspect(config)).copies.find(candidate => candidate.id === config.base);
    if (!copy) return false;
    const bytes = await this.account(config).read(copy.item);
    if (this.uploaded?.id === copy.id) return digest(bytes) === this.uploaded.hash;
    const meta = this.readHeader(bytes, config, copy.id);
    return digest(bytes.subarray(meta.offset)) === meta.backupHash;
  }

  disconnect() { fs.rmSync(this.configFile, { force: true }); this.current = null; this.headers.clear(); }
}

/** Quita de esta PC la consulta que ya está comprobada en la nube, y las copias de antes de actualizar. */
function clearLocal({ userData, workspace, copiesFolder }) {
  if (path.dirname(workspace) !== path.resolve(userData)) throw new Error('No se pudo ubicar la carpeta de datos de Windows.');
  fs.rmSync(path.join(userData, copiesFolder), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  fs.rmSync(workspace, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

module.exports = { CloudConsultation, MODES, PROVIDERS, newRecoveryCode, parseRecoveryCode, expendable, clearLocal, HEADER_LIMIT };
