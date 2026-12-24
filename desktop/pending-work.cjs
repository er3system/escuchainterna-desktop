// Lo que la consulta aún no ha guardado. Una ventana con vistas se cierra sin pasar por
// `beforeunload`, así que antes de cerrar, respaldar, sincronizar o recargar se le pide a la
// página que guarde (`src/shared/infrastructure/autosave/pendingSaves.ts`) y se espera.
const FLUSH_TIMEOUT_MS = 8000;
const FLUSH_SCRIPT = 'window.escuchaPendingSaves ? window.escuchaPendingSaves.flush() : true';

/** `true` si no quedaba nada pendiente o se guardó; `false` si no se pudo confirmar. */
async function flushPendingWork(contents, timeout = FLUSH_TIMEOUT_MS) {
  if (!contents || contents.isDestroyed() || contents.isCrashed()) return true;
  let timer;
  const expired = new Promise(resolve => { timer = setTimeout(() => resolve(false), timeout); });
  try { return (await Promise.race([contents.executeJavaScript(FLUSH_SCRIPT), expired])) === true; }
  catch { return false; }
  finally { clearTimeout(timer); }
}

module.exports = { flushPendingWork, FLUSH_TIMEOUT_MS };
