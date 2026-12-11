import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { SynchronizationPanel } from '@/components/desktop/SynchronizationPanel';
import { synchronizationTexts } from '@/components/desktop/synchronizationTexts';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { requestLanguage } from '@/shared/infrastructure/i18n/requestLanguage';

export default async function SincronizacionPage() {
  if (!isDesktopEdition()) notFound();
  const texts = synchronizationTexts[await requestLanguage()];
  return <div className="mx-auto max-w-5xl"><PageHeader title={texts.pageTitle} subtitle={texts.settingsSubtitle} /><SynchronizationPanel tour /></div>;
}
