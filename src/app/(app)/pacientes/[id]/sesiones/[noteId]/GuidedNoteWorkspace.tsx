'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  CircleDot,
  Keyboard,
  Loader2,
  Network,
  Plus,
  RefreshCw,
  Star,
  X,
} from 'lucide-react';
import type { ClinicalSection } from '@/shared/infrastructure/persistence/builtinTemplates';
import {
  NOTE_FORMATS,
  noteFormatFieldId,
  noteFormatSectionId,
  noteFormats,
  type NoteFormatKey,
} from '@/contexts/clinical-records/domain/noteFormats';
import {
  NOTE_GUIDES,
  noteGuideFieldId,
  noteGuideSectionId,
  type NoteModelKey,
} from '@/contexts/clinical-records/domain/noteGuides';
import {
  CLOSING_SECTION_ID,
  RISK_DETAIL_FIELD_ID,
  RISK_LEVEL_FIELD_ID,
  TECHNIQUES_FIELD_ID,
  guidedNoteSections,
} from '@/contexts/clinical-records/domain/guidedNote';
import { RIESGO_NIVEL_OPTIONS } from '@/contexts/clinical-records/domain/sessionTemplates';
import { registerPendingSaves } from '@/shared/infrastructure/autosave/pendingSaves';
import { FieldControl, isAnswered, type AnswerValue, type Answers } from '@/components/clinical/FieldControl';
import { SectionsEditor } from '@/components/clinical/SectionsEditor';
import { GuideDiagram } from '@/components/clinical/note-guide/GuideDiagram';
import { GuideElementCard } from '@/components/clinical/note-guide/GuideElementCard';
import { GrowingTextarea } from '@/components/clinical/note-guide/GrowingTextarea';
import { ModelPicker } from '@/components/clinical/note-guide/ModelPicker';
import { Badge } from '@/components/ui';
import {
  addSessionBlockAction,
  changeNoteGuideAction,
  finishGuidedNoteAction,
  removeSessionBlockAction,
  saveGuidedNoteAction,
  saveSessionAnswersAction,
  setNoteDefaultsAction,
} from '../actions';
import { SessionCloseBar, type NoteBooking } from './SessionCloseBar';
import type { NextSessionToday } from './nextSessionToday';

type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

const AUTOSAVE_DELAY_MS = 1200;
const RETRY_DELAY_MS = 8000;

const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: 'Ctrl + S', action: 'Guardar ahora' },
  { keys: 'Ctrl + Intro', action: 'Terminar la nota' },
  { keys: 'Alt + ↓ / ↑', action: 'Siguiente / anterior elemento de la guía' },
  { keys: 'Alt + 1…9', action: 'Ir a ese elemento de la guía' },
  { keys: 'Alt + 0', action: 'Volver al texto de la nota' },
  { keys: 'Ctrl + Mayús + M', action: 'Cambiar de modelo' },
];

const RISK_TONE: Record<string, string> = {
  'Sin riesgo': 'border-success bg-success-soft text-success',
  Bajo: 'border-warning bg-warning-soft text-warning',
  Moderado: 'border-warning bg-warning-soft text-warning',
  Alto: 'border-danger bg-danger-soft text-danger',
};

/**
 * Espacio de trabajo de una NOTA GUIADA (docs/notas-por-modelo.md): a la
 * izquierda la nota en el formato elegido (SOAP, DAP, BIRP o libre), a la
 * derecha la guía visual del modelo terapéutico. Se guarda sola mientras se
 * escribe; nada sale del equipo y no se guarda texto clínico en el navegador.
 */
export function GuidedNoteWorkspace({
  noteId,
  patientId,
  patientName,
  createdAt,
  initialTitle,
  initialContent,
  initialAnswers,
  initialModel,
  initialFormat,
  initialDraft,
  defaults: initialDefaults,
  booking,
  nextToday = null,
  blocks,
  backHref,
  compact = false,
}: {
  noteId: string;
  patientId: string;
  patientName: string;
  createdAt: string;
  initialTitle: string;
  initialContent: string;
  initialAnswers: Answers;
  initialModel: NoteModelKey;
  initialFormat: NoteFormatKey;
  initialDraft: boolean;
  /** Predeterminados del profesional (null = aún no eligió). */
  defaults: { model: NoteModelKey | null; format: NoteFormatKey | null };
  /** Cita de la agenda ligada a la nota, si se tomó desde una cita. */
  booking: NoteBooking | null;
  /** Sesión de hoy que toca después (para pasar a ella al terminar la nota). */
  nextToday?: NextSessionToday | null;
  /** Bloques curados añadidos a la sesión (técnicas, evaluaciones…). */
  blocks: ClinicalSection[];
  backHref: string;
  /** Una sola columna (panel de la Evolución). */
  compact?: boolean;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialContent);
  const [answers, setAnswers] = useState<Answers>(initialAnswers);
  const [model, setModel] = useState<NoteModelKey>(initialModel);
  const [noteFormat, setNoteFormat] = useState<NoteFormatKey>(initialFormat);
  const [draft, setDraft] = useState(initialDraft);
  const [defaults, setDefaults] = useState(initialDefaults);

  const [status, setStatus] = useState<SaveStatus>('idle');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState('');
  const [guideError, setGuideError] = useState('');
  const [finishing, setFinishing] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [customTechnique, setCustomTechnique] = useState('');

  const guide = NOTE_GUIDES[model];
  const formatDefinition = NOTE_FORMATS[noteFormat];
  const [activeId, setActiveId] = useState<string>(guide.elements[0].id);
  const activeIndex = Math.max(
    0,
    guide.elements.findIndex((element) => element.id === activeId),
  );
  const activeElement = guide.elements[activeIndex];

  // ---------- Autoguardado ----------
  // Lo pendiente vive en refs: el guardado diferido siempre envía el estado más
  // reciente y, si falla, lo pendiente NO se pierde (se reintenta solo).
  const latest = useRef({ title, content, answers });
  latest.current = { title, content, answers };
  const pending = useRef<{ fields: Set<string>; text: boolean }>({ fields: new Set(), text: false });
  const saving = useRef(false);
  /** El último guardado falló (lo pendiente sigue en cola). */
  const failed = useRef(false);
  // Hay un cambio de estado en curso (terminar / reabrir): también frena el cierre de la ventana.
  const committing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushRef = useRef<() => Promise<boolean>>(async () => true);

  const schedule = useCallback((delay: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flushRef.current(), delay);
  }, []);

  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (saving.current) {
      schedule(300);
      return false;
    }
    const batch = pending.current;
    if (batch.fields.size === 0 && !batch.text) return true;
    pending.current = { fields: new Set(), text: false };
    const snapshot = latest.current;
    const changed: Answers = {};
    for (const fieldId of batch.fields) changed[fieldId] = snapshot.answers[fieldId] ?? '';

    saving.current = true;
    setStatus('saving');
    let result: { ok: true; savedAt: string } | { ok: false; error: string };
    try {
      result = await saveGuidedNoteAction(noteId, patientId, {
        title: snapshot.title,
        content: snapshot.content,
        answers: changed,
      });
    } catch {
      result = { ok: false, error: 'No se pudo conectar con el programa.' };
    }
    saving.current = false;
    failed.current = !result.ok;

    if (result.ok) {
      setSavedAt(result.savedAt);
      setSaveError('');
      const more = pending.current.fields.size > 0 || pending.current.text;
      setStatus(more ? 'dirty' : 'saved');
      if (more) schedule(400);
      return !more;
    }
    // Falló: lo que se intentó guardar vuelve a quedar pendiente y se reintenta.
    for (const fieldId of batch.fields) pending.current.fields.add(fieldId);
    pending.current.text = true;
    setSaveError(result.error);
    setStatus('error');
    schedule(RETRY_DELAY_MS);
    return false;
  }, [noteId, patientId, schedule]);
  flushRef.current = flush;

  const markDirty = useCallback(
    (fieldId: string | null) => {
      if (fieldId) pending.current.fields.add(fieldId);
      else pending.current.text = true;
      setStatus((previous) => (previous === 'saving' ? previous : 'dirty'));
      schedule(AUTOSAVE_DELAY_MS);
    },
    [schedule],
  );

  const setField = useCallback(
    (fieldId: string, value: AnswerValue) => {
      setAnswers((previous) => ({ ...previous, [fieldId]: value }));
      markDirty(fieldId);
    },
    [markDirty],
  );

  // Al salir de la pantalla (otra pestaña, cerrar, navegar) se guarda lo pendiente.
  useEffect(() => {
    const hasPending = () =>
      pending.current.fields.size > 0 || pending.current.text || saving.current || committing.current;
    // El programa de PC espera a este guardado antes de cerrar, respaldar o sincronizar.
    const unregister = registerPendingSaves({
      hasPending,
      flush: async () => {
        while (hasPending()) {
          if (saving.current || committing.current) await new Promise((resolve) => setTimeout(resolve, 50));
          else if (!(await flushRef.current()) && !saving.current && failed.current) return false;
        }
        return true;
      },
    });
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flushRef.current();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (hasPending()) {
        void flushRef.current();
        event.preventDefault();
      }
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
      unregister();
    };
  }, []);

  // ---------- Foco: guía ↔ nota ----------
  const guideInput = useRef<HTMLTextAreaElement>(null);
  const guidePanel = useRef<HTMLElement>(null);
  const noteStart = useRef<HTMLTextAreaElement>(null);
  const [focusGuideTick, setFocusGuideTick] = useState(0);

  const selectElement = useCallback((elementId: string, focus = true) => {
    setActiveId(elementId);
    if (focus) setFocusGuideTick((tick) => tick + 1);
  }, []);

  useEffect(() => {
    if (focusGuideTick === 0) return;
    const input = guideInput.current;
    if (input) {
      input.focus();
      input.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } else {
      guidePanel.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [focusGuideTick]);

  const stepElement = useCallback(
    (delta: 1 | -1) => {
      const next = guide.elements[activeIndex + delta];
      if (next) selectElement(next.id);
    },
    [activeIndex, guide.elements, selectElement],
  );

  // ---------- Modelo, formato y predeterminados ----------
  const changeModel = useCallback(
    async (next: NoteModelKey) => {
      setPickerOpen(false);
      if (next === model) return;
      const previous = model;
      setModel(next);
      setActiveId(NOTE_GUIDES[next].elements[0].id);
      setGuideError('');
      const result = await changeNoteGuideAction(noteId, patientId, { modelKey: next });
      if (!result.ok) {
        setModel(previous);
        setActiveId(NOTE_GUIDES[previous].elements[0].id);
        setGuideError(result.error ?? 'No se pudo cambiar el modelo.');
        return;
      }
      // Las etiquetas pintadas en el servidor (línea de tiempo, cabecera) se ponen al día.
      router.refresh();
    },
    [model, noteId, patientId, router],
  );

  const changeFormat = useCallback(
    async (next: NoteFormatKey) => {
      if (next === noteFormat) return;
      const previous = noteFormat;
      setNoteFormat(next);
      setGuideError('');
      const result = await changeNoteGuideAction(noteId, patientId, { noteFormat: next });
      if (!result.ok) {
        setNoteFormat(previous);
        setGuideError(result.error ?? 'No se pudo cambiar el formato.');
        return;
      }
      router.refresh();
    },
    [noteFormat, noteId, patientId, router],
  );

  const isDefault = defaults.model === model && defaults.format === noteFormat;
  const rememberDefaults = useCallback(async () => {
    setGuideError('');
    const result = await setNoteDefaultsAction({ modelKey: model, noteFormat });
    if (result.ok) setDefaults({ model, format: noteFormat });
    else setGuideError(result.error ?? 'No se pudo guardar el predeterminado.');
  }, [model, noteFormat]);

  // ---------- Terminar / reabrir ----------
  const setFinished = useCallback(
    async (finished: boolean) => {
      setFinishing(true);
      committing.current = true;
      setGuideError('');
      await flushRef.current();
      let result: { ok: boolean; error?: string };
      try {
        result = await finishGuidedNoteAction(noteId, patientId, finished);
      } catch {
        result = { ok: false, error: 'No se pudo conectar con el programa.' };
      }
      committing.current = false;
      setFinishing(false);
      if (result.ok) {
        setDraft(!finished);
        router.refresh();
      } else {
        setGuideError(result.error ?? 'No se pudo terminar la nota.');
      }
    },
    [noteId, patientId, router],
  );

  // ---------- Atajos de teclado ----------
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const command = event.ctrlKey || event.metaKey;
      if (command && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void flushRef.current();
        return;
      }
      if (command && !event.altKey && event.key === 'Enter') {
        event.preventDefault();
        if (draft) void setFinished(true);
        return;
      }
      if (command && event.shiftKey && event.key.toLowerCase() === 'm') {
        event.preventDefault();
        setPickerOpen(true);
        return;
      }
      if (!event.altKey || command) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        stepElement(event.key === 'ArrowDown' ? 1 : -1);
        return;
      }
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        if (event.key === '0') {
          noteStart.current?.focus();
          return;
        }
        const target = guide.elements[Number(event.key) - 1];
        if (target) selectElement(target.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [draft, guide.elements, selectElement, setFinished, stepElement]);

  // ---------- Derivados ----------
  const answeredInGuide = guide.elements.filter((element) =>
    isAnswered(answers[noteGuideFieldId(model, element.id)]),
  ).length;

  // Lo escrito con OTRO modelo u otro formato sigue en la nota: se muestra plegado.
  const previousSections = useMemo(() => {
    const current = new Set([noteFormatSectionId(noteFormat), noteGuideSectionId(model), CLOSING_SECTION_ID]);
    return guidedNoteSections({ modelKey: model, noteFormat, answers }).filter(
      (section) => !current.has(section.id),
    );
  }, [answers, model, noteFormat]);

  const techniquesValue = answers[TECHNIQUES_FIELD_ID];
  const techniques = Array.isArray(techniquesValue) ? techniquesValue : [];
  const techniqueOptions = [
    ...guide.interventions,
    ...techniques.filter((item) => !guide.interventions.includes(item)),
  ];
  const riskValue = answers[RISK_LEVEL_FIELD_ID];
  const risk = typeof riskValue === 'string' ? riskValue : '';
  const riskDetailValue = answers[RISK_DETAIL_FIELD_ID];
  const riskDetail = typeof riskDetailValue === 'string' ? riskDetailValue : '';

  function toggleTechnique(option: string) {
    setField(
      TECHNIQUES_FIELD_ID,
      techniques.includes(option) ? techniques.filter((item) => item !== option) : [...techniques, option],
    );
  }

  function addCustomTechnique() {
    const value = customTechnique.trim();
    if (value === '') return;
    if (!techniques.some((item) => item.toLowerCase() === value.toLowerCase())) {
      setField(TECHNIQUES_FIELD_ID, [...techniques, value]);
    }
    setCustomTechnique('');
  }

  function onCustomTechniqueKey(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault();
      addCustomTechnique();
    }
  }

  const freeText = (
    <GrowingTextarea
      ref={formatDefinition.fields.length === 0 ? noteStart : undefined}
      id={`nota-libre-${noteId}`}
      value={content}
      onChange={(next) => {
        setContent(next);
        markDirty(null);
      }}
      onBlur={() => void flushRef.current()}
      minRows={formatDefinition.fields.length === 0 ? 10 : 3}
      placeholder={
        formatDefinition.fields.length === 0
          ? 'Escribe la nota de la sesión. La guía de la derecha te recuerda qué explorar; lo que escribas allí también forma parte de la nota.'
          : 'Cualquier cosa que no encaje en los apartados de arriba.'
      }
    />
  );

  return (
    <div className="space-y-4">
      {/* ---------- Cabecera: título, estado, modelo y formato ---------- */}
      <div className="rounded-card border border-line bg-surface shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-3 p-4">
          <div className="min-w-0 flex-1">
            <input
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                markDirty(null);
              }}
              onBlur={() => void flushRef.current()}
              placeholder="Título de la sesión"
              aria-label="Título de la sesión (editable)"
              className="-ml-2 w-full rounded-md border border-transparent bg-transparent px-2 py-1 text-lg font-bold text-ink transition hover:border-line focus:border-primary focus:bg-bg focus:outline-none"
            />
            <p className="text-xs text-ink-soft">
              {patientName ? `${patientName} · ` : ''}
              {booking
                ? `Cita del ${format(new Date(booking.startAt), "EEEE d 'de' MMMM, HH:mm", { locale: es })}`
                : `Creada el ${format(new Date(createdAt), "d 'de' MMMM 'de' yyyy, HH:mm", { locale: es })}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {draft ? <Badge tone="warning">Borrador</Badge> : <Badge tone="success">Terminada</Badge>}
            <span className="text-xs text-ink-soft" role="status" aria-live="polite">
              {status === 'saving' ? (
                <span className="inline-flex items-center gap-1">
                  <Loader2 size={13} className="animate-spin" /> Guardando…
                </span>
              ) : null}
              {status === 'saved' && savedAt ? (
                <span className="inline-flex items-center gap-1 text-success">
                  <Check size={13} /> Guardado {format(new Date(savedAt), 'HH:mm')}
                </span>
              ) : null}
              {status === 'dirty' ? 'Guardando en un momento…' : null}
              {status === 'idle' ? 'Se guarda sola mientras escribes' : null}
            </span>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShortcutsOpen((open) => !open)}
                aria-expanded={shortcutsOpen}
                aria-controls={`atajos-${noteId}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-soft transition hover:border-primary hover:text-ink"
              >
                <Keyboard size={14} /> Atajos
              </button>
              {shortcutsOpen ? (
                <div
                  id={`atajos-${noteId}`}
                  className="absolute right-0 z-20 mt-2 w-72 rounded-card border border-line bg-surface p-3 shadow-card"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-sm font-bold text-ink">Atajos de teclado</p>
                    <button
                      type="button"
                      onClick={() => setShortcutsOpen(false)}
                      aria-label="Cerrar atajos"
                      className="rounded p-0.5 text-ink-soft hover:text-ink"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <dl className="space-y-1.5">
                    {SHORTCUTS.map((shortcut) => (
                      <div key={shortcut.keys} className="flex items-baseline justify-between gap-3 text-xs">
                        <dt className="text-ink-soft">{shortcut.action}</dt>
                        <dd className="shrink-0 rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-[11px] text-ink">
                          {shortcut.keys}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {status === 'error' ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-danger-soft px-4 py-2 text-xs text-danger"
          >
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle size={14} /> No se pudo guardar ({saveError}). Tu texto sigue aquí y se reintenta solo.
            </span>
            <button
              type="button"
              onClick={() => void flushRef.current()}
              className="inline-flex items-center gap-1 rounded-lg border border-danger/40 bg-surface px-2.5 py-1 font-semibold text-danger hover:bg-bg"
            >
              <RefreshCw size={12} /> Reintentar ahora
            </button>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 border-t border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Modelo</span>
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              aria-haspopup="dialog"
              title="Cambiar de modelo terapéutico (Ctrl + Mayús + M)"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-semibold text-ink transition hover:border-primary"
            >
              {guide.name} <ChevronDown size={14} className="text-ink-soft" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <span id={`formato-${noteId}`} className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
              Formato
            </span>
            <div
              role="radiogroup"
              aria-labelledby={`formato-${noteId}`}
              className="inline-flex overflow-hidden rounded-lg border border-line"
            >
              {noteFormats().map((option, index) => {
                const selected = option.key === noteFormat;
                return (
                  <button
                    key={option.key}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    title={option.description}
                    onClick={() => void changeFormat(option.key)}
                    className={`px-3 py-1.5 text-sm font-medium transition ${index > 0 ? 'border-l border-line' : ''} ${
                      selected ? 'bg-primary-light text-primary' : 'bg-surface text-ink-soft hover:text-ink'
                    }`}
                  >
                    {option.name}
                  </button>
                );
              })}
            </div>
          </div>
          {isDefault ? (
            <span className="inline-flex items-center gap-1 text-xs text-ink-soft">
              <Star size={12} className="fill-current" /> Tu predeterminado
            </span>
          ) : (
            <button
              type="button"
              onClick={() => void rememberDefaults()}
              title="Las notas de pacientes nuevos abrirán con este modelo y formato"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline dark:text-accent-2"
            >
              <Star size={12} /> Usar como predeterminado
            </button>
          )}
        </div>
        <p className="border-t border-line px-4 py-2 text-xs text-ink-soft">
          {formatDefinition.description} Las próximas notas de este paciente abrirán con este modelo y formato.
        </p>
        {guideError ? (
          <p role="alert" className="border-t border-line bg-danger-soft px-4 py-2 text-xs text-danger">
            {guideError}
          </p>
        ) : null}
      </div>

      <div
        className={
          compact ? 'grid gap-4' : 'grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(21rem,27rem)]'
        }
      >
        {/* ---------- La nota ---------- */}
        <section aria-label="Nota de la sesión" className="space-y-4">
          <div className="rounded-card border border-line bg-surface p-4 shadow-card">
            {formatDefinition.fields.length > 0 ? (
              <div className="space-y-4">
                {formatDefinition.fields.map((field, index) => {
                  const fieldId = noteFormatFieldId(noteFormat, field.id);
                  const value = answers[fieldId];
                  return (
                    <div key={fieldId}>
                      <label htmlFor={`campo-${fieldId}`} className="mb-1.5 flex items-center gap-2 text-sm font-bold text-ink">
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary-light text-xs font-bold text-primary"
                          aria-hidden="true"
                        >
                          {field.letter}
                        </span>
                        {field.label}
                      </label>
                      <GrowingTextarea
                        ref={index === 0 ? noteStart : undefined}
                        id={`campo-${fieldId}`}
                        value={typeof value === 'string' ? value : ''}
                        onChange={(next) => setField(fieldId, next)}
                        onBlur={() => void flushRef.current()}
                        minRows={3}
                        placeholder={field.question}
                      />
                    </div>
                  );
                })}
                <div>
                  <label htmlFor={`nota-libre-${noteId}`} className="mb-1.5 block text-sm font-semibold text-ink-soft">
                    Notas libres (opcional)
                  </label>
                  {freeText}
                </div>
              </div>
            ) : (
              <div>
                <label htmlFor={`nota-libre-${noteId}`} className="mb-1.5 block text-sm font-bold text-ink">
                  Nota de la sesión
                </label>
                {freeText}
              </div>
            )}
          </div>

          <div className="rounded-card border border-line bg-surface p-4 shadow-card">
            <h3 className="text-sm font-bold text-ink">Técnicas aplicadas</h3>
            <p className="mb-2.5 text-xs text-ink-soft">Sugeridas para {guide.shortName}. Marca las que usaste hoy.</p>
            <div className="flex flex-wrap gap-1.5">
              {techniqueOptions.map((option) => {
                const checked = techniques.includes(option);
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={checked}
                    onClick={() => toggleTechnique(option)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                      checked
                        ? 'border-primary bg-primary-light text-primary'
                        : 'border-line bg-bg text-ink hover:border-primary'
                    }`}
                  >
                    {checked ? <Check size={12} aria-hidden="true" /> : null}
                    {option}
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 flex max-w-sm items-center gap-2">
              <input
                value={customTechnique}
                onChange={(event) => setCustomTechnique(event.target.value)}
                onKeyDown={onCustomTechniqueKey}
                placeholder="Otra técnica…"
                aria-label="Añadir otra técnica"
                className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-ink outline-none focus:border-primary"
              />
              <button
                type="button"
                onClick={addCustomTechnique}
                disabled={customTechnique.trim() === ''}
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition hover:border-primary disabled:opacity-50"
              >
                <Plus size={13} /> Añadir
              </button>
            </div>

            <h3 id={`riesgo-${noteId}`} className="mt-5 text-sm font-bold text-ink">
              Riesgo
            </h3>
            <div role="radiogroup" aria-labelledby={`riesgo-${noteId}`} className="mt-2 flex flex-wrap gap-1.5">
              {RIESGO_NIVEL_OPTIONS.map((option) => {
                const selected = risk === option;
                return (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setField(RISK_LEVEL_FIELD_ID, selected ? '' : option)}
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      selected ? RISK_TONE[option] : 'border-line bg-bg text-ink hover:border-primary'
                    }`}
                  >
                    {selected ? <CircleDot size={12} aria-hidden="true" /> : null}
                    {option}
                  </button>
                );
              })}
            </div>
            {risk !== '' && risk !== 'Sin riesgo' ? (
              <div className="mt-2.5">
                <label htmlFor={`riesgo-detalle-${noteId}`} className="mb-1 block text-xs font-semibold text-ink-soft">
                  Observaciones de riesgo y plan de seguridad
                </label>
                <GrowingTextarea
                  id={`riesgo-detalle-${noteId}`}
                  value={riskDetail}
                  onChange={(next) => setField(RISK_DETAIL_FIELD_ID, next)}
                  onBlur={() => void flushRef.current()}
                  minRows={2}
                  placeholder="Ideación, plan, factores protectores, acuerdos de seguridad…"
                />
              </div>
            ) : null}
          </div>

          {previousSections.length > 0 ? (
            <details className="rounded-card border border-line bg-surface shadow-card">
              <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-ink-soft hover:text-ink">
                Escrito con otro modelo o formato ({previousSections.length}) — sigue en la nota
              </summary>
              <div className="space-y-5 border-t border-line p-4">
                {previousSections.map((section) => (
                  <div key={section.id}>
                    <h3 className="mb-2 text-sm font-bold text-ink">{section.title}</h3>
                    <div className="space-y-3">
                      {section.fields
                        .filter((field) => isAnswered(answers[field.id]))
                        .map((field) => (
                          <div key={field.id}>
                            <p className="mb-1 text-xs font-semibold text-ink-soft">{field.label}</p>
                            <FieldControl
                              field={field}
                              value={answers[field.id]}
                              onChange={(next) => setField(field.id, next)}
                            />
                          </div>
                        ))}
                    </div>
                  </div>
                ))}
              </div>
            </details>
          ) : null}

          <details className="rounded-card border border-line bg-surface shadow-card" open={blocks.length > 0}>
            <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-ink-soft hover:text-ink">
              Bloques adicionales{blocks.length > 0 ? ` (${blocks.length})` : ''} — registros de técnicas,
              evaluaciones y procesos
            </summary>
            <div className="border-t border-line p-3">
              <SectionsEditor
                entityId={noteId}
                patientId={patientId}
                title="Bloques de la sesión"
                description="Añade registros estructurados (técnicas, evaluaciones, procesos) a esta sesión."
                sections={blocks}
                initialAnswers={initialAnswers}
                saveAction={saveSessionAnswersAction}
                enableBlocks
                addBlockAction={addSessionBlockAction}
                removeBlockAction={removeSessionBlockAction}
                blockContext="sesion"
                addBlockLabel="Añadir bloque a la sesión"
                compact
              />
            </div>
          </details>
        </section>

        {/* ---------- La guía visual del modelo ---------- */}
        <section
          ref={guidePanel}
          aria-label={`Guía ${guide.shortName}`}
          className={`rounded-card border border-line bg-surface shadow-card ${compact ? '' : 'xl:sticky xl:top-4'}`}
        >
          <div className="flex items-start justify-between gap-3 p-4 pb-2">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-ink">Guía {guide.shortName}</h2>
              <p className="text-xs leading-relaxed text-ink-soft">{guide.tagline}</p>
            </div>
            <span className="shrink-0 rounded-full border border-line bg-bg px-2 py-0.5 text-xs tabular-nums text-ink-soft">
              {answeredInGuide}/{guide.elements.length}
            </span>
          </div>
          <div className="mx-auto max-w-md px-3">
            <GuideDiagram
              model={model}
              activeId={activeId}
              answers={answers}
              onSelect={(elementId) => selectElement(elementId)}
              onAnswer={(elementId, value) => setField(noteGuideFieldId(model, elementId), value)}
            />
          </div>
          {model === 'sistemica-familiar' ? (
            <div className="px-4 pb-3">
              <Link
                href={`/pacientes/${patientId}/mapa-familiar`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink transition hover:border-primary hover:text-primary dark:hover:text-accent-2"
              >
                <Network size={14} /> Abrir el mapa familiar del paciente
              </Link>
            </div>
          ) : null}

          <GuideElementCard
            ref={guideInput}
            key={`${model}-${activeElement.id}`}
            element={activeElement}
            index={activeIndex}
            total={guide.elements.length}
            inputId={`guia-${noteId}-${activeElement.id}`}
            value={answers[noteGuideFieldId(model, activeElement.id)]}
            onChange={(next) => setField(noteGuideFieldId(model, activeElement.id), next)}
            onStep={stepElement}
          />

          <ol className="grid grid-cols-2 gap-1 border-t border-line p-3" aria-label="Elementos de la guía">
            {guide.elements.map((element, index) => {
              const filled = isAnswered(answers[noteGuideFieldId(model, element.id)]);
              const active = element.id === activeElement.id;
              return (
                <li key={element.id}>
                  <button
                    type="button"
                    onClick={() => selectElement(element.id)}
                    aria-current={active ? 'step' : undefined}
                    title={index < 9 ? `Alt + ${index + 1}` : undefined}
                    className={`flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-left text-xs transition ${
                      active ? 'bg-primary-light font-semibold text-primary' : 'text-ink hover:bg-bg'
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] ${
                        filled ? 'bg-success text-white' : 'border border-line text-ink-soft'
                      }`}
                      aria-hidden="true"
                    >
                      {filled ? <Check size={10} /> : index + 1}
                    </span>
                    <span className="truncate">{element.short ?? element.label}</span>
                    <span className="sr-only">{filled ? ' (con contenido)' : ' (sin contenido)'}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <SessionCloseBar
        noteId={noteId}
        patientId={patientId}
        booking={booking}
        nextToday={nextToday}
        draft={draft}
        finishing={finishing}
        backHref={backHref}
        onFinish={() => void setFinished(true)}
        onReopen={() => void setFinished(false)}
      />

      {pickerOpen ? (
        <ModelPicker
          current={model}
          defaultModel={defaults.model}
          onChoose={(next) => void changeModel(next)}
          onClose={() => setPickerOpen(false)}
        />
      ) : null}
    </div>
  );
}
