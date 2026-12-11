'use client';

import { forwardRef } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { GuideElement } from '@/contexts/clinical-records/domain/noteGuides';
import type { AnswerValue } from '@/components/clinical/FieldControl';
import { GrowingTextarea } from './GrowingTextarea';
import { appendChip } from './guideText';

/**
 * Campo activo de la guía: la pregunta del modelo, una pista, las frases de
 * inserción rápida y el control para responder (texto, escala u opciones).
 */
export const GuideElementCard = forwardRef<
  HTMLTextAreaElement,
  {
    element: GuideElement;
    index: number;
    total: number;
    inputId: string;
    value: AnswerValue | undefined;
    onChange: (next: AnswerValue) => void;
    onStep: (delta: 1 | -1) => void;
  }
>(function GuideElementCard({ element, index, total, inputId, value, onChange, onStep }, ref) {
  const text = typeof value === 'string' ? value : '';
  const list = Array.isArray(value) ? value : [];
  const kind = element.kind ?? 'texto';

  return (
    <div className="border-t border-line p-4">
      <div className="flex items-start justify-between gap-2">
        <label htmlFor={kind === 'texto' ? inputId : undefined} className="text-sm font-bold text-ink">
          <span className="mr-1.5 text-ink-soft">{index + 1}.</span>
          {element.label}
        </label>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onStep(-1)}
            disabled={index === 0}
            aria-label="Elemento anterior de la guía (Alt + flecha arriba)"
            title="Anterior (Alt + ↑)"
            className="rounded-lg border border-line p-1 text-ink-soft transition hover:border-primary hover:text-ink disabled:opacity-40"
          >
            <ChevronLeft size={15} />
          </button>
          <span className="text-xs tabular-nums text-ink-soft">
            {index + 1}/{total}
          </span>
          <button
            type="button"
            onClick={() => onStep(1)}
            disabled={index === total - 1}
            aria-label="Elemento siguiente de la guía (Alt + flecha abajo)"
            title="Siguiente (Alt + ↓)"
            className="rounded-lg border border-line p-1 text-ink-soft transition hover:border-primary hover:text-ink disabled:opacity-40"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-ink">{element.question}</p>
      {element.hint ? <p className="mt-1 text-xs leading-relaxed text-ink-soft">{element.hint}</p> : null}

      <div className="mt-3">
        {kind === 'texto' ? (
          <GrowingTextarea
            ref={ref}
            id={inputId}
            value={text}
            onChange={onChange}
            minRows={3}
            placeholder="Escribe aquí…"
          />
        ) : null}

        {kind === 'escala' && element.scale ? (
          <div role="radiogroup" aria-label={element.label}>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: element.scale.max - element.scale.min + 1 }, (_, offset) => {
                const step = String(element.scale!.min + offset);
                const selected = text === step;
                return (
                  <button
                    key={step}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => onChange(selected ? '' : step)}
                    className={`h-9 w-9 rounded-lg border text-sm font-semibold tabular-nums transition ${
                      selected
                        ? 'border-primary bg-primary text-white'
                        : 'border-line bg-surface text-ink hover:border-primary'
                    }`}
                  >
                    {step}
                  </button>
                );
              })}
            </div>
            <div className="mt-1.5 flex justify-between gap-3 text-xs text-ink-soft">
              <span>
                {element.scale.min} · {element.scale.minLabel}
              </span>
              <span className="text-right">
                {element.scale.max} · {element.scale.maxLabel}
              </span>
            </div>
          </div>
        ) : null}

        {kind === 'opciones' ? (
          <div className="grid gap-1.5 sm:grid-cols-2">
            {(element.options ?? []).map((option) => {
              const checked = list.includes(option);
              return (
                <label key={option} className="flex cursor-pointer items-start gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onChange(checked ? list.filter((item) => item !== option) : [...list, option])}
                    className="mt-0.5 accent-[var(--color-primary)]"
                  />
                  {option}
                </label>
              );
            })}
          </div>
        ) : null}
      </div>

      {kind === 'texto' && (element.chips ?? []).length > 0 ? (
        <div className="mt-2.5">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-soft">Inserción rápida</p>
          <div className="flex flex-wrap gap-1.5">
            {(element.chips ?? []).map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => onChange(appendChip(text, chip))}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-bg px-2.5 py-1 text-xs text-ink transition hover:border-primary hover:bg-primary-light hover:text-primary"
              >
                <Plus size={11} aria-hidden="true" /> {chip}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
});
