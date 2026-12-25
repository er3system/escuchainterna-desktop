const { createHmac, randomUUID } = require('node:crypto');
const { isLocalUrl } = require('./security.cjs');

// Las pantallas donde se entra, se crea la cuenta o se vincula Google.
const SCREENS = ['/login', '/registro', '/configuracion/seguridad'];

function isGoogleIdentitySender(event, contents, origin) {
  if (event.sender !== contents || event.senderFrame !== contents.mainFrame) return false;
  try { return isLocalUrl(event.senderFrame.url, origin) && SCREENS.includes(new URL(event.senderFrame.url).pathname); }
  catch { return false; }
}

/** Lo que Google confirmó, firmado para el servidor local: la página lo lleva pero no puede inventarlo. */
function signGoogleIdentity({ subject, email }, origin, secret) {
  const encoded = Buffer.from(JSON.stringify({ subject, email, origin, issuedAt: Date.now(), nonce: randomUUID() })).toString('base64url');
  return `${encoded}.${createHmac('sha256', secret).update(`desktop-google-identity:${encoded}`).digest('base64url')}`;
}

module.exports = { isGoogleIdentitySender, signGoogleIdentity };
