const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const NAME = 'EscuchaInterna-0.10.0-Windows-x64.exe';
const files = { [NAME]: Buffer.from('0123456789'), 'version.txt': Buffer.from(`EscuchaInterna-version-1\nfirma\n{\n  "file": "${NAME}"\n}\n`), 'secreto.txt': Buffer.from('no') };
const bucket = content => ({
  head: async name => content[name] ? { size: content[name].length, httpEtag: '"abc"' } : null,
  get: async (name, options) => {
    if (!content[name]) return null;
    const body = options?.range ? content[name].subarray(options.range.offset, options.range.offset + options.range.length) : content[name];
    return { body, text: async () => body.toString() };
  },
});
let serve;
before(async () => {
  const { onRequest } = await import(pathToFileURL(path.join(__dirname, '..', '..', 'descargas', 'functions', '[[path]].js')).href);
  serve = (route, { method = 'GET', headers = {}, content = files } = {}) => onRequest({ request: new Request(`https://descargas.test${route}`, { method, headers }), env: { DESCARGAS: bucket(content) } });
});

test('el instalador se descarga entero, por tramos y sin poder escribir', async () => {
  const whole = await serve(`/${NAME}`);
  assert.equal(whole.status, 200);
  assert.equal(await whole.text(), '0123456789');
  assert.equal(whole.headers.get('Content-Length'), '10');
  assert.match(whole.headers.get('Content-Disposition'), /attachment/);
  for (const [range, status, text, content] of [['bytes=4-', 206, '456789', 'bytes 4-9/10'], ['bytes=2-3', 206, '23', 'bytes 2-3/10'], ['bytes=-3', 206, '789', 'bytes 7-9/10'], ['bytes=0-99', 206, '0123456789', 'bytes 0-9/10'], ['bytes=10-', 416, '', 'bytes */10'], ['bytes=5-2', 200, '0123456789', null], ['otra cosa', 200, '0123456789', null]]) {
    const part = await serve(`/${NAME}`, { headers: { Range: range } });
    assert.equal(part.status, status, range);
    assert.equal(await part.text(), text, range);
    assert.equal(part.headers.get('Content-Range'), content, range);
  }
  assert.equal((await serve(`/${NAME}`, { headers: { Range: 'bytes=4-', 'If-Range': '"otra"' } })).status, 200);
  const head = await serve(`/${NAME}`, { method: 'HEAD' });
  assert.equal(head.headers.get('Content-Length'), '10');
  assert.equal((await serve(`/${NAME}`, { method: 'PUT' })).status, 405);
});

test('el enlace fijo lleva a la última versión y el aviso nunca se guarda en caché', async () => {
  const last = await serve('/ultima');
  assert.equal(last.status, 302);
  assert.equal(last.headers.get('Location'), `https://descargas.test/${NAME}`);
  assert.equal((await serve('/ultima', { content: {} })).status, 503);
  const notice = await serve('/version.txt');
  assert.equal(notice.headers.get('Cache-Control'), 'no-store');
  assert.equal((await serve('/')).headers.get('Location'), 'https://escuchainterna.com/');
});

test('del depósito solo sale lo que se publica', async () => {
  for (const route of ['/secreto.txt', `/carpeta/${NAME}`, '/EscuchaInterna-0.11.0-Windows-x64.exe']) assert.equal((await serve(route)).status, 404, route);
});
