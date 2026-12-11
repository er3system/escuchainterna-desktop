import { describe, expect, it } from 'vitest';
import { SessionNote } from '@/contexts/clinical-records/domain/SessionNote';
import {
  guidedNoteHasContent,
  guidedNoteLabel,
  guidedNoteSections,
  isGuidedNote,
  sessionNoteNarrative,
  sessionNotePreview,
  sessionNoteSections,
} from '@/contexts/clinical-records/domain/guidedNote';
import { noteFormatFieldId } from '@/contexts/clinical-records/domain/noteFormats';
import { NOTE_GUIDES, noteGuideFieldId } from '@/contexts/clinical-records/domain/noteGuides';
import { sessionTemplateForKind } from '@/contexts/clinical-records/domain/sessionTemplates';
import { buildExpedienteMarkdown, expedienteGaps } from '@/contexts/clinical-records/domain/expedienteContent';

function guided(): SessionNote {
  return SessionNote.createGuided({
    id: 'nota-1',
    patientId: 'pac-1',
    bookingId: 'cita-1',
    title: 'Sesión 4',
    modelKey: 'tcc',
    noteFormat: 'soap',
  });
}

describe('secciones derivadas de una nota guiada', () => {
  it('una nota clásica no es guiada y conserva exactamente sus secciones de plantilla', () => {
    const classic = SessionNote.create({
      id: 'vieja',
      patientId: 'pac-1',
      bookingId: null,
      title: 'Seguimiento',
      templateId: sessionTemplateForKind('seguimiento').id,
      sessionKind: 'seguimiento',
    }).toPrimitives();
    expect(isGuidedNote(classic)).toBe(false);
    expect(guidedNoteSections(classic)).toEqual([]);
    expect(sessionNoteSections(classic)).toEqual(sessionTemplateForKind('seguimiento').sections);
    expect(guidedNoteLabel(classic)).toBeNull();
  });

  it('compone formato + guía del modelo + cierre común, con ids namespaced', () => {
    const sections = guidedNoteSections(guided().toPrimitives());
    expect(sections.map((section) => section.id)).toEqual(['formato:soap', 'modelo:tcc', 'cierre-sesion']);
    expect(sections[0].title).toBe('Nota SOAP');
    expect(sections[0].fields.map((field) => field.id)).toEqual([
      'formato:soap::s',
      'formato:soap::o',
      'formato:soap::a',
      'formato:soap::p',
    ]);
    expect(sections[1].fields.map((field) => field.id)).toEqual(
      NOTE_GUIDES.tcc.elements.map((element) => noteGuideFieldId('tcc', element.id)),
    );
    // La intensidad de la emoción es una escala; el resto, texto largo.
    expect(sections[1].fields.find((field) => field.id === 'modelo:tcc::intensidad')?.type).toBe('escala');
    // El cierre reutiliza los ids que ya lee la línea de tiempo de la Evolución.
    expect(sections[2].fields.map((field) => field.id)).toEqual(['tecnicas', 'riesgo-nivel', 'riesgo-detalle']);
    expect(sections[2].fields[0].options).toEqual(expect.arrayContaining(NOTE_GUIDES.tcc.interventions));
  });

  it('el formato libre no añade sección de formato', () => {
    const note = guided();
    note.changeFormat('libre');
    expect(guidedNoteSections(note.toPrimitives()).map((section) => section.id)).toEqual([
      'modelo:tcc',
      'cierre-sesion',
    ]);
    expect(guidedNoteLabel(note.toPrimitives())).toBe('TCC · Libre');
  });

  it('cambiar de modelo o de formato nunca oculta lo ya escrito', () => {
    const note = guided();
    note.mergeAnswers({
      [noteFormatFieldId('soap', 's')]: 'Refiere menos rumiación.',
      [noteGuideFieldId('tcc', 'pensamiento')]: '«Voy a fallar»',
    });
    note.changeModel('act');
    note.changeFormat('dap');
    const primitives = note.toPrimitives();
    expect(primitives.modelKey).toBe('act');
    expect(primitives.noteFormat).toBe('dap');
    const sections = guidedNoteSections(primitives);
    expect(sections.map((section) => section.id)).toEqual([
      'formato:dap',
      'modelo:act',
      'formato:soap',
      'modelo:tcc',
      'cierre-sesion',
    ]);
    expect(sections[2].title).toBe('Nota SOAP (formato anterior)');
    expect(sections[3].title).toMatch(/modelo anterior/);
    const narrative = sessionNoteNarrative(primitives);
    expect(narrative).toContain('Refiere menos rumiación.');
    expect(narrative).toContain('«Voy a fallar»');
  });

  it('el resumen para listas trae lo escrito, sin títulos ni el cierre', () => {
    const note = guided();
    note.mergeAnswers({
      [noteFormatFieldId('soap', 's')]: 'Refiere menos rumiación.',
      [noteGuideFieldId('tcc', 'pensamiento')]: '«Voy a fallar»',
      tecnicas: ['Reestructuración cognitiva'],
      'riesgo-nivel': 'Sin riesgo',
    });
    const preview = sessionNotePreview(note.toPrimitives());
    expect(preview).toBe('Refiere menos rumiación. · «Voy a fallar»');
    expect(sessionNotePreview({ content: 'Texto clásico', answers: {}, modelKey: null, noteFormat: null })).toBe(
      'Texto clásico',
    );
  });

  it('las técnicas elegidas que no son del modelo vigente siguen siendo opciones', () => {
    const note = guided();
    note.mergeAnswers({ tecnicas: ['Silla vacía', 'Reestructuración cognitiva'] });
    const closing = guidedNoteSections(note.toPrimitives()).at(-1)!;
    expect(closing.fields[0].options).toContain('Silla vacía');
  });

  it('suma el formulario base y los bloques propios cuando existen', () => {
    const note = guided();
    note.addSection({ id: 'bloque:x', title: 'Bloque', fields: [{ id: 'bloque:x::a', label: 'A', type: 'texto_largo' }] });
    const ids = sessionNoteSections(note.toPrimitives()).map((section) => section.id);
    expect(ids).toEqual(['formato:soap', 'modelo:tcc', 'cierre-sesion', 'bloque:x']);
  });
});

describe('texto corrido de una nota para IA, supervisión y asistente', () => {
  it('una nota clásica devuelve su texto libre sin cambios', () => {
    const classic = SessionNote.create({ id: 'v', patientId: 'pac-1', bookingId: null, title: 'Nota' });
    classic.edit('Nota', '  Texto tal cual.\n');
    expect(classic.narrative()).toBe('  Texto tal cual.\n');
    expect(classic.narrative()).toBe(classic.currentContent());
  });

  it('una nota guiada añade los campos respondidos con su etiqueta', () => {
    const note = guided();
    note.edit('Sesión 4', 'Llega puntual.');
    note.mergeAnswers({
      [noteFormatFieldId('soap', 'a')]: 'Mejor manejo de la ansiedad anticipatoria.',
      [noteGuideFieldId('tcc', 'intensidad')]: '6',
      tecnicas: ['Reestructuración cognitiva'],
      'riesgo-nivel': 'Sin riesgo',
    });
    const narrative = note.narrative();
    expect(narrative.startsWith('Llega puntual.')).toBe(true);
    expect(narrative).toContain('Nota SOAP');
    expect(narrative).toMatch(/A · .*: Mejor manejo de la ansiedad anticipatoria\./);
    expect(narrative).toContain('Guía TCC');
    expect(narrative).toContain(': 6');
    expect(narrative).toContain('Reestructuración cognitiva');
    expect(narrative).toContain('Sin riesgo');
    // Los campos sin responder no aparecen.
    expect(narrative).not.toMatch(/S · /);
  });

  it('sabe si la nota guiada sigue vacía', () => {
    const note = guided();
    expect(guidedNoteHasContent(note.toPrimitives())).toBe(false);
    note.mergeAnswers({ [noteGuideFieldId('tcc', 'situacion')]: 'Discusión en el trabajo.' });
    expect(guidedNoteHasContent(note.toPrimitives())).toBe(true);
  });
});

describe('agregado SessionNote como nota guiada', () => {
  it('nace en borrador, sin plantilla de sesión y ligada a la cita', () => {
    const primitives = guided().toPrimitives();
    expect(primitives).toMatchObject({
      templateId: null,
      sessionKind: 'seguimiento',
      bookingId: 'cita-1',
      modelKey: 'tcc',
      noteFormat: 'soap',
      draft: true,
      archived: false,
    });
    expect(guided().isGuided()).toBe(true);
    expect(guided().bookedSessionId()).toBe('cita-1');
  });

  it('terminar y volver a borrador son idempotentes y sobreviven el round-trip', () => {
    const note = guided();
    note.finish();
    note.finish();
    expect(note.isDraft()).toBe(false);
    const clone = SessionNote.fromPrimitives(note.toPrimitives());
    expect(clone.isDraft()).toBe(false);
    clone.reopenAsDraft();
    expect(clone.isDraft()).toBe(true);
    expect(clone.toPrimitives()).toMatchObject({ modelKey: 'tcc', noteFormat: 'soap' });
  });

  it('una nota clásica ignora los cambios de modelo/formato y nunca es borrador', () => {
    const classic = SessionNote.create({ id: 'v', patientId: 'pac-1', bookingId: null, title: 'Nota' });
    classic.changeModel('act');
    classic.changeFormat('soap');
    classic.reopenAsDraft();
    expect(classic.toPrimitives()).toMatchObject({ modelKey: null, noteFormat: null, draft: false });
    expect(classic.isGuided()).toBe(false);
  });

  it('lee igual las notas guardadas antes de existir los campos nuevos', () => {
    const legacy = SessionNote.fromPrimitives({
      id: 'antigua',
      patientId: 'pac-1',
      bookingId: null,
      title: 'Sesión 1',
      content: 'Contenido previo.',
      templateId: null,
      answers: {},
      sessionKind: 'seguimiento',
      archived: false,
      createdAt: '2026-01-10T15:00:00.000Z',
      updatedAt: '2026-01-10T16:00:00.000Z',
    });
    expect(legacy.isGuided()).toBe(false);
    expect(legacy.isDraft()).toBe(false);
    expect(legacy.narrative()).toBe('Contenido previo.');
    expect(sessionNoteSections(legacy.toPrimitives())).toEqual([]);
  });
});

describe('la nota guiada en el Documento del expediente', () => {
  const base = {
    generatedAt: '2026-11-13T12:00:00.000Z',
    patientName: 'Paciente Ficticio',
    birthDate: '1990-01-01',
    gender: 'Femenino',
    professionalName: 'Psic. Demo',
    professionalLicense: '12345',
    history: null,
    diagnoses: [],
  };

  it('se vuelca con su etiqueta modelo · formato y sus campos', () => {
    const note = guided();
    note.mergeAnswers({ [noteFormatFieldId('soap', 'p')]: 'Registro de pensamientos diario.' });
    const primitives = note.toPrimitives();
    const markdown = buildExpedienteMarkdown({
      ...base,
      evolucion: [
        {
          title: primitives.title,
          kind: primitives.sessionKind,
          templateId: primitives.templateId,
          date: primitives.createdAt,
          content: primitives.content,
          answers: primitives.answers,
          sections: sessionNoteSections(primitives),
          guideLabel: guidedNoteLabel(primitives),
          draft: primitives.draft,
        },
      ],
    });
    expect(markdown).toContain('Sesión 4 (TCC · SOAP)');
    expect(markdown).toContain('**Nota SOAP**');
    expect(markdown).toContain('Registro de pensamientos diario.');
  });

  it('avisa antes de firmar si quedan notas en borrador', () => {
    const session = {
      title: 'Sesión 4',
      kind: 'seguimiento' as const,
      templateId: null,
      date: '2026-11-13T12:00:00.000Z',
      content: 'x',
      answers: {},
      sections: [],
    };
    expect(expedienteGaps({ ...base, evolucion: [session] }).join(' ')).not.toMatch(/borrador/);
    expect(expedienteGaps({ ...base, evolucion: [{ ...session, draft: true }] })).toContain(
      'Hay 1 nota de sesión en borrador (sin terminar).',
    );
    expect(
      expedienteGaps({ ...base, evolucion: [{ ...session, draft: true }, { ...session, draft: true }] }),
    ).toContain('Hay 2 notas de sesión en borrador (sin terminar).');
  });
});
