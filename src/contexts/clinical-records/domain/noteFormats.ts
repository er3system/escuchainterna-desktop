/**
 * Formatos de REGISTRO de una nota de sesión guiada (docs/notas-por-modelo.md).
 *
 * El formato es un eje INDEPENDIENTE del modelo terapéutico: define cómo queda
 * documentada la sesión (SOAP, DAP, BIRP o texto libre), mientras que el modelo
 * aporta la guía clínica y la ayuda visual. Módulo PURO (sin Node): se usa en
 * client components y en el ensamblado del expediente.
 */

export const NOTE_FORMAT_KEYS = ['libre', 'soap', 'dap', 'birp'] as const;

export type NoteFormatKey = (typeof NOTE_FORMAT_KEYS)[number];

export interface NoteFormatField {
  /** Id local del campo dentro del formato (p. ej. `s`). */
  id: string;
  /** Letra del acrónimo que encabeza el campo. */
  letter: string;
  label: string;
  /** Pregunta guía: se muestra como ayuda y como marcador del campo vacío. */
  question: string;
}

export interface NoteFormat {
  key: NoteFormatKey;
  /** Nombre corto para el selector (p. ej. «SOAP»). */
  name: string;
  /** Una línea: qué documenta este formato. */
  description: string;
  /** Campos del formato, en orden. `libre` no tiene: solo el texto libre. */
  fields: NoteFormatField[];
}

export const NOTE_FORMATS: Record<NoteFormatKey, NoteFormat> = {
  libre: {
    key: 'libre',
    name: 'Libre',
    description: 'Un solo espacio de texto, sin apartados.',
    fields: [],
  },
  soap: {
    key: 'soap',
    name: 'SOAP',
    description: 'Subjetivo, Objetivo, Análisis y Plan.',
    fields: [
      {
        id: 's',
        letter: 'S',
        label: 'Subjetivo',
        question: 'Lo que refiere el consultante: motivo, síntomas y vivencias, en sus palabras.',
      },
      {
        id: 'o',
        letter: 'O',
        label: 'Objetivo',
        question: 'Lo que observas: presentación, afecto, conducta, examen mental y medidas.',
      },
      {
        id: 'a',
        letter: 'A',
        label: 'Análisis',
        question: 'Tu valoración clínica: hipótesis, avance respecto a los objetivos y riesgo.',
      },
      {
        id: 'p',
        letter: 'P',
        label: 'Plan',
        question: 'Próximos pasos: tareas, foco de la siguiente sesión, derivaciones.',
      },
    ],
  },
  dap: {
    key: 'dap',
    name: 'DAP',
    description: 'Datos, Análisis y Plan.',
    fields: [
      {
        id: 'd',
        letter: 'D',
        label: 'Datos',
        question: 'Lo que el consultante refiere y lo que observas en la sesión.',
      },
      {
        id: 'a',
        letter: 'A',
        label: 'Análisis',
        question: 'Tu valoración clínica: hipótesis, avance respecto a los objetivos y riesgo.',
      },
      {
        id: 'p',
        letter: 'P',
        label: 'Plan',
        question: 'Próximos pasos: tareas, foco de la siguiente sesión, derivaciones.',
      },
    ],
  },
  birp: {
    key: 'birp',
    name: 'BIRP',
    description: 'Conducta, Intervención, Respuesta y Plan.',
    fields: [
      {
        id: 'b',
        letter: 'B',
        label: 'Conducta',
        question: 'Cómo se presenta y qué trae: conducta, estado de ánimo y lo que refiere.',
      },
      {
        id: 'i',
        letter: 'I',
        label: 'Intervención',
        question: 'Lo que hiciste: técnicas e intervenciones aplicadas en la sesión.',
      },
      {
        id: 'r',
        letter: 'R',
        label: 'Respuesta',
        question: 'Cómo respondió el consultante a la intervención.',
      },
      {
        id: 'p',
        letter: 'P',
        label: 'Plan',
        question: 'Próximos pasos: tareas, foco de la siguiente sesión, derivaciones.',
      },
    ],
  },
};

export const DEFAULT_NOTE_FORMAT: NoteFormatKey = 'libre';

export function noteFormats(): NoteFormat[] {
  return NOTE_FORMAT_KEYS.map((key) => NOTE_FORMATS[key]);
}

export function isNoteFormatKey(value: unknown): value is NoteFormatKey {
  return typeof value === 'string' && (NOTE_FORMAT_KEYS as readonly string[]).includes(value);
}

/** Id de la sección que el formato aporta a la nota (`formato:soap`). */
export function noteFormatSectionId(format: NoteFormatKey): string {
  return `formato:${format}`;
}

/** Clave de respuesta de un campo del formato (`formato:soap::s`). */
export function noteFormatFieldId(format: NoteFormatKey, fieldId: string): string {
  return `${noteFormatSectionId(format)}::${fieldId}`;
}
