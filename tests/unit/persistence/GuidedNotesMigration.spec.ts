import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LATEST_SCHEMA_VERSION, runMigrations } from '@/shared/infrastructure/persistence/migrations';
import type { DatabaseAdapter, SqlParam } from '@/shared/infrastructure/persistence/DatabaseAdapter';
import { SqliteSessionNoteRepository } from '@/contexts/clinical-records/infrastructure/persistence/SqliteSessionNoteRepository';
import { SqliteDraftSessionNotesReader } from '@/contexts/clinical-records/infrastructure/persistence/SqliteDraftSessionNotesReader';
import {
  SESSION_NOTE_NARRATIVE_COLUMNS,
  sessionNoteRowNarrative,
  type SessionNoteNarrativeRow,
} from '@/contexts/clinical-records/infrastructure/persistence/sessionNoteRowNarrative';
import { SessionNote } from '@/contexts/clinical-records/domain/SessionNote';

class MemoryDatabase implements DatabaseAdapter {
  public constructor(public readonly sqlite: DatabaseSync) {}
  public async query<Row>(sql: string, params: SqlParam[] = []): Promise<Row[]> {
    return this.sqlite.prepare(sql).all(...params) as Row[];
  }
  public async queryRow<Row>(sql: string, params: SqlParam[] = []): Promise<Row | null> {
    return (this.sqlite.prepare(sql).get(...params) as Row) ?? null;
  }
  public async execute(sql: string, params: SqlParam[] = []): Promise<void> {
    this.sqlite.prepare(sql).run(...params);
  }
  public async transaction<T>(action: () => Promise<T> | T): Promise<T> {
    return action();
  }
  public afterCommit(action: () => void): void {
    action();
  }
}

/** `session_notes` con la forma exacta que tiene una instalación en la versión 61. */
const SESSION_NOTES_V61 = `CREATE TABLE session_notes (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL,
  booking_id TEXT,
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  owner_user_id TEXT,
  template_id TEXT,
  answers_json TEXT NOT NULL DEFAULT '{}',
  session_kind TEXT NOT NULL DEFAULT 'seguimiento',
  integrated_at TEXT,
  archived INTEGER NOT NULL DEFAULT 0,
  sections_json TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0
)`;

let sqlite: DatabaseSync;
let db: MemoryDatabase;

beforeEach(() => {
  process.env.DATA_ENCRYPTION_KEY = 'guided-notes-fixture-encryption-key-123456';
  delete (globalThis as { __escuchainternaDek?: unknown }).__escuchainternaDek;
  sqlite = new DatabaseSync(':memory:');
  db = new MemoryDatabase(sqlite);
  sqlite.exec(SESSION_NOTES_V61);
  sqlite.exec(
    `CREATE TABLE patients (id TEXT PRIMARY KEY, full_name TEXT NOT NULL, owner_user_id TEXT, archived INTEGER NOT NULL DEFAULT 0)`,
  );
  sqlite.exec(`INSERT INTO session_notes
    (id, patient_id, booking_id, title, content, created_at, updated_at, owner_user_id, template_id, answers_json, session_kind, position)
    VALUES ('nota-previa', 'pac-1', NULL, 'Sesión previa', 'Texto anterior a la actualización.',
            '2026-10-01T15:00:00.000Z', '2026-10-01T16:00:00.000Z', 'owner-a', 'session-seguimiento',
            '{"tecnicas":["Psicoeducación"]}', 'seguimiento', 0)`);
  sqlite.exec(`INSERT INTO patients (id, full_name, owner_user_id) VALUES
    ('pac-1', 'Paciente Ficticio', 'owner-a'), ('pac-2', 'Paciente Archivado', 'owner-a'), ('pac-b', 'Ajeno', 'owner-b')`);
  sqlite.exec(`UPDATE patients SET archived = 1 WHERE id = 'pac-2'`);
  sqlite.exec('PRAGMA user_version = 61');
});

afterEach(() => {
  sqlite.close();
  delete process.env.DATA_ENCRYPTION_KEY;
  delete (globalThis as { __escuchainternaDek?: unknown }).__escuchainternaDek;
});

describe('migración 62: notas guiadas por modelo', () => {
  it('es aditiva: conserva las notas existentes y las deja como sesión clásica', () => {
    runMigrations(sqlite);

    expect((sqlite.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(
      LATEST_SCHEMA_VERSION,
    );
    const row = sqlite.prepare(`SELECT * FROM session_notes WHERE id = 'nota-previa'`).get();
    expect(row).toMatchObject({
      title: 'Sesión previa',
      content: 'Texto anterior a la actualización.',
      template_id: 'session-seguimiento',
      answers_json: '{"tecnicas":["Psicoeducación"]}',
      session_kind: 'seguimiento',
      model_key: null,
      note_format: null,
      draft: 0,
    });
    expect((sqlite.prepare('SELECT COUNT(*) AS n FROM session_notes').get() as { n: number }).n).toBe(1);
    const indexes = sqlite.prepare(`PRAGMA index_list('session_notes')`).all() as { name: string }[];
    expect(indexes.map((index) => index.name)).toContain('idx_session_notes_owner_booking');
  });

  it('volver a migrar no hace nada', () => {
    runMigrations(sqlite);
    expect(() => runMigrations(sqlite)).not.toThrow();
    expect((sqlite.prepare('SELECT COUNT(*) AS n FROM session_notes').get() as { n: number }).n).toBe(1);
  });
});

describe('persistencia de la nota guiada', () => {
  beforeEach(() => runMigrations(sqlite));

  it('la nota previa se lee igual que antes', async () => {
    const note = await new SqliteSessionNoteRepository('owner-a', db).findById('nota-previa');
    expect(note!.toPrimitives()).toMatchObject({
      content: 'Texto anterior a la actualización.',
      templateId: 'session-seguimiento',
      answers: { tecnicas: ['Psicoeducación'] },
      modelKey: null,
      noteFormat: null,
      draft: false,
    });
    expect(note!.narrative()).toBe('Texto anterior a la actualización.');
  });

  it('guarda modelo, formato y borrador en claro y el contenido cifrado', async () => {
    const repository = new SqliteSessionNoteRepository('owner-a', db);
    const note = SessionNote.createGuided({
      id: 'guiada-1',
      patientId: 'pac-1',
      bookingId: 'cita-1',
      title: 'Sesión 2',
      modelKey: 'act',
      noteFormat: 'dap',
      position: 1,
    });
    note.edit('Sesión 2', 'Texto libre confidencial.');
    note.mergeAnswers({ 'modelo:act::valores': 'Estar presente con su hija.' });
    await repository.save(note);

    const raw = sqlite.prepare(`SELECT * FROM session_notes WHERE id = 'guiada-1'`).get() as Record<string, unknown>;
    expect(raw).toMatchObject({ model_key: 'act', note_format: 'dap', draft: 1, booking_id: 'cita-1', template_id: null });
    expect(String(raw.content)).toMatch(/^enc:v1:/);
    expect(String(raw.answers_json)).toMatch(/^enc:v1:/);
    expect(JSON.stringify(raw)).not.toMatch(/confidencial|Estar presente/);

    const loaded = (await repository.findById('guiada-1'))!;
    expect(loaded.toPrimitives()).toMatchObject({
      modelKey: 'act',
      noteFormat: 'dap',
      draft: true,
      content: 'Texto libre confidencial.',
      answers: { 'modelo:act::valores': 'Estar presente con su hija.' },
    });

    loaded.finish();
    loaded.changeModel('tcc');
    await repository.save(loaded);
    expect((await repository.findById('guiada-1'))!.toPrimitives()).toMatchObject({ modelKey: 'tcc', draft: false });
  });

  it('encuentra la nota de una cita solo para su dueño y si no está archivada', async () => {
    const repository = new SqliteSessionNoteRepository('owner-a', db);
    const note = SessionNote.createGuided({
      id: 'guiada-2',
      patientId: 'pac-1',
      bookingId: 'cita-9',
      title: 'Sesión',
      modelKey: 'tcc',
      noteFormat: 'libre',
    });
    await repository.save(note);
    expect((await repository.findByBooking('cita-9'))?.noteId()).toBe('guiada-2');
    expect(await new SqliteSessionNoteRepository('owner-b', db).findByBooking('cita-9')).toBeNull();
    expect(await repository.findByBooking('otra-cita')).toBeNull();
    note.archive();
    await repository.save(note);
    expect(await repository.findByBooking('cita-9')).toBeNull();
  });

  it('un valor de modelo o formato desconocido degrada a sesión clásica sin romper', async () => {
    sqlite.exec(`UPDATE session_notes SET model_key = 'modelo-futuro', note_format = 'formato-futuro' WHERE id = 'nota-previa'`);
    const note = await new SqliteSessionNoteRepository('owner-a', db).findById('nota-previa');
    expect(note!.toPrimitives()).toMatchObject({ modelKey: null, noteFormat: null });
    expect(note!.isGuided()).toBe(false);
  });

  it('lista los borradores del dueño sin pacientes archivados ni ajenos', async () => {
    const mine = new SqliteSessionNoteRepository('owner-a', db);
    const draft = (id: string, patientId: string): SessionNote =>
      SessionNote.createGuided({ id, patientId, bookingId: null, title: `Borrador ${id}`, modelKey: 'tcc', noteFormat: 'libre' });
    await mine.save(draft('b1', 'pac-1'));
    await mine.save(draft('b2', 'pac-2'));
    const finished = draft('b3', 'pac-1');
    finished.finish();
    await mine.save(finished);
    await new SqliteSessionNoteRepository('owner-b', db).save(draft('b4', 'pac-b'));

    const drafts = await new SqliteDraftSessionNotesReader('owner-a', db).listDrafts(10);
    expect(drafts.map((item) => item.noteId)).toEqual(['b1']);
    expect(drafts[0]).toMatchObject({ patientId: 'pac-1', patientName: 'Paciente Ficticio', title: 'Borrador b1' });
    expect(await new SqliteDraftSessionNotesReader('owner-b', db).listDrafts(10)).toHaveLength(1);
  });

  it('los lectores de solo texto reciben la nota guiada completa y la clásica intacta', async () => {
    const repository = new SqliteSessionNoteRepository('owner-a', db);
    const note = SessionNote.createGuided({
      id: 'guiada-3',
      patientId: 'pac-1',
      bookingId: null,
      title: 'Sesión',
      modelKey: 'tcc',
      noteFormat: 'soap',
    });
    note.mergeAnswers({ 'formato:soap::s': 'Refiere insomnio.', 'modelo:tcc::pensamiento': '«No voy a poder»' });
    await repository.save(note);

    const read = (id: string): string =>
      sessionNoteRowNarrative(
        sqlite
          .prepare(`SELECT ${SESSION_NOTE_NARRATIVE_COLUMNS} FROM session_notes WHERE id = ?`)
          .get(id) as unknown as SessionNoteNarrativeRow,
      );
    expect(read('nota-previa')).toBe('Texto anterior a la actualización.');
    expect(read('guiada-3')).toContain('Refiere insomnio.');
    expect(read('guiada-3')).toContain('«No voy a poder»');
    expect(read('guiada-3')).toContain('Nota SOAP');
  });
});
