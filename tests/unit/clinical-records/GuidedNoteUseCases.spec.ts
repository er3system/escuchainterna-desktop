import { describe, expect, it } from 'vitest';
import { SessionNote } from '@/contexts/clinical-records/domain/SessionNote';
import { ClinicalRecord } from '@/contexts/clinical-records/domain/ClinicalRecord';
import type {
  BookingSessionNoteFinder,
  SessionNoteRepository,
} from '@/contexts/clinical-records/domain/repositories/SessionNoteRepository';
import type {
  PatientBookingItem,
  PatientBookingsReader,
} from '@/contexts/clinical-records/domain/repositories/PatientBookingsReader';
import type { NotePreferences } from '@/contexts/clinical-records/domain/repositories/NotePreferences';
import type { NoteFormatKey } from '@/contexts/clinical-records/domain/noteFormats';
import type { NoteModelKey } from '@/contexts/clinical-records/domain/noteGuides';
import { StartGuidedNote } from '@/contexts/clinical-records/application/start-guided-note/StartGuidedNote';
import { StartGuidedNoteMessage } from '@/contexts/clinical-records/application/start-guided-note/StartGuidedNoteMessage';
import { SaveGuidedNote } from '@/contexts/clinical-records/application/save-guided-note/SaveGuidedNote';
import { SaveGuidedNoteMessage } from '@/contexts/clinical-records/application/save-guided-note/SaveGuidedNoteMessage';
import { ChangeNoteGuide } from '@/contexts/clinical-records/application/change-note-guide/ChangeNoteGuide';
import { ChangeNoteGuideMessage } from '@/contexts/clinical-records/application/change-note-guide/ChangeNoteGuideMessage';
import { FinishGuidedNote } from '@/contexts/clinical-records/application/finish-guided-note/FinishGuidedNote';
import { SetNoteDefaults } from '@/contexts/clinical-records/application/set-note-defaults/SetNoteDefaults';
import { SetNoteDefaultsMessage } from '@/contexts/clinical-records/application/set-note-defaults/SetNoteDefaultsMessage';
import { SessionBookingNotFoundError } from '@/contexts/clinical-records/domain/errors/SessionBookingNotFoundError';
import { UnknownNoteGuideError } from '@/contexts/clinical-records/domain/errors/UnknownNoteGuideError';
import { NoteIsNotGuidedError } from '@/contexts/clinical-records/domain/errors/NoteIsNotGuidedError';
import { SessionNoteNotFoundError } from '@/contexts/clinical-records/domain/errors/SessionNoteNotFoundError';

class InMemoryNotes implements SessionNoteRepository, BookingSessionNoteFinder {
  public readonly notes: SessionNote[] = [];
  public async save(note: SessionNote): Promise<void> {
    const index = this.notes.findIndex((existing) => existing.noteId() === note.noteId());
    if (index >= 0) this.notes[index] = note;
    else this.notes.push(note);
  }
  public async findById(id: string): Promise<SessionNote | null> {
    return this.notes.find((note) => note.noteId() === id) ?? null;
  }
  public async listByPatient(patientId: string): Promise<SessionNote[]> {
    return this.notes.filter((note) => note.belongsTo(patientId));
  }
  public async findByBooking(bookingId: string): Promise<SessionNote | null> {
    return this.notes.find((note) => note.bookedSessionId() === bookingId && !note.isArchived()) ?? null;
  }
  public async delete(id: string): Promise<void> {
    const index = this.notes.findIndex((note) => note.noteId() === id);
    if (index >= 0) this.notes.splice(index, 1);
  }
}

class FixedBookings implements PatientBookingsReader {
  public constructor(private readonly byPatient: Record<string, string[]>) {}
  public async listByPatient(patientId: string): Promise<PatientBookingItem[]> {
    return (this.byPatient[patientId] ?? []).map((bookingId) => ({
      bookingId,
      startAt: '2026-11-13T15:00:00.000Z',
      endAt: '2026-11-13T16:00:00.000Z',
      agendaName: 'Consulta',
      agendaColor: '#3b6f5c',
      modality: 'presencial',
      status: 'agendada',
      price: 0,
      feeCharged: 0,
      feeReason: '',
      paymentStatus: 'pendiente',
      paymentMethod: null,
      paidAt: null,
    }));
  }
}

class MemoryPreferences implements NotePreferences {
  public model: NoteModelKey | null = null;
  public format: NoteFormatKey | null = null;
  public async defaultModel(): Promise<NoteModelKey | null> {
    return this.model;
  }
  public async defaultFormat(): Promise<NoteFormatKey | null> {
    return this.format;
  }
  public async rememberModel(modelKey: NoteModelKey): Promise<void> {
    this.model = modelKey;
  }
  public async rememberFormat(noteFormat: NoteFormatKey): Promise<void> {
    this.format = noteFormat;
  }
}

function history(templateId: string | null): { findPrimaryHistory: () => Promise<ClinicalRecord | null> } {
  return {
    findPrimaryHistory: async () =>
      templateId === null
        ? null
        : ClinicalRecord.fromPrimitives({
            id: 'historia-1',
            patientId: 'pac-1',
            templateId,
            title: 'Historia clínica',
            answers: {},
            kind: 'historia',
            sections: [],
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          }),
  };
}

function setup(options: { templateId?: string | null; bookings?: Record<string, string[]> } = {}) {
  const notes = new InMemoryNotes();
  const preferences = new MemoryPreferences();
  const start = new StartGuidedNote(
    notes,
    history(options.templateId ?? null),
    new FixedBookings(options.bookings ?? { 'pac-1': ['cita-1', 'cita-2'] }),
    preferences,
  );
  return { notes, preferences, start };
}

describe('StartGuidedNote («Tomar notas»)', () => {
  it('sin nada que heredar abre integrativo + libre, en borrador y ligada a la cita', async () => {
    const { notes, start } = setup();
    const result = await start.execute(new StartGuidedNoteMessage({ patientId: 'pac-1', bookingId: 'cita-1' }));
    expect(result.resumed).toBe(false);
    const saved = (await notes.findById(result.noteId))!.toPrimitives();
    expect(saved).toMatchObject({
      patientId: 'pac-1',
      bookingId: 'cita-1',
      title: 'Sesión 1',
      modelKey: 'integrativo',
      noteFormat: 'libre',
      draft: true,
    });
  });

  it('retoma la nota de la cita en vez de crear otra', async () => {
    const { notes, start } = setup();
    const message = new StartGuidedNoteMessage({ patientId: 'pac-1', bookingId: 'cita-1' });
    const first = await start.execute(message);
    const again = await start.execute(message);
    expect(again).toEqual({ noteId: first.noteId, resumed: true });
    expect(notes.notes).toHaveLength(1);
  });

  it('rechaza una cita que no es de este paciente', async () => {
    const { notes, start } = setup({ bookings: { 'pac-1': ['cita-1'], 'pac-2': ['cita-ajena'] } });
    await expect(
      start.execute(new StartGuidedNoteMessage({ patientId: 'pac-1', bookingId: 'cita-ajena' })),
    ).rejects.toBeInstanceOf(SessionBookingNotFoundError);
    expect(notes.notes).toHaveLength(0);
  });

  it('hereda el modelo de la plantilla de la historia clínica del paciente', async () => {
    const { notes, start } = setup({ templateId: 'builtin-dbt' });
    const { noteId } = await start.execute(new StartGuidedNoteMessage({ patientId: 'pac-1' }));
    expect((await notes.findById(noteId))!.toPrimitives()).toMatchObject({
      modelKey: 'dbt',
      noteFormat: 'libre',
      bookingId: null,
    });
  });

  it('usa los predeterminados del profesional cuando el paciente no tiene nada', async () => {
    const { notes, preferences, start } = setup();
    preferences.model = 'act';
    preferences.format = 'dap';
    const { noteId } = await start.execute(new StartGuidedNoteMessage({ patientId: 'pac-1' }));
    expect((await notes.findById(noteId))!.toPrimitives()).toMatchObject({ modelKey: 'act', noteFormat: 'dap' });
  });

  it('lo último que se usó con el paciente gana a plantilla y predeterminados', async () => {
    const { notes, preferences, start } = setup({ templateId: 'builtin-tcc' });
    preferences.model = 'act';
    preferences.format = 'dap';
    const first = await start.execute(new StartGuidedNoteMessage({ patientId: 'pac-1', bookingId: 'cita-1' }));
    await new ChangeNoteGuide(notes).execute(
      new ChangeNoteGuideMessage({ noteId: first.noteId, patientId: 'pac-1', modelKey: 'emdr', noteFormat: 'birp' }),
    );
    const second = await start.execute(new StartGuidedNoteMessage({ patientId: 'pac-1', bookingId: 'cita-2' }));
    expect(second.resumed).toBe(false);
    expect((await notes.findById(second.noteId))!.toPrimitives()).toMatchObject({
      modelKey: 'emdr',
      noteFormat: 'birp',
      title: 'Sesión 2',
      position: 1,
    });
  });

  it('numera según las sesiones activas y ordena al final aunque haya archivadas', async () => {
    const { notes, start } = setup();
    const archived = SessionNote.create({ id: 'a', patientId: 'pac-1', bookingId: null, title: 'Vieja', position: 4 });
    archived.archive();
    await notes.save(archived);
    await notes.save(SessionNote.create({ id: 'b', patientId: 'pac-1', bookingId: null, title: 'Otra', position: 2 }));
    const { noteId } = await start.execute(new StartGuidedNoteMessage({ patientId: 'pac-1' }));
    expect((await notes.findById(noteId))!.toPrimitives()).toMatchObject({ title: 'Sesión 2', position: 5 });
  });

  it('una cita vacía equivale a tomar la nota desde el expediente', () => {
    expect(new StartGuidedNoteMessage({ patientId: 'pac-1', bookingId: '  ' }).bookingId()).toBeNull();
    expect(() => new StartGuidedNoteMessage({ patientId: '' })).toThrow();
  });
});

describe('SaveGuidedNote (autoguardado)', () => {
  it('funde los campos cambiados sin pisar los demás y guarda el texto libre', async () => {
    const { notes, start } = setup();
    const { noteId } = await start.execute(new StartGuidedNoteMessage({ patientId: 'pac-1' }));
    const save = new SaveGuidedNote(notes);
    await save.execute(
      new SaveGuidedNoteMessage({
        noteId,
        patientId: 'pac-1',
        title: 'Sesión 1',
        content: 'Llega con ánimo bajo.',
        answers: { 'modelo:integrativo::foco': 'Duelo', tecnicas: ['Psicoeducación'] },
      }),
    );
    const result = await save.execute(
      new SaveGuidedNoteMessage({
        noteId,
        patientId: 'pac-1',
        title: '  ',
        content: 'Llega con ánimo bajo. Duerme mejor.',
        answers: { 'modelo:integrativo::cierre': 'Acuerda retomar rutina.', tecnicas: [] },
      }),
    );
    const saved = (await notes.findById(noteId))!.toPrimitives();
    expect(saved.content).toBe('Llega con ánimo bajo. Duerme mejor.');
    expect(saved.title).toBe('Nueva sesión');
    expect(saved.answers).toEqual({
      'modelo:integrativo::foco': 'Duelo',
      'modelo:integrativo::cierre': 'Acuerda retomar rutina.',
    });
    expect(saved.draft).toBe(true);
    expect(result.savedAt).toBe(saved.updatedAt);
  });

  it('descarta respuestas con forma inválida y exige que la nota sea del paciente', async () => {
    const { notes, start } = setup();
    const { noteId } = await start.execute(new StartGuidedNoteMessage({ patientId: 'pac-1' }));
    const message = new SaveGuidedNoteMessage({
      noteId,
      patientId: 'pac-1',
      title: 'T',
      content: 42,
      answers: { ok: 'sí', lista: ['a', 3], numero: 7, objeto: { x: 1 } },
    });
    expect(message.content()).toBe('');
    expect(message.answers().ok).toBe('sí');
    // Las escalas viajan como número y se guardan como texto, igual que en la sesión clásica.
    expect(message.answers().numero).toBe('7');
    expect(message.answers().lista).toEqual(['a']);
    expect(message.answers().objeto).toBeUndefined();
    await expect(
      new SaveGuidedNote(notes).execute(
        new SaveGuidedNoteMessage({ noteId, patientId: 'otro', title: 'T', content: '', answers: {} }),
      ),
    ).rejects.toBeInstanceOf(SessionNoteNotFoundError);
  });
});

describe('ChangeNoteGuide', () => {
  it('rechaza modelos o formatos fuera del catálogo', () => {
    expect(() => new ChangeNoteGuideMessage({ noteId: 'n', patientId: 'p', modelKey: 'reiki' })).toThrow(
      UnknownNoteGuideError,
    );
    expect(() => new ChangeNoteGuideMessage({ noteId: 'n', patientId: 'p', noteFormat: 'xyz' })).toThrow(
      UnknownNoteGuideError,
    );
  });

  it('cambia solo el eje pedido', async () => {
    const { notes, start } = setup();
    const { noteId } = await start.execute(new StartGuidedNoteMessage({ patientId: 'pac-1' }));
    await new ChangeNoteGuide(notes).execute(
      new ChangeNoteGuideMessage({ noteId, patientId: 'pac-1', noteFormat: 'soap' }),
    );
    expect((await notes.findById(noteId))!.toPrimitives()).toMatchObject({
      modelKey: 'integrativo',
      noteFormat: 'soap',
    });
  });

  it('no convierte en guiada una sesión clásica', async () => {
    const notes = new InMemoryNotes();
    await notes.save(SessionNote.create({ id: 'clasica', patientId: 'pac-1', bookingId: null, title: 'Nota' }));
    await expect(
      new ChangeNoteGuide(notes).execute(
        new ChangeNoteGuideMessage({ noteId: 'clasica', patientId: 'pac-1', modelKey: 'tcc' }),
      ),
    ).rejects.toBeInstanceOf(NoteIsNotGuidedError);
    await expect(
      new ChangeNoteGuide(notes).execute(
        new ChangeNoteGuideMessage({ noteId: 'clasica', patientId: 'otro', modelKey: 'tcc' }),
      ),
    ).rejects.toBeInstanceOf(SessionNoteNotFoundError);
  });
});

describe('FinishGuidedNote y predeterminados', () => {
  it('termina la nota y permite volver a dejarla en borrador', async () => {
    const { notes, start } = setup();
    const { noteId } = await start.execute(new StartGuidedNoteMessage({ patientId: 'pac-1' }));
    const finish = new FinishGuidedNote(notes);
    await finish.execute(noteId, 'pac-1', true);
    expect((await notes.findById(noteId))!.isDraft()).toBe(false);
    await finish.execute(noteId, 'pac-1', false);
    expect((await notes.findById(noteId))!.isDraft()).toBe(true);
    await expect(finish.execute(noteId, 'otro', true)).rejects.toBeInstanceOf(SessionNoteNotFoundError);
  });

  it('guarda el modelo y/o formato predeterminados del profesional', async () => {
    const preferences = new MemoryPreferences();
    const useCase = new SetNoteDefaults(preferences);
    await useCase.execute(new SetNoteDefaultsMessage({ modelKey: 'narrativa' }));
    expect(preferences).toMatchObject({ model: 'narrativa', format: null });
    await useCase.execute(new SetNoteDefaultsMessage({ noteFormat: 'birp' }));
    expect(preferences).toMatchObject({ model: 'narrativa', format: 'birp' });
    expect(() => new SetNoteDefaultsMessage({})).toThrow();
    expect(() => new SetNoteDefaultsMessage({ modelKey: 'x' })).toThrow(UnknownNoteGuideError);
  });
});
