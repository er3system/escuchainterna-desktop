/**
 * Manual en PDF: docs/manual/manual.html → public/manual-escuchainterna.pdf.
 * No lee datos del programa. Necesita internet para las letras (las mismas de la web).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (...parts) => fs.readFileSync(path.join(root, ...parts));
const image = (...parts) => `data:image/webp;base64,${read(...parts).toString('base64')}`;
// curl viene con Windows 10 y respeta el proxy del sistema; el agente de navegador decide que Google sirva woff2.
const download = url => {
  const result = spawnSync('curl', ['-sSfL', '-A', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', url], { maxBuffer: 20_000_000 });
  assert.equal(result.status, 0, `No se pudo descargar ${url}: ${result.stderr}`);
  return result.stdout;
};

const { version } = JSON.parse(read('package.json'));
const css = download('https://fonts.googleapis.com/css2?family=Commissioner:wght@400;600;700&family=Rosarivo&display=block').toString();
const latin = [...css.matchAll(/\/\* latin \*\/\s*(@font-face \{[^}]+\})/g)].map(match => match[1]);
assert.ok(latin.length >= 2, 'Google Fonts no devolvió las letras');
const cache = new Map();
const fonts = latin.join('\n').replace(/url\((https:[^)]+)\)/g, (_, url) => {
  if (!cache.has(url)) cache.set(url, `url(data:font/woff2;base64,${download(url).toString('base64')})`);
  return cache.get(url);
});

const values = {
  version, fonts,
  fecha: new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' }).format(new Date()),
  plantas: image('public', 'ilustraciones', 'plantas.webp'), franja: image('public', 'ilustraciones', 'franja.webp'),
  hoy: image('public', 'showcase', 'programa.webp'), registro: image('docs', 'manual', 'registro.webp'), nube: image('docs', 'manual', 'nube.webp'),
};
let html = read('docs', 'manual', 'manual.html').toString();
// Índice y remisiones salen de las propias páginas: no hay números que mantener a mano.
const sections = html.split('<section').slice(1);
const pages = sections.flatMap((section, index) => {
  const match = section.match(/data-titulo="([^"]+)" data-resumen="([^"]+)"/);
  return match ? [{ title: match[1], summary: match[2], page: index + 1 }] : [];
});
html = html.replace('{{indice}}', () => pages.map(({ title, summary, page }) => `<div><dt>${page} · ${title}</dt><dd>${summary}</dd></div>`).join(''))
  .replace(/\{\{p:([^}]+)\}\}/g, (_, title) => String(pages.find(entry => entry.title === title)?.page ?? assert.fail(`No existe la página «${title}»`)))
  .replace(/\{\{(\w+)\}\}/g, (_, key) => values[key] ?? assert.fail(`Falta ${key}`));

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => document.fonts.ready);
  const problems = await page.evaluate(current => {
    const found = [];
    const all = [...document.querySelectorAll('section')];
    all.forEach((section, index) => {
      if (index === 0) return;
      const footer = document.createElement('footer');
      footer.innerHTML = `<span>Escucha Interna · Manual ${current}</span><span>${index + 1}</span>`;
      section.append(footer);
      // Ni el pie ni la franja de flores pueden tapar texto.
      const limit = Math.min(...[...section.querySelectorAll('footer, .franja')].map(element => element.getBoundingClientRect().top));
      const end = Math.max(...[...section.children].filter(element => !element.matches('footer, .franja')).map(element => element.getBoundingClientRect().bottom));
      if (end > limit - 8) found.push(`Página ${index + 1}: el texto se pasa ${Math.round(end - limit + 8)} px`);
    });
    for (const family of ['Commissioner', 'Rosarivo']) if (![...document.fonts].some(font => font.family.includes(family) && font.status === 'loaded')) found.push(`Falta la letra ${family}`);
    return found;
  }, version);
  assert.deepEqual(problems, []);
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true, outline: true });
  assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length, sections.length, 'Una página se partió en dos');
  fs.writeFileSync(path.join(root, 'public', 'manual-escuchainterna.pdf'), pdf);
  console.log(`Manual ${version}: ${sections.length} páginas, ${Math.round(pdf.length / 1024)} KB`);
} finally { await browser.close(); }
