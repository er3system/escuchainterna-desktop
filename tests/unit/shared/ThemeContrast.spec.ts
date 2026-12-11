import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * `bg-ink` es el color del TEXTO del tema: en modo Noche se vuelve claro. Un texto
 * blanco fijo encima deja de leerse (le pasó al panel de administración: fondo crema
 * con letras blancas). Quien quiera un panel oscuro en ambos modos debe dar un fondo
 * propio para Noche (`dark:bg-…`) o usar un color que acompañe al tema (`text-surface`).
 */
function components(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return components(full);
    return entry.name.endsWith('.tsx') ? [full] : [];
  });
}

const token = (name: string) => new RegExp(`(^|[\\s"'\`])${name}(?=[\\s"'\`]|$)`);

describe('contraste del tema en Día y Noche', () => {
  it('nadie pone texto blanco fijo sobre bg-ink sin un fondo propio para Noche', () => {
    const root = path.join(process.cwd(), 'src');
    const offenders: string[] = [];
    for (const file of components(root)) {
      fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, index) => {
        if (token('bg-ink').test(line) && token('text-white').test(line) && !/dark:bg-/.test(line)) {
          offenders.push(`${path.relative(process.cwd(), file).replaceAll('\\', '/')}:${index + 1}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });

  it('el panel de administración es oscuro en ambos modos y su marca usa un acento claro', () => {
    const source = fs.readFileSync(path.join(process.cwd(), 'src/app/admin/AdminSidebar.tsx'), 'utf8');
    expect(source).toMatch(/bg-ink text-white dark:bg-surface/);
    expect(source).not.toMatch(/text-primary-light/);
  });
});
