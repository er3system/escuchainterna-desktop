'use client';

import { useRef, useState, useTransition } from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Check, Loader2, Save, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui';
import { useAutosave } from '@/shared/infrastructure/autosave/useAutosave';
import { polishNoteAction, updateNoteAction } from '../actions';

export function NoteEditor({
  noteId,
  patientId,
  initialTitle,
  initialContent,
  createdAt,
}: {
  noteId: string;
  patientId: string;
  initialTitle: string;
  initialContent: string;
  createdAt: string;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialContent);
  // Se guarda sola mientras se escribe; `latest` es lo último tecleado, no lo del último render.
  const latest = useRef({ title: initialTitle, content: initialContent });
  const { status, error: errorMessage, mark, flush } = useAutosave(() =>
    updateNoteAction(noteId, patientId, latest.current.title, latest.current.content),
  );

  function changeTitle(value: string) {
    latest.current = { ...latest.current, title: value };
    setTitle(value);
    mark('title');
  }

  function changeContent(value: string) {
    latest.current = { ...latest.current, content: value };
    setContent(value);
    mark('content');
  }

  // "Pulir con IA": borrador editable; nunca reemplaza el texto sin aprobación.
  const [draft, setDraft] = useState<string | null>(null);
  const [polishError, setPolishError] = useState('');
  const [polishing, startPolish] = useTransition();

  function polish() {
    setPolishError('');
    setDraft(null);
    startPolish(async () => {
      // La IA lee la nota guardada: antes se guarda lo último que se escribió.
      if (!(await flush())) {
        setPolishError('No se pudo guardar la nota. Inténtalo de nuevo antes de pulirla.');
        return;
      }
      const result = await polishNoteAction(noteId, patientId);
      if (result.ok) setDraft(result.draft);
      else setPolishError(result.error);
    });
  }

  function applyDraft() {
    if (draft === null) return;
    changeContent(draft);
    setDraft(null);
  }

  return (
    <div className="rounded-card border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
        <div className="min-w-0 flex-1">
          <input
            value={title}
            onChange={(event) => changeTitle(event.target.value)}
            onBlur={() => void flush()}
            placeholder="Título de la sesión"
            title="Haz clic para cambiar el título de la sesión"
            className="-ml-2 w-full rounded-md border border-transparent bg-transparent px-2 py-1 text-lg font-bold text-ink transition hover:border-line focus:border-primary focus:bg-bg focus:outline-none"
            aria-label="Título de la sesión (editable)"
          />
          <p className="text-xs text-ink-soft">
            Creada el {format(new Date(createdAt), "d 'de' MMMM 'de' yyyy, HH:mm", { locale: es })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-ink-soft" aria-live="polite">
            {status === 'saving' ? 'Guardando…' : null}
            {status === 'saved' ? (
              <span className="inline-flex items-center gap-1 text-success">
                <Check size={13} /> Guardado
              </span>
            ) : null}
            {status === 'dirty' ? 'Cambios sin guardar' : null}
            {status === 'error' ? <span className="text-danger">{errorMessage} Se volverá a intentar solo.</span> : null}
          </span>
          <button
            type="button"
            onClick={polish}
            disabled={polishing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-primary dark:text-accent-2 hover:border-primary disabled:opacity-50"
          >
            {polishing ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
            {polishing ? 'Puliendo…' : 'Pulir con IA'}
          </button>
          <Button
            type="button"
            onClick={() => void flush()}
            disabled={status === 'saving'}
            className="disabled:opacity-50"
          >
            <Save size={15} /> Guardar
          </Button>
        </div>
      </div>

      {polishError ? (
        <p className="border-b border-line bg-danger-soft px-4 py-2 text-xs text-danger">{polishError}</p>
      ) : null}

      {draft !== null ? (
        <div className="border-b border-line bg-primary-light/30 dark:bg-primary/15 p-4">
          <div className="mb-1.5 flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Sparkles size={14} className="text-primary dark:text-accent-2" /> Borrador pulido por IA
            </p>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="rounded-lg p-1 text-ink-soft hover:bg-bg hover:text-ink"
              aria-label="Cerrar borrador"
            >
              <X size={15} />
            </button>
          </div>
          <p className="mb-2 text-xs text-ink-soft">
            Revisa el borrador. Reemplaza tu texto solo si te convence — al aceptarlo se guarda en la nota.
          </p>
          <div className="max-h-60 overflow-y-auto whitespace-pre-wrap rounded-lg border border-line bg-surface p-3 text-sm leading-relaxed text-ink">
            {draft}
          </div>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={applyDraft}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-white hover:bg-primary-dark"
            >
              <Check size={14} /> Reemplazar texto
            </button>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:border-primary hover:text-primary dark:hover:text-accent-2"
            >
              Descartar
            </button>
          </div>
        </div>
      ) : null}

      <textarea
        value={content}
        onChange={(event) => changeContent(event.target.value)}
        onBlur={() => void flush()}
        placeholder="Escribe aquí las notas de la sesión…"
        className="block min-h-[28rem] w-full resize-y rounded-b-card border-none bg-surface p-5 text-sm leading-relaxed text-ink focus:outline-none"
      />
    </div>
  );
}
