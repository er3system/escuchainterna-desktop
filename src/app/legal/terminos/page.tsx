import type { Metadata } from 'next';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { DesktopTerms } from '../DesktopLegalDoc';
import { ShowcaseTerms } from '../ShowcaseLegalDoc';

export const metadata: Metadata = {
  title: 'Condiciones de uso — EscuchaInterna',
  description:
    'Condiciones de uso de EscuchaInterna, el programa gratuito y de código abierto para organizar tu consulta en Windows.',
  alternates: { canonical: 'https://escuchainterna.com/legal/terminos' },
};

export default function TerminosPage() {
  return isDesktopEdition() ? <DesktopTerms /> : <ShowcaseTerms />;
}
