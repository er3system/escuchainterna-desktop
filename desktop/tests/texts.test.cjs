const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { LANGUAGES, LANGUAGE_COOKIE, TEXTS, ERRORS_EN, parseLanguage, systemLanguage, nativeTexts, translateError } = require('../texts.cjs');

const folder = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(folder, name), 'utf8');

/** Forma de un diccionario: mismas claves y mismo tipo de valor en cada una. */
function shape(value, trail = '') {
  if (typeof value === 'function') return [`${trail}()/${value.length}`];
  if (typeof value === 'string') return [trail];
  return Object.keys(value).sort().flatMap(key => shape(value[key], trail ? `${trail}.${key}` : key));
}

function leaves(value, trail = '') {
  if (typeof value === 'function') return [[trail, value(...Array.from({ length: value.length }, (_, index) => `valor${index}`))]];
  if (typeof value === 'string') return [[trail, value]];
  return Object.keys(value).flatMap(key => leaves(value[key], trail ? `${trail}.${key}` : key));
}

test('los textos nativos tienen las mismas claves en español e inglés y ninguno está vacío', () => {
  assert.deepEqual(LANGUAGES, ['es', 'en']);
  assert.deepEqual(shape(TEXTS.en), shape(TEXTS.es));
  for (const language of LANGUAGES) {
    for (const [key, text] of leaves(TEXTS[language])) assert.ok(typeof text === 'string' && text.trim().length > 0, `${language}: ${key}`);
  }
  // Un rótulo en inglés igual al español suele ser una traducción olvidada: hoy ninguno coincide.
  const same = leaves(TEXTS.es).filter(([key, text]) => leaves(TEXTS.en).find(([other]) => other === key)[1] === text).map(([key]) => key);
  assert.deepEqual(same, []);
});

test('el idioma del programa se elige entre español e inglés, con español por omisión', () => {
  assert.equal(LANGUAGE_COOKIE, 'ei-lang');
  assert.equal(parseLanguage('en'), 'en');
  assert.equal(parseLanguage('fr'), null);
  assert.equal(parseLanguage(undefined), null);
  assert.equal(systemLanguage(['en-US', 'es-ES']), 'en');
  assert.equal(systemLanguage(['es-419']), 'es');
  assert.equal(systemLanguage(['fr-FR', 'en_GB']), 'en');
  assert.equal(systemLanguage(['de-DE']), 'es');
  assert.equal(systemLanguage(undefined), 'es');
  assert.equal(nativeTexts('en').menu.file, 'File');
  assert.equal(nativeTexts('otro').menu.file, 'Archivo');
});

test('todo aviso de error que lanza la parte nativa tiene versión en inglés', () => {
  // Los módulos nativos lanzan sus errores en español; `translateError` los pasa al idioma del programa.
  const modules = ['storage.cjs', 'synchronization.cjs', 'runtime.cjs', 'data-location.cjs', 'consent-folder.cjs', 'pdf-export.cjs', 'account-recovery.cjs', 'drive.cjs', 'cloud-oauth.cjs', 'cloud-providers.cjs', 'cloud.cjs', 'cloud-desk.cjs', 'security.cjs', 'updates.cjs'];
  const missing = [];
  for (const name of modules) {
    for (const match of read(name).matchAll(/new Error\(\s*'((?:[^'\\]|\\.)+)'\s*[,)]/g)) {
      if (!Object.hasOwn(ERRORS_EN, match[1])) missing.push(`${name}: ${match[1]}`);
    }
  }
  assert.deepEqual(missing, []);
  for (const [spanish, english] of Object.entries(ERRORS_EN)) assert.ok(english.trim() && english !== spanish, spanish);
  const sample = 'Usa una contraseña de al menos 12 caracteres.';
  assert.equal(translateError(sample, 'en'), 'Use a password of at least 12 characters.');
  assert.equal(translateError(sample, 'es'), sample);
  assert.equal(translateError('Aviso sin traducir', 'en'), 'Aviso sin traducir');
  assert.equal(translateError(undefined, 'en'), undefined);
});

test('la ventana principal no deja rótulos sueltos en español y el paquete lleva el diccionario', () => {
  const main = read('main.cjs');
  // Solo quedan en español los avisos de la verificación interna (`--desktop-smoke`), que nadie ve en el programa.
  const literals = [...main.matchAll(/'([^'\n]*[áéíóúñ¿¡][^'\n]*)'/g)].map(match => match[1]);
  assert.deepEqual(literals, ['La verificación necesita una carpeta temporal vacía.', 'La carpeta de verificación debe estar vacía.', 'El respaldo no recuperó claves y archivos.', 'La verificación empaquetada no pasó.']);
  assert.match(main, /desktop:language/);
  assert.match(read('preload.cjs'), /desktop:language/);
  assert.ok(require('../electron-builder.cjs').files.includes('texts.cjs'));
});

test('la ventana de contraseña y el puente hablan los dos idiomas', () => {
  const password = read('password.js');
  for (const text of ['Protege tu respaldo', 'Protect your backup', 'Conecta tus equipos', 'Connect your computers']) assert.ok(password.includes(text), text);
  const preload = read('preload.cjs');
  for (const channel of ['desktop:sync-connect-drive', 'desktop:sync-open-folder']) {
    assert.ok(preload.includes(channel), channel);
    assert.ok(read('main.cjs').includes(`'${channel}'`), channel);
  }
});
