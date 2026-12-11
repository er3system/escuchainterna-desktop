import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONSENT_BODY,
  splitConsentClosing,
} from '@/contexts/clinical-records/domain/value-objects/defaultConsentBody';

describe('splitConsentClosing', () => {
  it('la plantilla base deja la aceptación junto a la firma y no pierde texto', () => {
    const { body, closing } = splitConsentClosing(DEFAULT_CONSENT_BODY);
    expect(closing.startsWith('7. ACEPTACIÓN\n')).toBe(true);
    expect(closing.endsWith('el día {{fecha}}.')).toBe(true);
    expect(body.endsWith('previo a ella.')).toBe(true);
    expect(`${body}\n\n${closing}`).toBe(DEFAULT_CONSENT_BODY);
  });

  it('acepta saltos de Windows, líneas en blanco con espacios y blancos al final', () => {
    expect(splitConsentClosing('Uno\r\n \r\n\r\nDos\r\nTres\r\n\r\n')).toEqual({ body: 'Uno', closing: 'Dos\r\nTres' });
  });

  it('sin línea en blanco no separa nada', () => {
    expect(splitConsentClosing('Una sola cláusula\nen dos líneas')).toEqual({
      body: 'Una sola cláusula\nen dos líneas',
      closing: '',
    });
    expect(splitConsentClosing('\n\nSolo el cierre')).toEqual({ body: '\n\nSolo el cierre', closing: '' });
  });

  it('un cierre demasiado largo fluye con el resto en vez de saltar entero de hoja', () => {
    const long = 'x'.repeat(1201);
    expect(splitConsentClosing(`Inicio\n\n${long}`)).toEqual({ body: `Inicio\n\n${long}`, closing: '' });
    expect(splitConsentClosing(`Inicio\n\n${'x'.repeat(1200)}`).closing).toHaveLength(1200);
  });
});
