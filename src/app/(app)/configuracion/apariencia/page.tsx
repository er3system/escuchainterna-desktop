import { PageHeader } from '@/components/ui';
import { AppearanceSettings } from '@/components/appearance/AppearanceSettings';
import { appearanceTexts } from '@/components/appearance/appearanceTexts';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { requestLanguage } from '@/shared/infrastructure/i18n/requestLanguage';

export default async function AparienciaPage() {
  const texts = appearanceTexts[await requestLanguage()];
  return <div className="mx-auto max-w-5xl"><PageHeader title={texts.pageTitle} subtitle={texts.pageSubtitle} /><AppearanceSettings simple={isDesktopEdition()} /></div>;
}
