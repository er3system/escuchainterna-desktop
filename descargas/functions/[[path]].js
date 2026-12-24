// Entrega los instaladores y el aviso de versión guardados en R2. No guarda ni registra nada.
const INSTALLER = /^EscuchaInterna-\d+\.\d+\.\d+-Windows-x64\.exe$/;
const NOTICE = 'version.txt';
const HOME = 'https://escuchainterna.com/';
const SECURITY = { 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'" };

const redirect = location => new Response(null, { status: 302, headers: { ...SECURITY, Location: location, 'Cache-Control': 'no-store' } });
const plain = (status, text) => new Response(text, { status, headers: { ...SECURITY, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

/** Un solo tramo `bytes=…`, para reanudar descargas; lo demás se responde entero. */
export function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(size - Number(match[2]), 0);
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (match[1] && match[2] && Number(match[2]) < start) return null;
  return start >= size || start > end ? 'invalid' : { offset: start, length: end - start + 1 };
}

export async function onRequest({ request, env }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return plain(405, 'Solo se puede descargar.');
  const url = new URL(request.url);
  const name = url.pathname.slice(1);
  if (name === '') return redirect(HOME);
  // Enlace fijo para la web: lleva siempre al instalador de la última versión publicada.
  if (name === 'ultima') {
    const notice = await env.DESCARGAS.get(NOTICE);
    const file = notice && /"file": "([^"]+)"/.exec(await notice.text())?.[1];
    return file && INSTALLER.test(file) ? redirect(new URL(`/${file}`, url).href) : plain(503, 'La descarga no está disponible ahora. Prueba dentro de unos minutos.');
  }
  if (name !== NOTICE && !INSTALLER.test(name)) return plain(404, 'Aquí no hay nada. EscuchaInterna está en escuchainterna.com.');
  const head = await env.DESCARGAS.head(name);
  if (!head) return plain(404, 'Esa versión no está disponible. La última está en escuchainterna.com.');
  const headers = { ...SECURITY, ETag: head.httpEtag, 'Accept-Ranges': 'bytes',
    ...(name === NOTICE ? { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
      : { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'public, max-age=86400' }) };
  const condition = request.headers.get('If-Range');
  const range = condition && condition !== head.httpEtag ? null : parseRange(request.headers.get('Range'), head.size);
  if (range === 'invalid') return new Response(null, { status: 416, headers: { ...SECURITY, 'Content-Range': `bytes */${head.size}` } });
  if (range) headers['Content-Range'] = `bytes ${range.offset}-${range.offset + range.length - 1}/${head.size}`;
  headers['Content-Length'] = String(range ? range.length : head.size);
  const status = range ? 206 : 200;
  if (request.method === 'HEAD') return new Response(null, { status, headers });
  const object = await env.DESCARGAS.get(name, range ? { range } : undefined);
  return object ? new Response(object.body, { status, headers }) : plain(404, 'Esa versión no está disponible.');
}
