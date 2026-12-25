import type { Metadata } from 'next';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { DesktopPrivacy } from '../DesktopLegalDoc';
import { ShowcasePrivacy } from '../ShowcaseLegalDoc';

export const metadata: Metadata = {
  title: 'Aviso de privacidad — EscuchaInterna',
  description:
    'Qué datos trata la web de EscuchaInterna y dónde se guardan los de tu consulta: en tu PC y, si lo eliges, cifrados en tu Google Drive.',
  alternates: { canonical: 'https://escuchainterna.com/legal/privacidad' },
};

export default function PrivacidadPage() {
  return isDesktopEdition() ? <DesktopPrivacy /> : <ShowcasePrivacy />;
}
