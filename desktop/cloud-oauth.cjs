// Permiso de la cuenta de Google o Microsoft: se pide en el navegador de la persona y vuelve a un
// puerto de esta PC. El programa nunca ve la contraseña de la cuenta.
const http = require('node:http');
const { randomBytes, createHash, timingSafeEqual } = require('node:crypto');

const TIMEOUT_MS = 5 * 60_000;
const SERVICES = {
  google: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    // Solo los archivos que crea EscuchaInterna, nunca el resto del Drive.
    permission: 'https://www.googleapis.com/auth/drive.file',
    scope: 'openid email https://www.googleapis.com/auth/drive.file',
    host: '127.0.0.1',
    extra: { access_type: 'offline', prompt: 'consent select_account' },
  },
  microsoft: {
    authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    // Solo la carpeta propia del programa en OneDrive (Aplicaciones › EscuchaInterna).
    permission: 'Files.ReadWrite.AppFolder',
    scope: 'openid email profile offline_access Files.ReadWrite.AppFolder',
    // Microsoft acepta cualquier puerto únicamente con el nombre `localhost`.
    host: 'localhost',
    extra: { prompt: 'select_account', response_mode: 'query' },
  },
};

const failure = (code, error) => Object.assign(error, { code });
const canceled = () => failure('canceled', new Error('No se dio el permiso. Tu consulta no cambió.'));
const refused = () => failure('reconnect', new Error('La cuenta ya no autoriza a EscuchaInterna. Vuelve a conectarla.'));
const offline = () => failure('offline', new Error('No hay conexión con la nube. Tu consulta se conserva y se volverá a intentar.'));
const badAnswer = () => failure('error', new Error('La nube respondió algo inesperado. Tu consulta se conserva.'));

function sameText(left, right) {
  const a = Buffer.from(String(left)), b = Buffer.from(String(right));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Correo de la cuenta, para mostrarlo. Llega por TLS desde el propio servicio. */
function accountEmail(idToken) {
  try {
    const claims = JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString());
    const email = claims.email ?? claims.preferred_username;
    return typeof email === 'string' ? email.slice(0, 254) : '';
  } catch { return ''; }
}

async function requestToken({ provider, client, fetch, body }) {
  const form = new URLSearchParams({ client_id: client.id, ...(client.secret ? { client_secret: client.secret } : {}), ...body });
  let response;
  try {
    response = await fetch(SERVICES[provider].token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form.toString(), signal: AbortSignal.timeout(30_000) });
  } catch { throw offline(); }
  const value = await response.json().catch(() => null);
  if (!response.ok) {
    if (['invalid_grant', 'interaction_required', 'consent_required'].includes(value?.error)) throw refused();
    throw response.status >= 500 || response.status === 429 ? offline() : badAnswer();
  }
  if (typeof value?.access_token !== 'string' || !value.access_token) throw badAnswer();
  return value;
}

async function refreshAccess({ provider, client, fetch, refreshToken }) {
  const value = await requestToken({ provider, client, fetch, body: { grant_type: 'refresh_token', refresh_token: refreshToken, ...(provider === 'microsoft' ? { scope: SERVICES.microsoft.scope } : {}) } });
  // Microsoft entrega una llave nueva en cada renovación; Google conserva la misma.
  return { accessToken: value.access_token, expires: Date.now() + (Number(value.expires_in) || 3600) * 1000 - 60_000, refreshToken: value.refresh_token ?? refreshToken };
}

function listen(server, host) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(host.port, host.address, () => { server.removeListener('error', reject); resolve(server.address().port); });
  });
}

/** Quién es la persona en Google. Llega por TLS desde Google y tiene que ser la respuesta a esta petición. */
function googleIdentity(idToken, client, nonce, now = Date.now()) {
  let claims;
  try { claims = JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString()); } catch { throw badAnswer(); }
  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss) || claims.aud !== client.id || !sameText(claims.nonce ?? '', nonce)
    || !(Number(claims.exp) * 1000 > now) || typeof claims.sub !== 'string' || !/^[\w-]{1,255}$/.test(claims.sub) || claims.email_verified !== true || email.length > 254 || !email.includes('@')) throw badAnswer();
  return { subject: claims.sub, email };
}

/**
 * Abre el navegador y espera la respuesta. `page(ok)` es la página que ve la persona al volver;
 * `signal` permite cancelar desde el programa. Con `identify` (solo Google) la respuesta dice además
 * quién es la persona, y el permiso de archivos se pide únicamente si `files`; puede no darlo.
 */
async function authorize({ provider, client, fetch, openBrowser, page, signal, identify = false, files = true, timeout = TIMEOUT_MS }) {
  const service = SERVICES[provider];
  const state = randomBytes(32).toString('base64url'), verifier = randomBytes(32).toString('base64url'), nonce = randomBytes(32).toString('base64url');
  let settle;
  const answer = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  answer.catch(() => {});
  const receive = (request, response) => {
    let url;
    try { url = new URL(request.url, 'http://localhost'); } catch { response.writeHead(400).end(); return; }
    if (request.method !== 'GET' || url.pathname !== '/' || !sameText(url.searchParams.get('state') ?? '', state)) { response.writeHead(404).end(); return; }
    const code = url.searchParams.get('code');
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", Connection: 'close' });
    response.end(page(Boolean(code)));
    if (code) settle.resolve(code); else settle.reject(canceled());
  };
  const servers = [http.createServer(receive)];
  const abort = () => settle.reject(canceled());
  let timer;
  try {
    const port = await listen(servers[0], { port: 0, address: '127.0.0.1' });
    if (service.host === 'localhost') {
      // Algunos Windows resuelven `localhost` primero a IPv6.
      const second = http.createServer(receive);
      try { await listen(second, { port, address: '::1' }); servers.push(second); } catch { /* Sin IPv6 basta con 127.0.0.1. */ }
    }
    if (signal?.aborted) throw canceled();
    signal?.addEventListener('abort', abort, { once: true });
    timer = setTimeout(abort, timeout);
    const redirect = `http://${service.host}:${port}${provider === 'google' ? '/' : ''}`;
    const query = new URLSearchParams({ client_id: client.id, redirect_uri: redirect, response_type: 'code', scope: files ? service.scope : 'openid email', state, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', ...(files ? service.extra : { prompt: 'select_account' }), ...(identify ? { nonce } : {}) });
    await openBrowser(`${service.authorize}?${query}`);
    const code = await answer;
    const value = await requestToken({ provider, client, fetch, body: { grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: verifier } });
    const identity = identify ? googleIdentity(value.id_token, client, nonce) : null;
    // En Google la persona puede desmarcar el permiso de Drive y aun así continuar.
    const granted = String(value.scope ?? '').toLowerCase().split(' ');
    const allowed = files && granted.some(scope => scope === service.permission.toLowerCase() || scope.endsWith(`/${service.permission.toLowerCase()}`));
    if (identity && !(allowed && typeof value.refresh_token === 'string')) return { identity, tokens: null };
    if (!allowed) throw failure('permission', new Error('Falta marcar el permiso para guardar archivos. Vuelve a conectar y acéptalo.'));
    if (typeof value.refresh_token !== 'string') throw badAnswer();
    const tokens = { provider, account: accountEmail(value.id_token), accessToken: value.access_token, expires: Date.now() + (Number(value.expires_in) || 3600) * 1000 - 60_000, refreshToken: value.refresh_token };
    return identity ? { identity, tokens } : tokens;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
    for (const server of servers) { server.close(); server.closeIdleConnections?.(); }
  }
}

module.exports = { SERVICES, authorize, refreshAccess, failure, canceled, refused, offline, badAnswer };
