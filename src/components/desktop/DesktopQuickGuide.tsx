import Link from 'next/link';
import { BookOpen, Cloud, FileDown, HardDrive, Keyboard, Plug, ShieldCheck, Signpost, type LucideIcon } from 'lucide-react';
import { DEFAULT_LANGUAGE, type Language } from '@/shared/domain/language';
import { desktopGuideTexts } from './desktopGuideTexts';

type GuideId = keyof (typeof desktopGuideTexts)['es']['guides'];

const GUIDES: { id: GuideId; icon: LucideIcon; href?: string }[] = [
  { id: 'offline', icon: HardDrive },
  { id: 'backup', icon: ShieldCheck },
  { id: 'pdf', icon: FileDown },
  { id: 'otherPc', icon: Cloud, href: '/configuracion/sincronizacion' },
  { id: 'books', icon: BookOpen, href: '/biblioteca/libros' },
  { id: 'connections', icon: Plug, href: '/configuracion/integraciones' },
  { id: 'keyboard', icon: Keyboard, href: '/configuracion/apariencia' },
];

/** `tour`: ofrece volver a abrir el recorrido de bienvenida (a quien es titular de la consulta). */
export function DesktopQuickGuide({ language = DEFAULT_LANGUAGE, tour = false }: { language?: Language; tour?: boolean }) {
  const texts = desktopGuideTexts[language];
  const cards = [
    ...(tour ? [{ id: 'tour', icon: Signpost, href: '/bienvenida', ...texts.tour }] : []),
    ...GUIDES.map((guide) => ({ ...guide, ...texts.guides[guide.id] })),
  ];
  return <section aria-labelledby="pc-guide-title" className="mb-8">
    <h2 id="pc-guide-title" className="mb-4 font-display text-xl font-bold">{texts.guideTitle}</h2>
    <div className="grid gap-3 sm:grid-cols-2">{cards.map(({ id, title, icon: Icon, text, href, label }) => <article key={id} data-guide={id} className="rounded-card border border-line bg-surface p-5"><h3 className="flex items-center gap-2 text-sm font-semibold"><Icon size={17} className="text-accent-strong" aria-hidden="true" />{title}</h3><p className="mt-2 text-sm leading-relaxed text-ink-soft">{text}</p>{href && label ? <Link href={href} className="mt-3 inline-block text-sm font-semibold text-accent-strong hover:underline">{label} →</Link> : null}</article>)}
    </div>
  </section>;
}
