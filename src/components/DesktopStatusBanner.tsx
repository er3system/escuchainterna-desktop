'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, Cloud, HardDrive } from 'lucide-react';
import { cloudTexts } from '@/components/desktop/cloudTexts';
import { useCloud } from '@/components/desktop/useCloud';
import { useLanguage } from '@/components/language/LanguageProvider';
import { navigationTexts } from '@/components/navigationTexts';

// Mismos nombres que el menú del programa de PC (navigationTexts.ts).
export function DesktopStatusBanner({ homeHref = '/inicio' }: { homeHref?: string }) {
  const { language } = useLanguage();
  const texts = navigationTexts[language].banner;
  const { cloud } = useCloud();
  const cloudName = cloud?.connected && cloud.provider ? cloudTexts[language].names[cloud.provider] : null;
  const upToDate = cloudName !== null && cloud?.state === 'al-dia';
  const hint = cloudName === null ? texts.savedHint : upToDate ? texts.savedInCloudHint(cloudName) : texts.cloudPending(cloudName);
  const Icon = upToDate ? Cloud : HardDrive;
  const parts = usePathname().split('/').filter(Boolean);
  const section = texts.sections[parts[0]] ?? texts.consultation;
  const detail = parts.length > 1 ? texts.pages[parts.at(-1)!] ?? (parts[0] === 'biblioteca' ? texts.reading : parts[0] === 'pacientes' ? texts.record : texts.detail) : null;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line pb-3 text-xs text-ink-soft">
      <nav aria-label={texts.location} className="flex items-center gap-2 text-sm"><Link href={homeHref} className="hover:text-ink">{texts.consultation}</Link><ChevronRight size={14} aria-hidden="true" />{detail ? <><Link href={`/${parts[0]}`} className="hover:text-ink">{section}</Link><ChevronRight size={14} aria-hidden="true" /><span className="font-medium text-ink" aria-current="page">{detail}</span></> : <span className="font-medium text-ink" aria-current="page">{section}</span>}</nav>
      <span className="ml-auto flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1" title={hint}><Icon size={12} aria-hidden="true" /> {upToDate ? texts.savedInCloud(cloudName) : texts.saved}</span>
    </div>
  );
}
