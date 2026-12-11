'use client';

import { Check, Languages } from 'lucide-react';
import { LANGUAGES } from '@/shared/domain/language';
import { useLanguage } from './LanguageProvider';
import { languageTexts } from './languageTexts';

/**
 * Selector de idioma: dos opciones de radio de verdad (flechas, Tab y lector de pantalla
 * funcionan sin nada extra). `large` es la versión del recorrido de bienvenida; la normal
 * cabe en una fila de Ajustes o en la cabecera de la pantalla inicial.
 */
export function LanguageChoice({ large = false, showHint = true, name = 'language' }: { large?: boolean; showHint?: boolean; name?: string }) {
  const { language, change } = useLanguage();
  const texts = languageTexts[language];
  return (
    <fieldset className="min-w-0">
      <legend className={`flex items-center gap-2 font-semibold text-ink ${large ? 'mb-3 text-lg' : 'mb-2 text-sm'}`}>
        <Languages size={large ? 20 : 16} aria-hidden="true" className="text-accent-strong" /> {texts.legend}
      </legend>
      <div className={`grid grid-cols-2 ${large ? 'gap-3' : 'max-w-xs gap-2'}`}>
        {LANGUAGES.map((option) => {
          const selected = option.id === language;
          return (
            <label
              key={option.id}
              className={`ei-language-option relative flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 font-semibold transition-colors ${large ? 'min-h-14 px-4 text-lg' : 'min-h-11 px-3 text-sm'} ${
                selected ? 'border-accent-strong bg-primary-light text-ink' : 'border-line bg-surface text-ink hover:border-accent-strong'
              }`}
            >
              <input type="radio" name={name} value={option.id} checked={selected} onChange={() => change(option.id)} className="sr-only" />
              {selected ? <Check size={large ? 20 : 16} aria-hidden="true" className="text-accent-strong" /> : null}
              <span lang={option.id}>{option.name}</span>
            </label>
          );
        })}
      </div>
      {showHint ? <p className={`mt-2 text-ink-soft ${large ? 'text-base' : 'text-xs'}`}>{texts.hint}</p> : null}
      {texts.partial ? <p role="note" className={`mt-3 rounded-xl border border-line bg-bg p-3 leading-relaxed text-ink ${large ? 'text-base' : 'text-xs'}`}>{texts.partial}</p> : null}
    </fieldset>
  );
}
