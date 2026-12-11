// Encabezado de cada hoja impresa o guardada en PDF: qué documento es y «Página X de Y».
// Así una hoja suelta —la de la firma, por ejemplo— se reconoce como parte de su documento.
// Usa las cajas de margen de `@page`: lo dibuja el propio motor de impresión, también en
// «Imprimir», sin tocar el contenido del documento. Un navegador que no las admita
// simplemente imprime sin encabezado.

/**
 * Texto como cadena CSS. El nombre del documento lo escribe el usuario (título de la
 * plantilla, nombre del paciente): nada de lo que contenga puede cerrar la cadena ni la
 * hoja de estilos (`<` se escapa para que `</style>` nunca aparezca literal).
 */
export function cssString(value: string): string {
  const escaped = value.replace(/[\u0000-\u001f\u007f"\\<>&]/g, character =>
    character === '"' || character === '\\'
      ? `\\${character}`
      : `\\${character.codePointAt(0)!.toString(16)} `,
  );
  return `"${escaped}"`;
}

const BOX =
  "font: 500 8pt/1.35 var(--font-sans); color: var(--color-ink-soft); vertical-align: bottom; " +
  'padding-bottom: 1.5mm; margin-bottom: 5mm; border-bottom: 0.5pt solid var(--color-line);';

/** Hoja de estilos del encabezado para un documento con ese nombre. */
export function printedPageHeaderCss(documentName: string): string {
  const name = documentName.replace(/\s+/g, ' ').trim();
  return (
    '@media print { @page { ' +
    `@top-left { content: ${cssString(name)}; text-align: left; ${BOX} } ` +
    `@top-right { content: "Página " counter(page) " de " counter(pages); text-align: right; white-space: nowrap; padding-left: 6mm; ${BOX} } ` +
    '} }'
  );
}

export function PrintedPageHeader({ documentName }: { documentName: string }) {
  return <style dangerouslySetInnerHTML={{ __html: printedPageHeaderCss(documentName) }} />;
}
