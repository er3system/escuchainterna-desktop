'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Cloud, Download, Upload, FolderSync, RefreshCw, ShieldCheck, AlertTriangle, Unplug } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { useLanguage } from '@/components/language/LanguageProvider';
import { bridgeErrorMessage, type DesktopBridge, type SynchronizationStatus } from './desktopBridge';
import { synchronizationTexts } from './synchronizationTexts';
import { cloudTexts } from './cloudTexts';
import { CloudPanel } from './CloudPanel';
import { offersCloud, useCloud } from './useCloud';

/** `tour`: enlaza el recorrido de bienvenida (solo donde ya hay sesión iniciada). */
export function SynchronizationPanel({ tour = false }: { tour?: boolean }) {
  const { language } = useLanguage();
  const { cloud, refresh } = useCloud();
  if (!cloud || !offersCloud(cloud)) return <FolderSynchronizationPanel tour={tour} />;
  return (
    <div className="space-y-5">
      <CloudPanel cloud={cloud} refresh={refresh} showCode={tour} />
      <details className="rounded-card border border-line bg-surface p-5">
        <summary className="cursor-pointer font-semibold">{cloudTexts[language].folderTitle}</summary>
        <div className="mt-5"><FolderSynchronizationPanel tour={tour} /></div>
      </details>
    </div>
  );
}

/** Copia manual en una carpeta: Google Drive para escritorio, una memoria USB u otra nube. */
function FolderSynchronizationPanel({ tour = false }: { tour?: boolean }) {
  const { language } = useLanguage();
  const texts = synchronizationTexts[language];
  const [available, setAvailable] = useState<boolean | null>(null);
  const [status, setStatus] = useState<SynchronizationStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState('');
  const [driveFolders, setDriveFolders] = useState<string[] | null>(null);

  function apply(next: SynchronizationStatus) {
    setStatus(next);
    setSelected(previous => next.revisions.some(revision => revision.id === previous) ? previous : next.revisions[0]?.id ?? '');
  }

  useEffect(() => {
    let mounted = true;
    const bridge = window.escuchaDesktop;
    setAvailable(Boolean(bridge));
    if (bridge) bridge.synchronizationStatus().then(next => { if (mounted) apply(next); }).catch(() => { if (mounted) setError(synchronizationTexts[language].readError); });
    if (bridge?.driveStatus) bridge.driveStatus().then(next => { if (mounted) setDriveFolders(next.folders); }).catch(() => { if (mounted) setDriveFolders([]); });
    return () => { mounted = false; };
    // Solo al abrir la pantalla: cambiar de idioma no vuelve a leer la carpeta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(action: (bridge: DesktopBridge) => Promise<SynchronizationStatus>) {
    if (!window.escuchaDesktop || busy) return;
    setBusy(true); setError('');
    try { apply(await action(window.escuchaDesktop)); if (window.escuchaDesktop.driveStatus) setDriveFolders((await window.escuchaDesktop.driveStatus()).folders); }
    catch (caught) { setError(bridgeErrorMessage(caught, texts.failed)); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex items-start gap-4"><span className="ei-icon-tile"><Cloud size={22} aria-hidden="true" /></span><div><h2 className="font-display text-xl font-bold">{texts.title}</h2><p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft">{texts.lead}</p></div></div>
        <ol className="mt-6 grid gap-4 text-sm sm:grid-cols-3">
          {texts.steps.map((text, index) => <li key={text} className="rounded-xl border border-line bg-bg/60 p-4"><span aria-hidden="true" className="mb-3 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">{index + 1}</span><p className="text-xs leading-relaxed text-ink-soft">{text}</p></li>)}
        </ol>
        {tour ? <Link href="/bienvenida" className="mt-5 inline-block text-sm font-semibold text-accent-strong hover:underline">{texts.tour} →</Link> : null}
      </Card>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 font-semibold"><FolderSync size={18} aria-hidden="true" /> {texts.folderTitle}</h2>{status?.connected ? <span className="rounded-full bg-success-soft px-3 py-1 text-xs font-medium text-ink">{texts.configured}</span> : null}</div>
        {available && !status?.connected ? <div className="mb-4 rounded-xl border border-line bg-bg p-4 text-sm"><h3 className="font-semibold">{texts.prepareTitle}</h3><p className="mt-2 text-ink-soft">{driveFolders?.length ? texts.prepareFound : texts.prepareMissing}</p><a href="https://www.google.com/drive/download/" target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-medium text-accent-strong underline">{texts.download}</a><h3 className="mt-4 font-semibold">{texts.connectTitle}</h3><p className="mt-2 text-ink-soft">{texts.connectText}</p><h3 className="mt-4 font-semibold">{texts.publishTitle}</h3><p className="mt-2 text-ink-soft">{texts.publishText}</p></div> : null}
        {available === false ? <p className="rounded-xl bg-warning-soft p-4 text-sm text-ink">{texts.outsideProgram}</p> : null}
        {available === null ? <p className="text-sm text-ink-soft">{texts.checking}</p> : null}
        {status?.folder ? <p className="mb-4 break-all rounded-xl border border-line bg-bg p-3 font-mono text-xs text-ink-soft">{status.folder}</p> : <p className="mb-4 text-sm text-ink-soft">{texts.noFolder}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={!available || busy} onClick={() => run(bridge => bridge.connectSynchronization())}><FolderSync size={16} aria-hidden="true" /> {status?.connected ? texts.reconnect : texts.connect}</Button>
          <Button type="button" variant="outline" disabled={!available || busy} onClick={() => run(bridge => bridge.synchronizationStatus())}><RefreshCw size={16} aria-hidden="true" className={busy ? 'animate-spin' : ''} /> {texts.refresh}</Button>
          {status?.connected ? <Button type="button" variant="ghost" disabled={busy} onClick={() => run(bridge => bridge.disconnectSynchronization())}><Unplug size={15} aria-hidden="true" /> {texts.disconnect}</Button> : null}
        </div>
        {error ? <p role="alert" className="mt-4 rounded-xl border border-danger/30 bg-danger-soft p-3 text-sm text-ink">{error}</p> : null}
      </Card>

      {status?.connected ? <Card>
        <h2 className="mb-4 font-semibold">{texts.continueTitle}</h2>
        {status.conflict ? <div role="alert" className="mb-4 flex gap-3 rounded-xl bg-warning-soft p-4 text-sm text-ink"><AlertTriangle size={20} aria-hidden="true" className="shrink-0 text-warning" /><p>{texts.conflict}</p></div> : status.pending ? <p className="mb-4 text-sm text-ink-soft">{texts.pending}</p> : <p className="mb-4 text-sm text-ink-soft">{texts.canPublish}</p>}
        {status.revisions.length ? <fieldset className="mb-5"><legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-soft">{texts.versions}</legend><div className="space-y-2">{status.revisions.map((revision, index) => <label key={revision.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3"><input type="radio" name="sync-version" value={revision.id} checked={selected === revision.id} onChange={() => setSelected(revision.id)} disabled={busy} /><span className="text-sm"><strong>{texts.version(index + 1)}</strong> · {new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(revision.createdAt))}<span className="mt-1 block text-xs text-ink-soft">{revision.thisDevice ? texts.fromThisPc : texts.fromOtherPc}{revision.id === status.base ? texts.alreadyReceived : ''}</span></span></label>)}</div></fieldset> : null}
        <div className="flex flex-wrap gap-3">
          <Button type="button" disabled={busy || status.conflict || status.pending} onClick={() => run(bridge => bridge.publishSynchronization())}><Upload size={16} aria-hidden="true" /> {texts.publish}</Button>
          <Button type="button" variant="outline" disabled={busy || !selected || (!status.pending && !status.conflict)} onClick={() => run(bridge => bridge.receiveSynchronization(selected))}><Download size={16} aria-hidden="true" /> {texts.receive}</Button>
        </div>
      </Card> : null}

      <div className="flex gap-3 rounded-xl border border-line p-4 text-xs leading-relaxed text-ink-soft"><ShieldCheck size={19} aria-hidden="true" className="shrink-0 text-accent-strong" /><p>{texts.note}</p></div>
    </div>
  );
}
