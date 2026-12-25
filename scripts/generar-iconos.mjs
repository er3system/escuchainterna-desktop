/**
 * Genera, a partir de los dibujos del repositorio, todo lo que lleva la imagen del programa:
 *  - public/icons/*.png y public/favicon.ico (la web y la app instalable);
 *  - desktop/instalador/icono.ico (el programa, el instalador y los accesos directos);
 *  - las láminas del instalador (NSIS solo admite BMP) y los dibujos de «Acerca de».
 * El icono tiene dos versiones: la hoja con sus ondas y, para 16-24 px, una más simple.
 * Uso: node scripts/generar-iconos.mjs
 */
import { chromium } from 'playwright';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const at = (...parts) => path.join(root, ...parts);
const large = fs.readFileSync(at('desktop/instalador/icono.svg'), 'utf8');
const small = fs.readFileSync(at('desktop/instalador/icono-pequeno.svg'), 'utf8');
/** Sin esquinas redondeadas: Android recorta el icono con su propia forma. */
const fullBleed = large.replace(/ rx="\d+"/, '');

const render = (svg, size) => sharp(Buffer.from(svg), { density: 72 * Math.max(1, size / 96) }).resize(size, size).png();

/** Imagen de 32 bits dentro de un .ico. Windows solo garantiza el PNG a 256 px. */
async function iconBitmap(svg, size) {
  const pixels = await render(svg, size).ensureAlpha().raw().toBuffer();
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0); header.writeInt32LE(size, 4); header.writeInt32LE(size * 2, 8);
  header.writeUInt16LE(1, 12); header.writeUInt16LE(32, 14);
  const colors = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const from = ((size - 1 - y) * size + x) * 4, to = (y * size + x) * 4;
    colors[to] = pixels[from + 2]; colors[to + 1] = pixels[from + 1]; colors[to + 2] = pixels[from]; colors[to + 3] = pixels[from + 3];
  }
  return Buffer.concat([header, colors, Buffer.alloc(Math.ceil(size / 32) * 4 * size)]);
}

async function icon(sizes) {
  const images = await Promise.all(sizes.map(async size => {
    const drawing = size <= 24 ? small : large;
    return size >= 256 ? render(drawing, size).toBuffer() : iconBitmap(drawing, size);
  }));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  sizes.forEach((size, index) => {
    const entry = 6 + 16 * index;
    head[entry] = head[entry + 1] = size % 256;
    head.writeUInt16LE(1, entry + 4); head.writeUInt16LE(32, entry + 6);
    head.writeUInt32LE(images[index].length, entry + 8); head.writeUInt32LE(offset, entry + 12);
    offset += images[index].length;
  });
  return Buffer.concat([head, ...images]);
}

/** BMP de 24 bits, de abajo arriba y con filas de múltiplos de 4 bytes. */
async function bitmap(png) {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const row = Math.ceil(info.width * 3 / 4) * 4;
  const file = Buffer.alloc(54 + row * info.height);
  file.write('BM'); file.writeUInt32LE(file.length, 2); file.writeUInt32LE(54, 10); file.writeUInt32LE(40, 14);
  file.writeInt32LE(info.width, 18); file.writeInt32LE(info.height, 22); file.writeUInt16LE(1, 26); file.writeUInt16LE(24, 28);
  file.writeUInt32LE(row * info.height, 34);
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    const from = ((info.height - 1 - y) * info.width + x) * 3, to = 54 + y * row + x * 3;
    file[to] = data[from + 2]; file[to + 1] = data[from + 1]; file[to + 2] = data[from];
  }
  return file;
}

for (const size of [192, 512]) await render(large, size).toFile(at(`public/icons/icon-${size}.png`));
await render(fullBleed, 512).toFile(at('public/icons/icon-maskable-512.png'));
fs.writeFileSync(at('public/favicon.ico'), await icon([16, 32, 48]));
fs.writeFileSync(at('desktop/instalador/icono.ico'), await icon([16, 20, 24, 32, 40, 48, 64, 128, 256]));

const inline = (file, type) => `data:${type};base64,${fs.readFileSync(at(file)).toString('base64')}`;
const plants = inline('public/ilustraciones/plantas.webp', 'image/webp');
const strip = inline('public/ilustraciones/franja.webp', 'image/webp');
const styles = `<style>@font-face{font-family:Rosarivo;src:url(${inline('desktop/letras/Rosarivo-Regular.ttf', 'font/ttf')})}
*{box-sizing:border-box;margin:0}body{position:relative;overflow:hidden;width:100vw;height:100vh;background:#eef3ea;color:#1b2a3d;font-family:Rosarivo}
img{position:absolute;mix-blend-mode:multiply}svg{display:block}</style>`;
const browser = await chromium.launch();
/** El doble del tamaño nominal: el instalador lo ajusta y se ve nítido en pantallas ampliadas. */
async function plate(name, width, height, body) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
  await page.setContent(styles + body);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(image => image.decode())]));
  fs.writeFileSync(at('desktop/instalador', name), await bitmap(await page.screenshot()));
  await page.close();
}
const mark = size => large.replace('<svg ', `<svg width="${size}" height="${size}" `);
const brand = `<div style="padding:22px 18px">${mark(38)}<p style="margin-top:12px;font-size:21px;line-height:1.12">Escucha<br>Interna</p></div>`;
await plate('lateral.bmp', 164, 314, `${brand}<img src="${plants}" style="height:206px;right:-4px;bottom:-1px">`);
await plate('lateral-quitar.bmp', 164, 314, `${brand}<img src="${strip}" style="height:104px;left:-2px;bottom:-1px">`);
await plate('cabecera.bmp', 150, 57, `<style>body{background:#fff}</style><img src="${plants}" style="height:66px;right:-2px;bottom:-1px">`);
await browser.close();

for (const [from, to] of [['franja', 'acerca-dia'], ['franja-noche', 'acerca-noche']]) {
  await sharp(at(`public/ilustraciones/${from}.webp`)).resize({ height: 260 }).webp({ quality: 82 }).toFile(at(`desktop/${to}.webp`));
}
console.log('Iconos, láminas del instalador y dibujos listos.');
