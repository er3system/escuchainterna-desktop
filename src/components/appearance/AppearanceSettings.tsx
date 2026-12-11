'use client';

import { Check, Monitor, Moon, Sun, Sparkles, Palette } from 'lucide-react';
import { PALETTES } from './appearancePreferences';
import { DESKTOP_RETIRED_PALETTES } from './sectionColors';
import { useAppearance } from './AppearanceProvider';
import { appearanceTexts } from './appearanceTexts';
import { useLanguage } from '@/components/language/LanguageProvider';

export function AppearanceSettings({ compact = false, simple = false }: { compact?: boolean; /** Programa de PC: menos paletas y claramente distintas. */ simple?: boolean }) {
  const { preferences, update } = useAppearance();
  const texts = appearanceTexts[useLanguage().language];
  // Quien ya usaba una paleta retirada la sigue viendo para poder cambiarla.
  const palettes = simple ? PALETTES.filter(palette => !DESKTOP_RETIRED_PALETTES.includes(palette.id) || preferences.palette === palette.id) : PALETTES;
  return (
    <section className="ei-card rounded-card border border-line bg-surface p-6 shadow-card" aria-label={texts.sectionLabel}>
      <div className="mb-5 flex items-center gap-3">
        <span className="ei-icon-tile"><Palette size={20} /></span>
        <div><h2 className="font-display text-lg font-bold">{texts.title}</h2><p className="text-xs text-ink-soft">{texts.saved}</p></div>
      </div>
      <fieldset>
        <legend className="mb-3 text-sm font-semibold">{texts.lighting}</legend>
        <div className="grid grid-cols-3 gap-2">
          {([{ id: 'light', icon: Sun }, { id: 'dark', icon: Moon }, { id: 'system', icon: Monitor }] as const).map(({ id, icon: Icon }) => (
            <button type="button" key={id} aria-pressed={preferences.mode === id} onClick={() => update({ mode: id })} className={`ei-option flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm ${preferences.mode === id ? 'border-accent-strong bg-primary-light font-semibold text-primary' : 'border-line text-ink-soft'}`}>
              <Icon size={17} /> {texts.modes[id]}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="mt-6">
        <legend className="mb-3 text-sm font-semibold">{texts.palette}</legend>
        <div className={`grid gap-3 ${compact ? 'grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
          {palettes.map(palette => (
            <button type="button" key={palette.id} aria-pressed={preferences.palette === palette.id} onClick={() => update({ palette: palette.id })} className={`ei-option rounded-xl border p-3 text-left ${preferences.palette === palette.id ? 'border-accent-strong bg-primary-light/50' : 'border-line'}`}>
              <span className="mb-3 flex h-16 items-center justify-between overflow-hidden rounded-lg px-3" style={{ background: palette.paper }}>
                <span className="flex items-end gap-1.5" aria-hidden="true"><span className="h-10 w-5 rounded-md" style={{ background: palette.color }} /><span className="h-7 w-6 rounded-md" style={{ background: simple ? palette.contrast : palette.companion }} /><span className="h-5 w-8 rounded-md border border-black/10 bg-white" /></span>
                {preferences.palette === palette.id ? <span className="rounded-full p-1" style={{ background: palette.color }}><Check className="text-white" size={16} /></span> : null}
              </span>
              <span className="block text-sm font-semibold">{texts.palettes[palette.id].name}</span>
              {!compact ? <span className="mt-1 block text-xs text-ink-soft">{simple ? texts.palettes[palette.id].simpleDescription : texts.palettes[palette.id].description}</span> : null}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="mt-6 flex items-center justify-between gap-4 border-t border-line pt-5">
        <div><h3 className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={16} /> {texts.motion}</h3><p className="mt-1 text-xs text-ink-soft">{texts.motionHint}</p></div>
        <button type="button" role="switch" aria-label={texts.motion} aria-checked={preferences.motion === 'standard'} onClick={() => update({ motion: preferences.motion === 'standard' ? 'reduced' : 'standard' })} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${preferences.motion === 'standard' ? 'bg-primary' : 'bg-line'}`}>
          <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-transform ${preferences.motion === 'standard' ? 'left-1 translate-x-5' : 'left-1'}`} />
        </button>
      </div>
    </section>
  );
}
