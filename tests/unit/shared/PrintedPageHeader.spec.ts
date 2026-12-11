import { describe, expect, it } from 'vitest';
import { cssString, printedPageHeaderCss } from '@/components/desktop/PrintedPageHeader';

describe('encabezado de las hojas impresas', () => {
  it('nombra el documento y numera «Página X de Y» en cada hoja', () => {
    const css = printedPageHeaderCss('  Consentimiento informado ·\n Paciente:   Ana Pérez ');
    expect(css).toContain('@top-left { content: "Consentimiento informado · Paciente: Ana Pérez";');
    expect(css).toContain('@top-right { content: "Página " counter(page) " de " counter(pages);');
    expect(css.startsWith('@media print { @page { ')).toBe(true);
  });

  it('lo que escriba el usuario no puede cerrar la cadena ni la hoja de estilos', () => {
    expect(cssString('Dijo "sí" \\ no')).toBe('"Dijo \\"sí\\" \\\\ no"');
    const hostile = cssString('"; } </style><script>alert(1)</script> &amp;\n{');
    expect(hostile).not.toMatch(/[<>&\n]/);
    expect(hostile.slice(1, -1)).not.toMatch(/(^|[^\\])"/);
    expect(hostile).toContain('\\3c /style\\3e ');
  });
});
