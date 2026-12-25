// Reglas puras de la barra de la ventana: qué colores acepta, dónde se coloca cada
// vista y qué mensajes atiende. No importa Electron para poder probarse con node:test.
const TITLE_BAR_HEIGHT = 40;
const WINDOW_BUTTONS_WIDTH = 140; // minimizar · maximizar · cerrar, dibujados por Windows
const WINDOW_BUTTONS_HEIGHT = TITLE_BAR_HEIGHT - 1; // deja ver la línea inferior de la barra
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const MODES = ['system', 'light', 'dark'];
const COLORS = ['bar', 'surface', 'bg', 'ink', 'inkSoft', 'line', 'accent'];

// Paleta «Bosque» del programa en Día y en Noche: lo que se ve antes de que cargue la consulta.
const DEFAULTS = Object.freeze({
  light: Object.freeze({ mode: 'system', dark: false, bar: '#fbfcfa', surface: '#ffffff', bg: '#f5f8f3', ink: '#1b2a3d', inkSoft: '#4c5a6b', line: '#d3dad2', accent: '#8fa67a' }),
  dark: Object.freeze({ mode: 'system', dark: true, bar: '#171d22', surface: '#1d252b', bg: '#141a1e', ink: '#eceff1', inkSoft: '#b1bcc4', line: '#36424a', accent: '#93b58a' }),
});

/** Fondo de las ventanas pequeñas (el de ventanas.css), para que no destellen en blanco al abrir de Noche. */
const SMALL_WINDOW_BACKGROUND = Object.freeze({ light: '#ffffff', dark: '#1d252b' });

function channels(hex) {
  const value = hex.length === 4 ? [...hex.slice(1)].map(digit => digit + digit).join('') : hex.slice(1);
  return [0, 2, 4].map(offset => parseInt(value.slice(offset, offset + 2), 16));
}

function luminance(hex) {
  const [red, green, blue] = channels(hex).map(channel => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first, second) {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * Valida lo que informa la página de la consulta. Devuelve null si algo no es un color
 * sencillo, y sustituye por la paleta de fábrica cualquier combinación en la que el texto
 * no se lea sobre la barra: la barra nunca debe quedar ilegible por un tema raro.
 */
function normalizeAppearance(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (!MODES.includes(value.mode) || typeof value.dark !== 'boolean') return null;
  const appearance = { mode: value.mode, dark: value.dark };
  for (const name of COLORS) {
    const color = typeof value[name] === 'string' ? value[name].trim().toLowerCase() : '';
    if (!HEX.test(color)) return null;
    appearance[name] = color;
  }
  if (contrast(appearance.ink, appearance.bar) < 4.5 || contrast(appearance.inkSoft, appearance.bar) < 3) {
    return { ...(appearance.dark ? DEFAULTS.dark : DEFAULTS.light), mode: appearance.mode };
  }
  return appearance;
}

function sameAppearance(first, second) {
  return !!first && !!second && first.mode === second.mode && first.dark === second.dark && COLORS.every(name => first[name] === second[name]);
}

function loadAppearance(file, fileSystem) {
  try { return normalizeAppearance(JSON.parse(fileSystem.readFileSync(file, 'utf8'))); }
  catch { return null; }
}

/** La barra arriba y la consulta debajo; en pantalla completa la consulta ocupa todo. */
function windowLayout(width, height, fullscreen = false) {
  const safeWidth = Math.max(0, Math.round(width));
  const safeHeight = Math.max(0, Math.round(height));
  const bar = fullscreen ? 0 : Math.min(TITLE_BAR_HEIGHT, safeHeight);
  return {
    bar: { x: 0, y: 0, width: safeWidth, height: bar },
    consultation: { x: 0, y: bar, width: safeWidth, height: safeHeight - bar },
  };
}

function pageTitle(value) {
  const title = typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) : '';
  return title || 'EscuchaInterna';
}

/** Solo la página local de la barra, en su marco principal, puede pedir que se abra un menú. */
function isTitleBarSender(event, contents, expectedUrl) {
  return !!contents && event.sender === contents && event.senderFrame === contents.mainFrame && event.senderFrame.url === expectedUrl;
}

function menuRequest(value, count) {
  if (!value || typeof value !== 'object') return null;
  const { index, x } = value;
  if (!Number.isInteger(index) || index < 0 || index >= count) return null;
  if (typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > 10000) return null;
  return { index, x: Math.round(x) };
}

/**
 * Un toque a Alt (solo, sin otra tecla) abre el menú, como en cualquier programa de Windows.
 * AltGr —que en un teclado español escribe @, # o €— llega como «AltGraph» o con Control y no cuenta.
 */
function createAltTap() {
  let armed = false;
  return {
    reset() { armed = false; },
    /** @returns {boolean} true cuando se completó un toque limpio de Alt. */
    input({ type, key, control, shift, meta, isAutoRepeat }) {
      if (key !== 'Alt') { armed = false; return false; }
      if (type === 'keyDown') { if (!isAutoRepeat) armed = !control && !shift && !meta; return false; }
      const tapped = type === 'keyUp' && armed;
      armed = false;
      return tapped;
    },
  };
}

module.exports = { TITLE_BAR_HEIGHT, WINDOW_BUTTONS_WIDTH, WINDOW_BUTTONS_HEIGHT, SMALL_WINDOW_BACKGROUND, DEFAULTS, contrast, normalizeAppearance, sameAppearance, loadAppearance, windowLayout, pageTitle, isTitleBarSender, menuRequest, createAltTap };
