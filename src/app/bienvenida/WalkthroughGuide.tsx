'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, CircleAlert, Cloud, ExternalLink, FolderOpen, FolderPlus, HardDrive, KeyRound, Laptop, LockKeyhole, MousePointerClick, RefreshCw, Save, ShieldCheck, Usb } from 'lucide-react';
import { LogoMark, Wordmark } from '@/components/Logo';
import { LanguageChoice } from '@/components/language/LanguageChoice';
import { useLanguage } from '@/components/language/LanguageProvider';
import { bridgeErrorMessage, type DesktopBridge, type SynchronizationStatus } from '@/components/desktop/desktopBridge';
import { CloudPanel } from '@/components/desktop/CloudPanel';
import { cloudTexts } from '@/components/desktop/cloudTexts';
import { offersCloud, useCloud } from '@/components/desktop/useCloud';
import { finishWalkthroughAction, skipWalkthroughAction } from './actions';
import { GOOGLE_DRIVE_DOWNLOAD_URL, walkthroughTexts } from './walkthroughTexts';
import {
  WALKTHROUGH_STEPS,
  WALKTHROUGH_STEP_COOKIE,
  backupState,
  driveState,
  parseWalkthroughStep,
  proposedBackupFolder,
  savedCopyDate,
  stepAfter,
  stepBefore,
  type WalkthroughStep,
} from './walkthroughSteps';

// Botones grandes: 48 px de alto como mínimo y texto de 16 px.
const BUTTON = 'ei-button inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-6 text-base disabled:cursor-not-allowed disabled:opacity-60';
// Sin `hover:bg-primary-dark`: de noche ese tono es más claro y el texto blanco baja de 4,5:1.
// Al pasar el ratón el botón ya se eleva (`.ei-button:hover`).
const PRIMARY = `${BUTTON} bg-primary font-semibold text-white`;
const SECONDARY = `${BUTTON} border border-line bg-surface font-medium text-ink hover:bg-bg`;
const QUIET = 'inline-flex min-h-11 items-center rounded-lg px-2 text-base font-medium text-ink-soft underline decoration-line underline-offset-4 hover:text-ink';

function readStepCookie(): string | null {
  return new RegExp(`(?:^|;\\s*)${WALKTHROUGH_STEP_COOKIE}=([a-z]+)`).exec(document.cookie)?.[1] ?? null;
}
function writeStepCookie(step: WalkthroughStep | null): void {
  document.cookie = step ? `${WALKTHROUGH_STEP_COOKIE}=${step}; path=/; samesite=lax` : `${WALKTHROUGH_STEP_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

/** Aviso con icono: el color acompaña, el texto es el que informa. */
function Notice({ tone, icon, title, children, live = false }: { tone: 'ok' | 'info' | 'warn'; icon: ReactNode; title?: string; children?: ReactNode; live?: boolean }) {
  const tones = { ok: 'border-success/40 bg-success-soft', info: 'border-line bg-bg', warn: 'border-warning/50 bg-warning-soft' };
  return (
    <div role={live ? 'status' : undefined} className={`flex gap-3 rounded-xl border p-4 text-base leading-relaxed text-ink ${tones[tone]}`}>
      <span className="mt-0.5 shrink-0" aria-hidden="true">{icon}</span>
      <div className="min-w-0 break-words">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children}
      </div>
    </div>
  );
}

/** Pasos numerados cortos para lo que la persona hace fuera del programa. */
function NumberedSteps({ title, steps }: { title: string; steps: readonly string[] }) {
  return (
    <div>
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      <ol className="space-y-3">
        {steps.map((text, index) => (
          <li key={text} className="flex gap-3 text-base leading-relaxed">
            <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">{index + 1}</span>
            <span><span className="sr-only">{index + 1}. </span>{text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function WalkthroughGuide({ consultationConfigured }: { consultationConfigured: boolean }) {
  const { language } = useLanguage();
  const t = walkthroughTexts[language];
  const [step, setStep] = useState<WalkthroughStep>('idioma');
  const [available, setAvailable] = useState<boolean | null>(null);
  const [folders, setFolders] = useState<string[] | null>(null);
  const [status, setStatus] = useState<SynchronizationStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [canOpenFolder, setCanOpenFolder] = useState(false);
  const { cloud, refresh: refreshCloud } = useCloud();
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  const refresh = useCallback(async (): Promise<void> => {
    const bridge = window.escuchaDesktop;
    if (!bridge) return;
    try { setStatus(await bridge.synchronizationStatus()); } catch { /* El paso lo dice con sus propias palabras. */ }
    try { setFolders(bridge.driveStatus ? (await bridge.driveStatus()).folders : []); } catch { setFolders([]); }
  }, []);

  useEffect(() => {
    // Tras guardar la copia el programa recarga la página: se retoma donde iba.
    const resumed = parseWalkthroughStep(readStepCookie());
    if (resumed) { writeStepCookie(null); moved.current = true; setStep(resumed); }
    setAvailable(Boolean(window.escuchaDesktop?.synchronizationStatus));
    setCanOpenFolder(Boolean(window.escuchaDesktop?.openSynchronizationFolder));
    void refresh();
  }, [refresh]);

  // Al cambiar de paso el foco va al título: el teclado y el lector de pantalla siguen el recorrido.
  useEffect(() => {
    if (!moved.current) return;
    heading.current?.focus();
    window.scrollTo({ top: 0 });
  }, [step]);

  function go(next: WalkthroughStep): void {
    moved.current = true;
    setError('');
    setStep(next);
  }

  async function run(action: (bridge: DesktopBridge) => Promise<SynchronizationStatus | void>): Promise<void> {
    const bridge = window.escuchaDesktop;
    if (!bridge || busy) return;
    setBusy(true);
    setError('');
    try {
      const next = await action(bridge);
      if (next) setStatus(next);
    } catch (caught) {
      setError(bridgeErrorMessage(caught, t.genericError));
    } finally {
      setBusy(false);
    }
  }

  async function saveFirstCopy(): Promise<void> {
    // Si el programa recarga la página al terminar, la cookie devuelve a este paso.
    writeStepCookie('copia');
    await run((bridge) => bridge.publishSynchronization());
    writeStepCookie(null);
  }

  const index = WALKTHROUGH_STEPS.indexOf(step);
  const drive = driveState(folders);
  const proposed = proposedBackupFolder(folders);
  const inCloud = Boolean(cloud?.connected && cloud.savedAt);
  const backup = inCloud ? 'copia-guardada' : backupState(status);
  const cloudOffered = offersCloud(cloud);
  const savedAt = savedCopyDate(status);
  const formatDate = (value: string) => new Intl.DateTimeFormat(language, { dateStyle: 'long', timeStyle: 'short' }).format(new Date(value));
  const stepName = (key: WalkthroughStep) => (key === 'drive' && cloudOffered ? t.nube.stepName : t.stepNames[key]);
  const outside = available === false ? <Notice tone="warn" icon={<Laptop size={22} />}>{t.outsideProgram}</Notice> : null;

  return (
    <main id="recorrido" className="mx-auto max-w-3xl px-5 py-8 text-ink sm:py-10">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-display text-xl font-bold tracking-tight">
          <LogoMark size={30} /> <span><Wordmark /></span>
        </p>
        <p className="text-base font-medium text-ink-soft">{t.progress(index + 1, WALKTHROUGH_STEPS.length)}</p>
      </header>

      <nav aria-label={t.progressLabel} className="mb-6">
        <ol className="grid grid-cols-6 gap-2">
          {WALKTHROUGH_STEPS.map((key, position) => {
            const done = position < index;
            const current = position === index;
            return (
              <li key={key} aria-current={current ? 'step' : undefined} className="min-w-0">
                {/* El acento fuerte se distingue del fondo (3:1) en las cuatro paletas, de día y de noche. */}
                <span className={`block h-2 rounded-full ${done || current ? 'bg-accent-strong' : 'bg-line'}`} />
                <span className={`mt-2 hidden break-words text-sm leading-snug sm:block ${current ? 'font-semibold text-ink' : 'text-ink-soft'}`}>
                  {done ? <Check size={14} aria-hidden="true" className="mr-1 inline text-accent-strong" /> : null}
                  {stepName(key)}
                </span>
                <span className="sr-only sm:hidden">{stepName(key)}</span>
              </li>
            );
          })}
        </ol>
      </nav>

      <section aria-labelledby="walkthrough-title" className="rounded-card border border-line bg-surface p-6 shadow-card sm:p-9">
        <h1 id="walkthrough-title" ref={heading} tabIndex={-1} className="font-display text-3xl font-bold leading-tight tracking-tight outline-none sm:text-4xl">
          {step === 'drive' && cloudOffered ? t.nube.title : t[step].title}
        </h1>

        <div className="mt-5 space-y-6 text-base leading-relaxed">
          {step === 'idioma' ? (
            <>
              <p className="text-lg text-ink-soft">{t.idioma.lead}</p>
              <LanguageChoice large />
              <ul className="space-y-2">
                {(cloudOffered ? t.nube.points : t.idioma.points).map((point) => (
                  <li key={point} className="flex gap-3"><Check size={20} aria-hidden="true" className="mt-1 shrink-0 text-accent-strong" />{point}</li>
                ))}
              </ul>
            </>
          ) : null}

          {step === 'motivo' ? (
            <>
              <p className="text-lg text-ink-soft">{t.motivo.lead}</p>
              <ul className="grid gap-3 sm:grid-cols-3">
                {t.motivo.risks.map((risk) => (
                  <li key={risk.title} className="rounded-xl border border-line bg-bg p-4">
                    <p className="font-semibold">{risk.title}</p>
                    <p className="mt-1 text-ink-soft">{risk.text}</p>
                  </li>
                ))}
              </ul>
              <p className="font-medium">{t.motivo.conclusion}</p>
              <div>
                <h2 className="mb-3 text-lg font-semibold">{t.motivo.howTitle}</h2>
                <ul className="space-y-4">
                  {(cloudOffered ? t.nube.how : t.motivo.how).map((item, position) => {
                    const Icon = [LockKeyhole, Cloud, MousePointerClick][position] ?? ShieldCheck;
                    return (
                      <li key={item.title} className="flex gap-4">
                        <span className="ei-icon-tile" aria-hidden="true"><Icon size={20} /></span>
                        <span><span className="block font-semibold">{item.title}</span><span className="text-ink-soft">{item.text}</span></span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </>
          ) : null}

          {step === 'drive' ? (
            <>
              {cloudOffered && cloud ? <CloudPanel cloud={cloud} refresh={refreshCloud} /> : <p className="text-lg text-ink-soft">{t.drive.lead}</p>}
              {cloudOffered ? (inCloud ? null : (
                <details>
                  <summary className="cursor-pointer font-semibold">{cloudTexts[language].folderTitle}</summary>
                  <p className="mt-3 text-ink-soft">{t.nube.folder}</p>
                  <button type="button" className={`${SECONDARY} mt-4`} disabled={busy} onClick={() => go('carpeta')}><FolderOpen size={18} aria-hidden="true" /> {t.nube.useFolder}</button>
                </details>
              )) : (
                <>
              {outside}
              {available && drive === 'comprobando' ? <Notice live tone="info" icon={<RefreshCw size={22} />}>{t.drive.checking}</Notice> : null}
              {available && drive === 'encontrado' ? (
                <Notice live tone="ok" icon={<Check size={22} className="text-success" />} title={t.drive.found(folders?.[0] ?? '')}>
                  <p>{t.drive.foundNext}</p>
                </Notice>
              ) : null}
              {available && drive === 'varias-cuentas' ? <Notice live tone="info" icon={<HardDrive size={22} />}>{t.drive.several}</Notice> : null}
              {available && drive === 'no-encontrado' ? <Notice live tone="warn" icon={<CircleAlert size={22} className="text-warning" />} title={t.drive.missing} /> : null}
              {drive !== 'encontrado' && drive !== 'varias-cuentas' ? (
                <>
                  <NumberedSteps title={t.drive.stepsTitle} steps={t.drive.steps} />
                  <div className="flex flex-wrap items-center gap-3">
                    <a href={GOOGLE_DRIVE_DOWNLOAD_URL} target="_blank" rel="noreferrer" className={SECONDARY}>
                      <ExternalLink size={18} aria-hidden="true" /> {t.drive.download}
                      <span className="sr-only"> ({t.drive.downloadHint})</span>
                    </a>
                    {available ? (
                      <button type="button" className={SECONDARY} disabled={busy} onClick={() => run(() => refresh())}>
                        <RefreshCw size={18} aria-hidden="true" /> {t.drive.recheck}
                      </button>
                    ) : null}
                  </div>
                  <Notice tone="info" icon={<Usb size={22} />} title={t.drive.otherTitle}><p>{t.drive.other}</p></Notice>
                </>
              ) : null}
                </>
              )}
            </>
          ) : null}

          {step === 'carpeta' ? (
            <>
              <p className="text-lg text-ink-soft">{t.carpeta.lead}</p>
              {outside}
              {backup === 'sin-carpeta' ? (
                <>
                  <Notice tone="info" icon={<KeyRound size={22} className="text-accent-strong" />} title={t.carpeta.passwordTitle}>
                    <ul className="mt-2 list-disc space-y-1 pl-5">
                      {t.carpeta.password.map((line) => <li key={line}>{line}</li>)}
                    </ul>
                  </Notice>
                  {proposed ? (
                    <div className="space-y-3">
                      <p id="create-folder-hint" className="text-ink-soft">{t.carpeta.createInDriveHint(proposed)}</p>
                      <div className="flex flex-wrap gap-3">
                        <button type="button" className={PRIMARY} aria-describedby="create-folder-hint" disabled={!available || busy} onClick={() => run((bridge) => (bridge.connectDriveSynchronization ?? bridge.connectSynchronization)())}>
                          <FolderPlus size={20} aria-hidden="true" /> {busy ? t.working : t.carpeta.createInDrive}
                        </button>
                        <button type="button" className={SECONDARY} disabled={!available || busy} onClick={() => run((bridge) => bridge.connectSynchronization())}>
                          <FolderOpen size={18} aria-hidden="true" /> {t.carpeta.chooseOther}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <NumberedSteps title={t.carpeta.chooseStepsTitle} steps={t.carpeta.chooseSteps} />
                      <button type="button" className={PRIMARY} disabled={!available || busy} onClick={() => run((bridge) => bridge.connectSynchronization())}>
                        <FolderOpen size={20} aria-hidden="true" /> {busy ? t.working : t.carpeta.choose}
                      </button>
                    </>
                  )}
                </>
              ) : (
                <>
                  <Notice live tone="ok" icon={<Check size={22} className="text-success" />} title={t.carpeta.connected(status?.folder ?? '')}>
                    <p>{t.carpeta.connectedNext}</p>
                  </Notice>
                  <Notice tone="info" icon={<Cloud size={22} />} title={t.carpeta.offlineTitle}>
                    <p>{t.carpeta.offline}</p>
                    <div className="mt-3 flex flex-wrap gap-3">
                      {canOpenFolder ? (
                        <button type="button" className={SECONDARY} disabled={busy} onClick={() => run((bridge) => bridge.openSynchronizationFolder?.() ?? Promise.resolve())}>
                          <FolderOpen size={18} aria-hidden="true" /> {t.carpeta.openFolder}
                        </button>
                      ) : null}
                      <button type="button" className={SECONDARY} disabled={busy} onClick={() => run((bridge) => bridge.connectSynchronization())}>
                        {t.carpeta.change}
                      </button>
                    </div>
                  </Notice>
                </>
              )}
            </>
          ) : null}

          {step === 'copia' ? (
            <>
              {backup !== 'copia-guardada' ? <p className="text-lg text-ink-soft">{t.copia.lead}</p> : null}
              {outside}
              {available && backup === 'sin-carpeta' ? <Notice live tone="warn" icon={<CircleAlert size={22} className="text-warning" />}>{t.copia.noFolder}</Notice> : null}
              {backup === 'sin-copia' ? (
                <>
                  <NumberedSteps title={t.copia.whatHappensTitle} steps={t.copia.whatHappens} />
                  <button type="button" className={PRIMARY} disabled={busy} onClick={saveFirstCopy}>
                    <Save size={20} aria-hidden="true" /> {busy ? t.working : t.copia.save}
                  </button>
                </>
              ) : null}
              {backup === 'copia-de-otra-pc' ? (
                <Notice live tone="warn" icon={<CircleAlert size={22} className="text-warning" />} title={t.copia.foreignTitle}>
                  <p>{t.copia.foreign}</p>
                  <Link href="/configuracion/sincronizacion" className={`${SECONDARY} mt-3`}>{t.copia.openSync}</Link>
                </Notice>
              ) : null}
              {backup === 'copia-guardada' ? (
                <>
                  <Notice live tone="ok" icon={<ShieldCheck size={26} className="text-success" />} title={t.copia.savedTitle}>
                    {savedAt ? <p data-saved-copy>{t.copia.savedAt(formatDate(savedAt))}</p> : null}
                    <p className="break-all">{t.copia.savedIn(status?.folder ?? '')}</p>
                  </Notice>
                  <Notice tone="info" icon={<Cloud size={22} />} title={t.copia.uploadTitle}>
                    <p>{t.copia.upload}</p>
                    <p className="mt-2 text-ink-soft">{t.copia.uploadOther}</p>
                  </Notice>
                </>
              ) : null}
            </>
          ) : null}

          {step === 'cierre' ? (
            <>
              {backup === 'copia-guardada' ? (
                <Notice tone="ok" icon={<ShieldCheck size={24} className="text-success" />} title={t.cierre.protectedLead} />
              ) : (
                <Notice tone="warn" icon={<CircleAlert size={22} className="text-warning" />} title={t.cierre.unprotectedLead}><p>{t.cierre.unprotectedHint}</p></Notice>
              )}
              {backup === 'copia-guardada' ? (
                <div>
                  <h2 className="mb-2 text-lg font-semibold">{t.cierre.keepTitle}</h2>
                  <p>{inCloud ? t.nube.keep : t.cierre.keep}</p>
                </div>
              ) : null}
              {consultationConfigured ? <p>{t.cierre.nextConfigured[0]}</p> : <NumberedSteps title={t.cierre.nextTitle} steps={t.cierre.nextNew} />}
            </>
          ) : null}
        </div>

        {error ? <p role="alert" className="mt-6 rounded-xl border border-danger/40 bg-danger-soft p-4 text-base text-ink">{error}</p> : null}

        <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-line pt-6">
          {index > 0 ? (
            <button type="button" className={SECONDARY} disabled={busy} onClick={() => go(step === 'cierre' && inCloud ? 'drive' : stepBefore(step))}>
              <ArrowLeft size={18} aria-hidden="true" /> {t.back}
            </button>
          ) : null}
          {step === 'cierre' ? (
            <form action={finishWalkthroughAction} className="ml-auto">
              <button type="submit" className={PRIMARY}>
                {consultationConfigured ? t.cierre.finishConfigured : t.cierre.finishNew} <ArrowRight size={18} aria-hidden="true" />
              </button>
            </form>
          ) : (
            <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
              {(step === 'carpeta' || step === 'copia' || (step === 'drive' && cloudOffered)) && backup !== 'copia-guardada' ? (
                <button type="button" className={QUIET} disabled={busy} onClick={() => go('cierre')}>{t.later}</button>
              ) : null}
              {step === 'idioma' || step === 'motivo' || (step === 'drive' && (!cloudOffered || inCloud)) || (step === 'carpeta' && backup !== 'sin-carpeta') || (step === 'copia' && backup === 'copia-guardada') ? (
                <button type="button" className={PRIMARY} disabled={busy} onClick={() => go(step === 'drive' && inCloud ? 'cierre' : stepAfter(step))}>
                  {step === 'idioma' ? t.idioma.start : step === 'drive' && available && drive === 'no-encontrado' && !cloudOffered ? t.drive.continueWithout : t.next}
                  <ArrowRight size={18} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          )}
        </div>
      </section>

      {step !== 'cierre' ? (
        <form action={skipWalkthroughAction} className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <button type="submit" className={QUIET}>{t.skip}</button>
          <span className="text-sm text-ink-soft">{t.skipHint}</span>
        </form>
      ) : null}
    </main>
  );
}
