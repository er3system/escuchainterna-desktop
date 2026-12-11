/**
 * Texto de la guía de notas: funciones PURAS (sin React ni Node) compartidas por
 * la tarjeta del campo activo y por el diagrama, y fáciles de probar.
 */

const CHAR_WIDTH = 5.7;

/** Añade una frase rápida al texto: sola si está vacío, tras coma si no; nunca la repite. */
export function appendChip(current: string, chip: string): string {
  const trimmed = current.trimEnd();
  if (trimmed === '') return chip;
  const already = trimmed
    .split(/[,;.\n]\s*/)
    .some((part) => part.trim().toLowerCase() === chip.toLowerCase());
  if (already) return current;
  const separator = /[,;:.!?]$/.test(trimmed) ? ' ' : ', ';
  return `${trimmed}${separator}${chip}`;
}

/** Parte una etiqueta en líneas que caben en el ancho de un nodo (máx. 2). */
export function wrapDiagramLabel(text: string, width: number): string[] {
  const maxChars = Math.max(6, Math.floor((width - 14) / CHAR_WIDTH));
  if (text.length <= maxChars) return [text];
  const lines: string[] = [];
  let current = '';
  for (const word of text.split(' ')) {
    const candidate = current === '' ? word : `${current} ${word}`;
    if (candidate.length <= maxChars || current === '') current = candidate;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current !== '') lines.push(current);
  if (lines.length <= 2) return lines;
  return [lines[0], lines.slice(1).join(' ')];
}
