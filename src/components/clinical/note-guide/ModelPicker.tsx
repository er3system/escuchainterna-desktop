'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { noteGuides, type NoteModelKey } from '@/contexts/clinical-records/domain/noteGuides';

/**
 * Selector de modelo terapéutico: un diálogo con los modelos del catálogo, cada
 * uno con su descripción de una línea. Cambiar de modelo no borra lo escrito.
 */
export function ModelPicker({
  current,
  defaultModel,
  onChoose,
  onClose,
}: {
  current: NoteModelKey;
  defaultModel: NoteModelKey | null;
  onChoose: (model: NoteModelKey) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const currentButton = useRef<HTMLButtonElement>(null);
  // Se pinta en <body> (portal): un ancestro con transform dejaría el diálogo
  // `fixed` descolocado. <body> lleva la clase del tema, así que hereda Día/Noche.
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    setMounted(true);
    return () => previouslyFocused?.focus?.();
  }, []);

  useEffect(() => {
    if (mounted) currentButton.current?.focus();
  }, [mounted]);

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    // El foco no sale del diálogo mientras está abierto.
    const focusable = dialog.current?.querySelectorAll<HTMLElement>('button');
    if (!focusable || focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="model-picker-title"
        onKeyDown={onKeyDown}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-3xl overflow-y-auto rounded-card border border-line bg-surface text-ink shadow-card"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line p-4">
          <div>
            <h2 id="model-picker-title" className="text-lg font-bold text-ink">
              Modelo terapéutico de la nota
            </h2>
            <p className="mt-0.5 text-sm text-ink-soft">
              Cambia la guía visual, las preguntas y las técnicas sugeridas. Lo que ya escribiste se conserva.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selector de modelo"
            className="rounded-lg p-1.5 text-ink-soft transition hover:bg-bg hover:text-ink"
          >
            <X size={18} />
          </button>
        </div>
        <ul className="grid gap-2 p-4 sm:grid-cols-2">
          {noteGuides().map((guide) => {
            const selected = guide.key === current;
            return (
              <li key={guide.key}>
                <button
                  type="button"
                  ref={selected ? currentButton : undefined}
                  aria-pressed={selected}
                  onClick={() => onChoose(guide.key)}
                  className={`flex h-full w-full items-start gap-3 rounded-card border p-3 text-left transition ${
                    selected
                      ? 'border-primary bg-primary-light/50 ring-1 ring-primary/30 dark:bg-primary/20'
                      : 'border-line bg-surface hover:border-primary hover:bg-bg'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      selected ? 'border-primary bg-primary text-white' : 'border-line bg-bg text-transparent'
                    }`}
                    aria-hidden="true"
                  >
                    <Check size={12} />
                  </span>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                      {guide.name}
                      {defaultModel === guide.key ? (
                        <span className="rounded-full border border-line bg-bg px-2 py-0.5 text-[11px] font-medium text-ink-soft">
                          Tu predeterminado
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-ink-soft">{guide.tagline}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
