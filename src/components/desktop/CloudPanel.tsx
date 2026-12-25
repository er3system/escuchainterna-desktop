'use client';

import { useState } from 'react';
import { AlertTriangle, Check, Cloud, CloudCog, KeyRound, Laptop, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { useLanguage } from '@/components/language/LanguageProvider';
import { bridgeErrorMessage, type CloudMode, type CloudStatus, type DesktopBridge } from './desktopBridge';
import { cloudTexts } from './cloudTexts';

const MODES = [['mixto', CloudCog], ['nube', Cloud], ['pc', Laptop]] as const;

/** `showCode`: el código solo se enseña desde Ajustes, con la sesión iniciada. */
export function CloudPanel({ cloud, refresh, showCode = false }: { cloud: CloudStatus; refresh: () => Promise<void>; showCode?: boolean }) {
  const { language } = useLanguage();
  const texts = cloudTexts[language];
  const [chosen, setChosen] = useState<CloudMode | 'pc'>('mixto');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mode = cloud.connected ? cloud.mode ?? 'mixto' : chosen;
  const date = (value: string) => new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

  async function run(action: (bridge: DesktopBridge) => Promise<unknown> | undefined): Promise<void> {
    if (!window.escuchaDesktop || busy) return;
    setBusy(true); setError('');
    try { await action(window.escuchaDesktop); }
    catch (caught) { setError(bridgeErrorMessage(caught, texts.failed)); }
    finally { setBusy(false); await refresh(); }
  }

  function pick(next: CloudMode | 'pc'): void {
    if (!cloud.connected) setChosen(next);
    else if (next === 'pc') void run((bridge) => bridge.disconnectCloud?.());
    else if (next !== mode) void run((bridge) => bridge.setCloudMode?.(next));
  }

  const locked = busy || cloud.connecting;
  const attention = cloud.connected && !['al-dia', 'subir', 'sin-conexion'].includes(cloud.state);

  return (
    <Card>
      <div data-cloud-panel>
        <h2 className="font-display text-xl font-bold">{texts.title}</h2>
        <p className="mt-1 text-sm text-ink-soft">{texts.lead}</p>

        <fieldset disabled={locked} className="mt-5 grid gap-3 sm:grid-cols-3">
          <legend className="sr-only">{texts.title}</legend>
          {MODES.map(([key, Icon]) => {
            const text = texts.modes[key];
            return (
              <label key={key} className={`flex cursor-pointer flex-col rounded-xl border p-4 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-strong ${mode === key ? 'border-accent-strong bg-bg' : 'border-line hover:bg-bg/60'}`}>
                <span className="mb-3 flex items-center justify-between gap-2">
                  <Icon size={22} aria-hidden="true" className="text-accent-strong" />
                  <input type="radio" name="cloud-mode" value={key} checked={mode === key} onChange={() => pick(key)} className="h-5 w-5 accent-[var(--color-accent-strong)]" />
                </span>
                <span className="font-semibold leading-snug">{text.title}</span>
                <span className="mt-1.5 text-sm leading-relaxed text-ink-soft">{text.text}</span>
                {key === 'mixto' ? <span className="mt-3 self-start rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-medium text-ink">{texts.recommended}</span> : null}
              </label>
            );
          })}
        </fieldset>
        {mode === 'nube' ? <p className="mt-3 flex gap-2.5 rounded-xl border border-warning/40 bg-bg p-3 text-sm leading-relaxed text-ink"><AlertTriangle size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-warning" />{texts.cloudOnlyNote}</p> : null}

        {!cloud.connected && mode === 'pc' ? <p className="mt-5 text-sm leading-relaxed">{texts.pcOnly}</p> : null}
        {!cloud.connected && mode !== 'pc' ? (
          <div className="mt-6">
            <h3 className="font-semibold">{texts.account}</h3>
            <div className="mt-3 flex flex-wrap gap-3">
              {cloud.available.map((provider) => (
                <Button key={provider} type="button" variant="outline" disabled={locked} onClick={() => run((bridge) => bridge.connectCloud?.(provider, mode))}>
                  <Cloud size={17} aria-hidden="true" /> {texts.providers[provider]}
                </Button>
              ))}
            </div>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-soft">{texts.connectHint}</p>
          </div>
        ) : null}

        {cloud.connecting ? (
          <div role="status" className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-bg p-4 text-sm">
            <RefreshCw size={18} aria-hidden="true" className="animate-spin" /> {texts.waiting}
            <Button type="button" variant="ghost" onClick={() => { void window.escuchaDesktop?.cancelCloud?.(); }}>{texts.cancel}</Button>
          </div>
        ) : null}

        {cloud.connected && cloud.provider ? (
          <div className="mt-6 border-t border-line pt-5">
            <p className="text-sm text-ink-soft">{texts.connectedTo(texts.names[cloud.provider])}{cloud.account ? <> · <span className="break-all">{cloud.account}</span></> : null}</p>
            <div role="status" className="mt-2 flex items-start gap-2.5">
              {cloud.working ? <RefreshCw size={20} aria-hidden="true" className="mt-0.5 shrink-0 animate-spin text-accent-strong" /> : attention ? <AlertTriangle size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-warning" /> : <Check size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-success" />}
              <div>
                <p className="font-semibold">{cloud.working ? texts.working : texts.states[cloud.state]}</p>
                <p className="text-sm text-ink-soft">{cloud.savedAt ? texts.lastCopy(date(cloud.savedAt)) : texts.noCopy}</p>
                {!cloud.working && attention && cloud.message ? <p className="mt-1 text-sm">{cloud.message}</p> : null}
              </div>
            </div>
            {cloud.state === 'elegir' ? <p className="mt-3 text-sm">{texts.chooseLead}</p> : null}
            <div className="mt-4 flex flex-wrap gap-3">
              {cloud.state === 'reconectar' ? <Button type="button" disabled={locked} onClick={() => run((bridge) => bridge.reconnectCloud?.())}>{texts.reconnect}</Button> : null}
              {cloud.state === 'traer' && cloud.copies[0] ? <Button type="button" disabled={locked} onClick={() => run((bridge) => bridge.chooseCloudCopy?.(cloud.copies[0].id))}>{texts.bringNewer}</Button> : null}
              {cloud.state === 'elegir' ? (
                <>
                  <Button type="button" variant="outline" disabled={locked} onClick={() => run((bridge) => bridge.chooseCloudCopy?.('esta-pc'))}>{texts.keepLocal}</Button>
                  {cloud.copies.map((copy) => <Button key={copy.id} type="button" variant="outline" disabled={locked} onClick={() => run((bridge) => bridge.chooseCloudCopy?.(copy.id))}>{texts.bringCloud(date(copy.createdAt))}</Button>)}
                </>
              ) : null}
              {!['elegir', 'traer', 'reconectar'].includes(cloud.state) ? <Button type="button" disabled={locked || cloud.working} onClick={() => run((bridge) => bridge.syncCloud?.())}><RefreshCw size={16} aria-hidden="true" /> {texts.syncNow}</Button> : null}
              {showCode ? <Button type="button" variant="ghost" disabled={locked} onClick={() => run((bridge) => bridge.showCloudCode?.())}><KeyRound size={16} aria-hidden="true" /> {texts.showCode}</Button> : null}
            </div>
          </div>
        ) : null}

        {error ? <p role="alert" className="mt-4 rounded-xl border border-danger/30 bg-danger-soft p-3 text-sm text-ink">{error}</p> : null}
        <p className="mt-6 flex gap-3 text-xs leading-relaxed text-ink-soft"><ShieldCheck size={18} aria-hidden="true" className="shrink-0 text-accent-strong" />{texts.note}</p>
      </div>
    </Card>
  );
}
