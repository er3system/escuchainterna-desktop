import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/ui';
import { SynchronizationPanel } from '@/components/desktop/SynchronizationPanel';
import { synchronizationTexts } from '@/components/desktop/synchronizationTexts';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { requestLanguage } from '@/shared/infrastructure/i18n/requestLanguage';

/** Sincronización sin sesión iniciada: sirve para traer una consulta que ya existe en Drive. */
export default async function SincronizacionInicialPage() {
  if (!isDesktopEdition()) notFound();
  const texts = synchronizationTexts[await requestLanguage()];
  return <main className="mx-auto max-w-5xl px-6 py-10"><Link href="/" className="mb-6 inline-flex items-center gap-2 text-sm text-accent-strong"><ArrowLeft size={16} aria-hidden="true" /> {texts.back}</Link><PageHeader title={texts.pageTitle} subtitle={texts.initialSubtitle} /><SynchronizationPanel /></main>;
}
