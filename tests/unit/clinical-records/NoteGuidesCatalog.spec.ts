import { describe, expect, it } from 'vitest';
import {
  DEFAULT_NOTE_FORMAT,
  NOTE_FORMATS,
  NOTE_FORMAT_KEYS,
  isNoteFormatKey,
  noteFormatFieldId,
  noteFormats,
} from '@/contexts/clinical-records/domain/noteFormats';
import {
  DEFAULT_NOTE_MODEL,
  NOTE_GUIDES,
  NOTE_MODEL_KEYS,
  isNoteModelKey,
  noteGuideFieldId,
  noteGuides,
  noteModelForHistoryTemplate,
} from '@/contexts/clinical-records/domain/noteGuides';

describe('catálogo de modelos terapéuticos para notas guiadas', () => {
  it('incluye los modelos pedidos y un integrativo/libre por defecto', () => {
    expect(NOTE_MODEL_KEYS).toEqual([
      'integrativo',
      'tcc',
      'act',
      'dbt',
      'sistemica-familiar',
      'psicodinamica',
      'humanista',
      'breve-soluciones',
      'narrativa',
      'emdr',
      'esquemas',
    ]);
    expect(DEFAULT_NOTE_MODEL).toBe('integrativo');
    expect(noteGuides().map((guide) => guide.key)).toEqual([...NOTE_MODEL_KEYS]);
  });

  it('cada modelo trae descripción de una línea, guía con preguntas y técnicas', () => {
    for (const key of NOTE_MODEL_KEYS) {
      const guide = NOTE_GUIDES[key];
      expect(guide.key).toBe(key);
      expect(guide.name.trim()).not.toBe('');
      expect(guide.shortName.trim()).not.toBe('');
      expect(guide.tagline.trim()).not.toBe('');
      expect(guide.tagline).not.toMatch(/\n/);
      expect(guide.visualTitle.trim()).not.toBe('');
      expect(guide.elements.length).toBeGreaterThanOrEqual(5);
      expect(guide.interventions.length).toBeGreaterThanOrEqual(4);
      expect(new Set(guide.interventions).size).toBe(guide.interventions.length);
    }
  });

  it('los elementos de cada guía tienen ids únicos, pregunta y un tipo coherente', () => {
    for (const key of NOTE_MODEL_KEYS) {
      const ids = NOTE_GUIDES[key].elements.map((element) => element.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const element of NOTE_GUIDES[key].elements) {
        expect(element.id).toMatch(/^[a-z0-9-]+$/);
        expect(element.label.trim()).not.toBe('');
        expect(element.question.trim()).not.toBe('');
        if (element.kind === 'escala') {
          expect(element.scale).toBeDefined();
          expect(element.scale!.max).toBeGreaterThan(element.scale!.min);
        }
        if (element.kind === 'opciones') expect((element.options ?? []).length).toBeGreaterThan(1);
        // Los chips son frases de inserción rápida: nunca vacíos ni repetidos.
        const chips = element.chips ?? [];
        expect(chips.every((chip) => chip.trim() !== '')).toBe(true);
        expect(new Set(chips).size).toBe(chips.length);
      }
    }
  });

  it('las ayudas visuales encuentran los elementos que dibujan', () => {
    const ids = (key: (typeof NOTE_MODEL_KEYS)[number]): string[] =>
      NOTE_GUIDES[key].elements.map((element) => element.id);
    expect(ids('tcc')).toEqual(expect.arrayContaining(['situacion', 'pensamiento', 'emocion', 'conducta']));
    expect(ids('act')).toEqual(['presente', 'aceptacion', 'defusion', 'yo', 'valores', 'accion']);
    expect(ids('dbt')).toEqual(
      expect.arrayContaining(['vulnerabilidad', 'desencadenante', 'eslabones', 'conducta', 'consecuencias']),
    );
    expect(ids('breve-soluciones')).toEqual(expect.arrayContaining(['milagro', 'escala']));
    expect(ids('emdr')).toEqual(expect.arrayContaining(['fases', 'voc', 'sud-inicial', 'sud-final']));
    expect(ids('esquemas')).toEqual(expect.arrayContaining(['nino', 'critico', 'afrontamiento', 'adulto']));
    const escala = NOTE_GUIDES['breve-soluciones'].elements.find((element) => element.id === 'escala');
    expect(escala?.scale).toMatchObject({ min: 0, max: 10 });
    const voc = NOTE_GUIDES.emdr.elements.find((element) => element.id === 'voc');
    expect(voc?.scale).toMatchObject({ min: 1, max: 7 });
    expect(NOTE_GUIDES.emdr.elements.find((element) => element.id === 'fases')?.options).toHaveLength(8);
  });

  it('valida claves y namespacea los campos por modelo', () => {
    expect(isNoteModelKey('tcc')).toBe(true);
    expect(isNoteModelKey('TCC')).toBe(false);
    expect(isNoteModelKey(null)).toBe(false);
    expect(noteGuideFieldId('tcc', 'pensamiento')).toBe('modelo:tcc::pensamiento');
  });

  it('hereda el modelo de la plantilla con la que se inició la historia clínica', () => {
    expect(noteModelForHistoryTemplate('builtin-tcc')).toBe('tcc');
    expect(noteModelForHistoryTemplate('builtin-act')).toBe('act');
    expect(noteModelForHistoryTemplate('builtin-dbt')).toBe('dbt');
    expect(noteModelForHistoryTemplate('builtin-familiar')).toBe('sistemica-familiar');
    expect(noteModelForHistoryTemplate('builtin-breve-soluciones')).toBe('breve-soluciones');
    expect(noteModelForHistoryTemplate('builtin-desconocida')).toBeNull();
    expect(noteModelForHistoryTemplate(null)).toBeNull();
    expect(noteModelForHistoryTemplate(undefined)).toBeNull();
  });
});

describe('catálogo de formatos de registro', () => {
  it('ofrece libre, SOAP, DAP y BIRP con sus letras', () => {
    expect(NOTE_FORMAT_KEYS).toEqual(['libre', 'soap', 'dap', 'birp']);
    expect(DEFAULT_NOTE_FORMAT).toBe('libre');
    expect(noteFormats().map((format) => format.key)).toEqual([...NOTE_FORMAT_KEYS]);
    expect(NOTE_FORMATS.libre.fields).toEqual([]);
    expect(NOTE_FORMATS.soap.fields.map((field) => field.letter).join('')).toBe('SOAP');
    expect(NOTE_FORMATS.dap.fields.map((field) => field.letter).join('')).toBe('DAP');
    expect(NOTE_FORMATS.birp.fields.map((field) => field.letter).join('')).toBe('BIRP');
  });

  it('valida claves y namespacea los campos por formato', () => {
    expect(isNoteFormatKey('soap')).toBe(true);
    expect(isNoteFormatKey('otro')).toBe(false);
    expect(isNoteFormatKey(undefined)).toBe(false);
    expect(noteFormatFieldId('soap', 's')).toBe('formato:soap::s');
    for (const key of NOTE_FORMAT_KEYS) {
      const ids = NOTE_FORMATS[key].fields.map((field) => field.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});
