// Lleva y trae la consulta entre esta PC y la nube: al abrir, mientras se trabaja y al cerrar.
// Las ventanas, los diálogos y el servidor local los presta `main.cjs`.
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { restoreBackup, rollbackRestoration } = require('./storage.cjs');
const { workspaceFingerprint } = require('./synchronization.cjs');
const { newRecoveryCode, clearLocal, MODES, PROVIDERS } = require('./cloud.cjs');
const { COPIES_FOLDER } = require('./updates.cjs');
const { previousWorkspaces } = require('./data-location.cjs');

const STAGING_PREFIX = 'nube-tmp-';
const INTERVAL_MS = 10 * 60_000;
const OPENING_MS = 8000;
const PERMISSION_MS = 15 * 60_000;

/**
 * deps: { cloud, userData, workspace, safeStorage, secrets(), database: { snapshot, fingerprint, validate, accounts },
 *   runJob(data), ask(options) → índice, codeWindow(options), wait(text, button?) → { close, pressed },
 *   openBrowser(url), page(ok), pause(), resume(returnPath), texts(), said(error) }
 */
class CloudDesk {
  constructor(deps) {
    Object.assign(this, deps);
    this.state = 'al-dia'; this.message = ''; this.news = []; this.heads = []; this.working = false;
    this.queue = Promise.resolve(); this.packing = Promise.resolve(); this.announced = new Set();
  }

  databaseFile() { return path.join(this.workspace, 'escuchainterna.db'); }
  fingerprint() { return workspaceFingerprint(this.workspace, this.database.fingerprint(this.databaseFile())); }
  configured() { try { return this.cloud.config(); } catch { return null; } }

  /** Lo justo para la barra de la consulta. `null` si no hay nube conectada. */
  summary() {
    const { connected, provider, state, savedAt } = this.status();
    return connected ? { provider, saved: state === 'al-dia' && Boolean(savedAt) } : null;
  }

  status() {
    const available = PROVIDERS.filter(provider => this.cloud.clients[provider]);
    let config, unreadable = false;
    try { config = this.cloud.config(); } catch (error) { unreadable = true; this.message = this.said(error); }
    if (!config) return { available, connected: false, connecting: Boolean(this.connecting), working: this.working, state: unreadable ? 'error' : 'al-dia', message: unreadable ? this.message : '', copies: [] };
    return { available, connected: true, connecting: Boolean(this.connecting), working: this.working, provider: config.provider, account: config.account, mode: config.mode, savedAt: config.savedAt, state: this.state, message: this.message,
      copies: this.news.map(copy => ({ id: copy.id, createdAt: copy.createdAt, thisDevice: copy.device === config.device })) };
  }

  /** Una operación con la nube cada vez. */
  run(operation) {
    const next = this.queue.then(async () => { this.working = true; try { return await operation(); } finally { this.working = false; } });
    this.queue = next.catch(() => {});
    return next;
  }

  fail(error) {
    this.state = { offline: 'sin-conexion', reconnect: 'reconectar', full: 'llena', conflict: 'elegir', version: 'actualizar' }[error.code] ?? 'error';
    this.message = this.said(error);
  }

  /** Quien vaya a parar el servidor o a mover la consulta espera a que termine de copiarse. */
  idle() { return this.packing; }

  pack(baseline, password) {
    const work = async () => {
      const staging = path.join(this.userData, `${STAGING_PREFIX}${randomUUID()}`);
      fs.mkdirSync(staging);
      try {
        const databaseDigest = await this.database.snapshot(this.databaseFile(), path.join(staging, 'escuchainterna.db'));
        const answer = await this.runJob({ workspace: this.workspace, staging, databaseDigest, baseline, secrets: this.secrets(), password });
        if (answer.error) throw new Error(answer.error);
        return { fingerprint: answer.fingerprint, backup: answer.backup && Buffer.from(answer.backup) };
      } finally { fs.rmSync(staging, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
    };
    const result = work();
    this.packing = result.then(() => {}, () => {});
    return result;
  }

  async synchronize(force = false) {
    const config = this.cloud.config();
    if (!config) return;
    try {
      let packed = await this.pack(config.baseline, config.code);
      const plan = await this.cloud.plan(packed.fingerprint);
      this.news = plan.news; this.heads = plan.heads;
      if (force || plan.action === 'subir') {
        if (!packed.backup) packed = await this.pack(null, config.code);
        await this.cloud.publish({ ...packed, force });
        this.news = [];
        this.state = 'al-dia';
      } else this.state = plan.action;
      this.message = '';
    } catch (error) { this.fail(error); throw error; }
  }

  /** Sustituye la consulta de esta PC por una copia ya comprobada. Devuelve la carpeta anterior. */
  restore(copy, downloaded, others) {
    const existed = fs.existsSync(this.workspace);
    const previous = restoreBackup(this.workspace, downloaded.payload, this.safeStorage, this.database.validate);
    try { this.cloud.received(copy, this.fingerprint(), others); }
    catch (error) { if (existed) rollbackRestoration(this.workspace, previous); throw error; }
    this.state = 'al-dia'; this.message = ''; this.news = [];
    return existed ? previous : null;
  }

  /** `keep`: la consulta de esta PC tenía cambios propios y se conserva como consulta anterior. */
  async bring(copy, others, { keep, returnPath }) {
    const downloaded = await this.cloud.download(copy);
    if (!(await this.pause())) return false;
    let previous = null;
    try {
      previous = this.restore(copy, downloaded, others);
      await this.resume(returnPath);
    } catch (error) {
      // La consulta anterior sigue completa en su carpeta aunque no se pueda volver a abrir.
      if (previous) { try { rollbackRestoration(this.workspace, previous); this.cloud.save({ baseline: null, base: null }); } catch { /* Se conservan las dos carpetas. */ } }
      await this.resume(returnPath);
      throw error;
    }
    if (previous && !keep) fs.rmSync(previous, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    return true;
  }

  async connect({ provider, mode }, returnPath) {
    if (this.connecting) throw new Error('Ya hay una conexión abierta en tu navegador.');
    if (!PROVIDERS.includes(provider) || !MODES.includes(mode)) throw new Error('Elige Google Drive u OneDrive.');
    if (this.configured()) throw new Error('Esta PC ya está conectada a una nube. Desconéctala antes de usar otra.');
    this.connecting = new AbortController();
    // Si acaba de aceptarlo al crear su cuenta con Google, no se le vuelve a preguntar.
    const tokens = this.takePermission(provider);
    let session;
    try { session = await this.cloud.open({ provider, tokens, openBrowser: this.openBrowser, page: this.page, signal: this.connecting.signal }); }
    finally { this.connecting = null; }
    this.focus?.();
    const empty = this.database.accounts(this.databaseFile()) === 0;
    const joined = session.channels.length > 0 && await this.enterCode(session, mode, !empty);
    if (session.channels.length > 0 && !joined) return this.status();
    if (joined !== true) {
      if (empty) throw new Error('En esa cuenta no hay una consulta guardada. Crea primero tu cuenta de EscuchaInterna y conecta la nube después.');
      const code = newRecoveryCode();
      if (await this.codeWindow({ purpose: 'new', code }) !== 'done') return this.status();
      await this.run(async () => { await this.cloud.create(session, code, mode); await this.synchronize(); });
      return this.status();
    }
    await this.run(async () => {
      if (!empty) return this.synchronize();
      const { heads } = await this.cloud.inspect();
      const [latest, ...others] = heads.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      try {
        if (!latest) throw new Error('En esa cuenta no hay una consulta guardada. Crea primero tu cuenta de EscuchaInterna y conecta la nube después.');
        if (!(await this.bring(latest, [], { keep: false, returnPath }))) this.cloud.disconnect();
        else if (others.length) { this.news = others; this.heads = heads; this.state = 'elegir'; }
      } catch (error) { if (this.configured()?.base === null) this.cloud.disconnect(); throw error; }
    });
    return this.status();
  }

  /** `true`: el código abrió la copia. `'new'`: no lo tiene y empieza una copia nueva. `false`: canceló. */
  async enterCode(session, mode, canRestart) {
    let error = '';
    for (;;) {
      const answer = await this.codeWindow({ purpose: 'enter', account: session.email, canRestart, error });
      if (answer === null) return false;
      if (answer === 'lost') {
        const { lostCode, cancel } = this.texts();
        if (await this.ask({ type: 'warning', title: lostCode.title, message: lostCode.message, detail: lostCode.detail, buttons: [cancel, lostCode.confirm] }) === 1) return 'new';
        continue;
      }
      try { await this.cloud.join(session, answer, mode); return true; }
      catch (caught) { if (caught.code !== 'code') throw caught; error = this.said(caught); }
    }
  }

  /** Entrar o crear la cuenta con Google. El permiso de Drive, si lo dio, espera a `connect`. */
  async identify({ files = false } = {}) {
    if (this.connecting) throw new Error('Ya hay una conexión abierta en tu navegador.');
    this.permission = null;
    this.connecting = new AbortController();
    let answer;
    try { answer = await this.cloud.identify({ files, openBrowser: this.openBrowser, page: this.page, signal: this.connecting.signal }); }
    finally { this.connecting = null; }
    this.focus?.();
    if (answer.tokens) this.permission = { tokens: answer.tokens, until: Date.now() + PERMISSION_MS };
    return { ...answer.identity, files: Boolean(answer.tokens) };
  }

  /** Un permiso guardado sirve una sola vez y por poco tiempo; nunca sale de la memoria. */
  takePermission(provider) {
    const permission = this.permission;
    this.permission = null;
    return permission && permission.tokens.provider === provider && permission.until > Date.now() ? permission.tokens : undefined;
  }

  cancel() { this.connecting?.abort(); return this.status(); }

  async reconnect() {
    if (this.connecting) throw new Error('Ya hay una conexión abierta en tu navegador.');
    this.connecting = new AbortController();
    try { await this.cloud.reopen({ openBrowser: this.openBrowser, page: this.page, signal: this.connecting.signal }); }
    finally { this.connecting = null; }
    this.focus?.();
    this.state = 'al-dia'; this.message = '';
  }

  async setMode(mode) {
    if (!MODES.includes(mode)) throw new Error('Elige cómo quieres trabajar.');
    if (this.configured()?.mode === mode) return this.status();
    if (mode === 'nube') {
      const { onlyCloud, cancel } = this.texts();
      const kept = previousWorkspaces(this.userData).length;
      if (await this.ask({ type: 'question', title: onlyCloud.title, message: onlyCloud.message, detail: `${onlyCloud.detail}${kept ? onlyCloud.previous(kept) : ''}`, buttons: [cancel, onlyCloud.confirm] }) !== 1) return this.status();
    }
    this.cloud.save({ mode });
    return this.status();
  }

  async disconnect() {
    const { disconnect, cancel } = this.texts();
    if (await this.ask({ type: 'question', title: disconnect.title, message: disconnect.message, detail: disconnect.detail, buttons: [cancel, disconnect.confirm] }) !== 1) return this.status();
    await this.run(async () => { this.cloud.disconnect(); this.state = 'al-dia'; this.message = ''; this.news = []; });
    return this.status();
  }

  /** `id` de una copia, o `esta-pc` para seguir con la consulta que está abierta. */
  async choose(id, returnPath) {
    const copy = this.news.find(candidate => candidate.id === id);
    if (id !== 'esta-pc' && !copy) throw new Error('La versión ha cambiado. Actualiza el estado antes de recibir.');
    const local = this.state === 'elegir';
    const { chooseLocal, chooseCloud, cancel } = this.texts();
    const text = copy ? chooseCloud : chooseLocal;
    if (await this.ask({ type: 'warning', title: text.title, message: text.message, detail: copy && !local ? chooseCloud.simple : text.detail, buttons: [cancel, text.confirm] }) !== 1) return this.status();
    await this.run(async () => {
      if (!copy) return this.synchronize(true);
      // También la que esta PC hubiera subido a la vez: la próxima copia las reemplaza a todas.
      const others = this.heads.filter(other => other.id !== copy.id);
      try { await this.bring(copy, others, { keep: true, returnPath }); } catch (error) { this.fail(error); throw error; }
    });
    return this.status();
  }

  async syncNow() {
    if (!this.configured()) return this.status();
    try { await this.run(() => this.synchronize()); } catch { /* El estado ya dice qué pasó. */ }
    return this.status();
  }

  async showCode() {
    const config = this.cloud.config();
    if (config) await this.codeWindow({ purpose: 'view', code: config.code });
  }

  /** Cada cierto tiempo, sin molestar: solo avisa una vez por cada copia nueva de otra PC. */
  async tick() {
    if (!this.configured() || this.working || this.connecting) return;
    await this.syncNow();
    const fresh = this.news.filter(copy => !this.announced.has(copy.id));
    if (!fresh.length || !['traer', 'elegir'].includes(this.state)) return;
    fresh.forEach(copy => this.announced.add(copy.id));
    const { arrived, later } = this.texts();
    if (await this.ask({ type: 'info', title: arrived.title, message: arrived.message, detail: arrived.detail, buttons: [later, arrived.open] }) === 1) await this.openScreen();
  }

  start() { setTimeout(() => void this.tick(), 20_000); this.timer = setInterval(() => void this.tick(), INTERVAL_MS); }

  /** Antes de abrir la consulta. `false`: la persona prefiere cerrar el programa. */
  async opening() {
    for (const entry of fs.readdirSync(this.userData, { withFileTypes: true })) if (entry.isDirectory() && entry.name.startsWith(STAGING_PREFIX)) fs.rmSync(path.join(this.userData, entry.name), { recursive: true, force: true });
    let config;
    const text = this.texts();
    try { config = this.cloud.config(); }
    catch (error) {
      if (fs.existsSync(this.databaseFile())) return true;
      // Sin consulta en esta PC y sin poder leer la conexión: nunca se abre una vacía sin decirlo.
      if (await this.ask({ type: 'error', title: text.opening.failed, message: this.said(error), detail: text.opening.again, buttons: [text.opening.quit, text.opening.restart] }) !== 1) return false;
      this.cloud.disconnect();
      return true;
    }
    if (!config) return true;
    if (!config.away) { await this.openingFromPc(config, text); return true; }
    for (;;) {
      const wait = this.wait(text.opening.bringing);
      let problem;
      try {
        const { heads } = await this.cloud.inspect();
        const [latest, ...others] = heads.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        if (!latest) throw new Error('No encontramos tu consulta en la nube. Revisa si sus archivos están en la papelera de tu cuenta.');
        const downloaded = await this.cloud.download(latest);
        // Restos de un cierre a medias: lo que había ya estaba comprobado en la nube.
        fs.rmSync(this.workspace, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
        this.restore(latest, downloaded, []);
        if (others.length) { this.news = others; this.heads = heads; this.state = 'elegir'; }
        return true;
      } catch (error) { problem = error; }
      finally { wait.close(); }
      const expired = problem.code === 'reconnect';
      const answer = await this.ask({ type: 'error', title: text.opening.failed, message: this.said(problem), detail: text.opening.detail, buttons: [text.opening.quit, expired ? text.opening.reconnect : text.opening.retry], defaultId: 1 });
      if (answer !== 1) return false;
      if (expired) { try { await this.reconnect(); } catch { /* Se vuelve a preguntar. */ } }
    }
  }

  // La consulta está en esta PC: se abre siempre. Solo se cambia si la nube trae una continuación.
  async openingFromPc(config, text) {
    if (!fs.existsSync(this.databaseFile())) return;
    let wait, timer;
    try {
      const late = new Promise((_, reject) => { timer = setTimeout(() => reject(Object.assign(new Error(), { code: 'offline' })), OPENING_MS); });
      const inspected = this.cloud.inspect(config);
      inspected.catch(() => {});
      if (!(await Promise.race([inspected, late])).news.length) return;
      const plan = await this.cloud.plan(this.fingerprint());
      this.news = plan.news; this.heads = plan.heads;
      if (plan.action !== 'traer') { if (plan.news.length) this.state = plan.action; return; }
      wait = this.wait(text.opening.bringing);
      const previous = this.restore(plan.news[0], await this.cloud.download(plan.news[0]), []);
      if (previous) fs.rmSync(previous, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch (error) { if (error.message) this.fail(error); }
    finally { clearTimeout(timer); wait?.close(); }
  }

  /** Con el servidor ya parado: última copia y, en modo «solo nube», quita la consulta de esta PC. */
  async closing() {
    clearInterval(this.timer);
    this.cancel();
    const config = this.configured();
    if (!config || !fs.existsSync(this.databaseFile())) return;
    const text = this.texts().closing;
    for (;;) {
      const wait = this.wait(text.saving, text.skip);
      let problem = null, skipped = false;
      const work = this.run(async () => {
        await this.synchronize();
        if (config.mode !== 'nube' || skipped) return;
        if (this.state === 'elegir') throw new Error('Hay cambios de otra PC. Elige con cuál versión quieres seguir.');
        if (this.state !== 'traer' && !(await this.cloud.confirm())) throw new Error('La copia de la nube todavía no se pudo comprobar.');
        if (skipped) return;
        // Primero se anota que la consulta vive en la nube; si se corta aquí, al abrir se vuelve a traer.
        this.cloud.save({ away: true });
        clearLocal({ userData: this.userData, workspace: this.workspace, copiesFolder: COPIES_FOLDER });
      });
      work.catch(() => {});
      try { await Promise.race([work, wait.pressed.then(() => { skipped = true; })]); }
      catch (error) { problem = error; }
      finally { wait.close(); }
      if (!problem || config.mode !== 'nube') return;
      if (await this.ask({ type: 'warning', title: text.title, message: text.message, detail: `${this.said(problem)}\n\n${text.detail}`, buttons: [text.leave, text.retry], defaultId: 1 }) !== 1) return;
    }
  }
}

module.exports = { CloudDesk, STAGING_PREFIX };
