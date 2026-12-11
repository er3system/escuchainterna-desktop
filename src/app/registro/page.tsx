import type { Metadata } from 'next';
import { RegisterCard } from './RegisterCard';
import { registerTexts } from './registerTexts';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { requestLanguage } from '@/shared/infrastructure/i18n/requestLanguage';

export async function generateMetadata(): Promise<Metadata> {
  return { title: registerTexts[await requestLanguage()].pageTitle };
}

export default async function RegistroPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  // Programa de referidos (v3 §11): /registro?ref=CODIGO viaja oculto en el
  // formulario; un código inválido jamás bloquea el registro.
  const { ref } = await searchParams;
  const referralCode = (ref ?? '').trim().toUpperCase();

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-10">
      <RegisterCard referralCode={isDesktopEdition() ? '' : referralCode} desktopEdition={isDesktopEdition()} />
    </div>
  );
}
