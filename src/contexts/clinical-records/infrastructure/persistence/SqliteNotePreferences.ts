import type { DatabaseAdapter } from '@/shared/infrastructure/persistence/DatabaseAdapter';
import { getDatabaseAdapter } from '@/shared/infrastructure/persistence/SqliteAdapter';
import { NOTE_DEFAULT_FORMAT_KEY, NOTE_DEFAULT_MODEL_KEY } from '../../domain/clinicalPreferences';
import { isNoteFormatKey, type NoteFormatKey } from '../../domain/noteFormats';
import { isNoteModelKey, type NoteModelKey } from '../../domain/noteGuides';
import type { NotePreferences } from '../../domain/repositories/NotePreferences';
import { SqliteUserPreferencesRepository } from './SqliteUserPreferencesRepository';

/** Predeterminados de notas guiadas sobre `user_preferences`, acotados al dueño. */
export class SqliteNotePreferences implements NotePreferences {
  private readonly preferences: SqliteUserPreferencesRepository;

  public constructor(ownerUserId: string, db: DatabaseAdapter = getDatabaseAdapter()) {
    this.preferences = new SqliteUserPreferencesRepository(ownerUserId, db);
  }

  public async defaultModel(): Promise<NoteModelKey | null> {
    const value = await this.preferences.get(NOTE_DEFAULT_MODEL_KEY);
    return isNoteModelKey(value) ? value : null;
  }

  public async defaultFormat(): Promise<NoteFormatKey | null> {
    const value = await this.preferences.get(NOTE_DEFAULT_FORMAT_KEY);
    return isNoteFormatKey(value) ? value : null;
  }

  public async rememberModel(modelKey: NoteModelKey): Promise<void> {
    await this.preferences.set(NOTE_DEFAULT_MODEL_KEY, modelKey);
  }

  public async rememberFormat(noteFormat: NoteFormatKey): Promise<void> {
    await this.preferences.set(NOTE_DEFAULT_FORMAT_KEY, noteFormat);
  }
}
