const assert = require('node:assert/strict');

const idToken = claims => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x`;

/** Google Drive y OneDrive de mentira: hablan el mismo HTTP que los de verdad. */
function fakeCloud(provider) {
  const cloud = { files: new Map(), online: true, revoked: false, full: false, deny: false, partial: false, refresh: 'llave-1', keys: new Set(["llave-1"]), valid: new Set(), issued: 0, requests: [], sessions: new Map(), chunks: 0 };
  const reply = (value, status = 200, headers = {}) => new Response(Buffer.isBuffer(value) ? value : value === null ? null : JSON.stringify(value), { status, headers });
  const scope = provider === 'google' ? 'openid https://www.googleapis.com/auth/drive.file' : 'openid https://graph.microsoft.com/Files.ReadWrite.AppFolder';
  const range = (bytes, headers) => { const end = /bytes=0-(\d+)/.exec(headers.Range ?? '')?.[1]; return end ? reply(bytes.subarray(0, Number(end) + 1), 206) : reply(bytes); };
  const store = (name, bytes, properties) => { const id = `archivo-${cloud.files.size + 1}-${Math.random().toString(36).slice(2)}`; cloud.files.set(id, { id, name, bytes, properties }); return cloud.files.get(id); };
  cloud.fetch = async (address, { method = 'GET', headers = {}, body } = {}) => {
    const url = new URL(address);
    cloud.requests.push({ method, url: url.href, authorized: Boolean(headers.Authorization) });
    if (!cloud.online) throw new TypeError('fetch failed');
    if (url.pathname.endsWith('/token')) {
      const form = new URLSearchParams(body);
      if (form.get('grant_type') === 'refresh_token' && (cloud.revoked || !cloud.keys.has(form.get('refresh_token')))) return reply({ error: 'invalid_grant' }, 400);
      if (form.get('grant_type') === 'authorization_code') { assert.ok(form.get('code_verifier').length > 40); cloud.revoked = false; cloud.redirect = form.get('redirect_uri'); }
      if (provider === 'microsoft') cloud.keys.add(cloud.refresh = `llave-${++cloud.issued + 1}`);
      cloud.access = `acceso-${++cloud.issued}`; cloud.valid.add(cloud.access);
      return reply({ access_token: cloud.access, refresh_token: provider === 'google' && form.get('grant_type') === 'refresh_token' ? undefined : cloud.refresh, expires_in: 3600, scope: cloud.partial || cloud.asked === 'openid email' ? 'openid' : scope,
        id_token: idToken({ iss: 'https://accounts.google.com', aud: form.get('client_id'), sub: 'persona-1', email: 'psicologa@example.test', email_verified: true, exp: Date.now() / 1000 + 3600, nonce: cloud.nonce, ...cloud.claims }) });
    }
    const upload = cloud.sessions.get(url.href);
    if (upload && provider === 'microsoft') {
      assert.equal(headers.Authorization, undefined, 'la dirección de subida no recibe la llave de la cuenta');
      const [, start, end, total] = /bytes (\d+)-(\d+)\/(\d+)/.exec(headers['Content-Range']).map(Number);
      assert.equal(start, upload.bytes.length); assert.equal(end - start + 1, body.length);
      upload.bytes = Buffer.concat([upload.bytes, body]); cloud.chunks++;
      if (upload.bytes.length < total) return reply({ nextExpectedRanges: [`${upload.bytes.length}-`] }, 202);
      const file = store(upload.name, upload.bytes);
      return reply({ id: file.id, name: file.name, size: file.bytes.length }, 201);
    }
    if (!cloud.valid.has(headers.Authorization?.slice(7))) return reply({}, 401);
    if (method === 'DELETE') { cloud.files.delete(url.pathname.split('/').pop()); return reply(null, 204); }
    if (provider === 'google') {
      if (upload) { const file = store(upload.name, Buffer.from(body), upload.appProperties); return reply({ id: file.id, name: file.name, size: String(file.bytes.length) }); }
      if (url.pathname.startsWith('/upload/')) {
        if (cloud.full) return reply({ error: { errors: [{ reason: 'storageQuotaExceeded' }] } }, 403);
        const location = `https://www.googleapis.com/upload/sesion/${cloud.sessions.size}`; cloud.sessions.set(location, JSON.parse(body));
        return reply({}, 200, { location });
      }
      if (method === 'POST') { const value = JSON.parse(body); return reply({ id: store(value.name, Buffer.alloc(0), value.appProperties).id }); }
      if (url.pathname === '/drive/v3/files') { const mark = /value='(\w+)'/.exec(url.searchParams.get('q'))[1]; return reply({ files: [...cloud.files.values()].filter(file => file.properties?.escuchainterna === mark).map(file => ({ id: file.id, name: file.name, size: String(file.bytes.length) })) }); }
      return range(cloud.files.get(url.pathname.split('/').pop()).bytes, headers);
    }
    if (url.pathname.endsWith('/children')) return reply({ value: [...cloud.files.values()].map(file => ({ id: file.id, name: file.name, size: file.bytes.length, file: {} })) });
    if (url.pathname.endsWith('createUploadSession')) {
      if (cloud.full) return reply({ error: { code: 'quotaLimitReached' } }, 507);
      const location = `https://subidas.example.test/${cloud.sessions.size}`; cloud.sessions.set(location, { name: decodeURIComponent(/approot:\/(.+):\//.exec(url.pathname)[1]), bytes: Buffer.alloc(0) });
      return reply({ uploadUrl: location });
    }
    return range(cloud.files.get(url.pathname.split('/').at(-2)).bytes, headers);
  };
  /** La persona acepta (o no) en su navegador. */
  cloud.browser = async address => {
    const url = new URL(address);
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    cloud.asked = cloud.scope = url.searchParams.get('scope'); cloud.nonce = url.searchParams.get('nonce') ?? undefined; cloud.prompt = url.searchParams.get('prompt');
    const target = new URL(url.searchParams.get('redirect_uri'));
    const foreign = await fetch(`http://127.0.0.1:${target.port}/?code=robado&state=otro`);
    assert.equal(foreign.status, 404);
    target.hostname = '127.0.0.1';
    target.search = new URLSearchParams({ state: url.searchParams.get('state'), ...(cloud.deny ? { error: 'access_denied' } : { code: 'codigo' }) });
    await (await fetch(target)).text();
  };
  cloud.copies = () => [...cloud.files.values()].filter(file => file.name.endsWith('.eicloud'));
  return cloud;
}

module.exports = { fakeCloud };
