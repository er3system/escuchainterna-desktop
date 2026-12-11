import type { Metadata } from 'next';
import { LoginCard } from './LoginCard';
import { loginTexts } from './loginTexts';
import { requestLanguage } from '@/shared/infrastructure/i18n/requestLanguage';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { installationHasAccounts } from '@/shared/infrastructure/auth/localAccounts';
import { readRememberedAccount } from '@/shared/infrastructure/auth/rememberedAccount';

export async function generateMetadata(): Promise<Metadata> {
  return { title: loginTexts[await requestLanguage()].pageTitle };
}
// El aviso de instalación vacía depende de la base local en cada visita.
export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const desktopEdition = isDesktopEdition();
  // Solo en el programa de PC: la web no revela si existen cuentas.
  const emptyInstallation = desktopEdition && !(await installationHasAccounts());
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4">
      <LoginCard desktopEdition={desktopEdition} emptyInstallation={emptyInstallation} rememberedEmail={await readRememberedAccount()} />
    </div>
  );
}
