import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { Commissioner, Rosarivo } from 'next/font/google';
import { PwaRegister } from '@/components/PwaRegister';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { AppearanceProvider } from '@/components/appearance/AppearanceProvider';
import { appearanceBootstrap, parseAppearance } from '@/components/appearance/appearancePreferences';
import { LanguageProvider } from '@/components/language/LanguageProvider';
import { requestLanguage } from '@/shared/infrastructure/i18n/requestLanguage';
import './globals.css';

// Tipografía de «Tinta y hojas»: Rosarivo para titulares (tiene un solo grosor) y
// Commissioner para todo lo que se lee o se pulsa. next/font las sirve desde el programa.
const display = Rosarivo({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-titulo',
  display: 'swap',
});

const sans = Commissioner({
  subsets: ['latin'],
  variable: '--font-texto',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'EscuchaInterna',
  description:
    'Plataforma de gestión de consulta para psicólogos: agenda, pacientes, expedientes, diagnóstico CIE-11, pagos y biblioteca.',
  applicationName: 'EscuchaInterna',
  manifest: '/manifest.webmanifest',
  // `v` cambia con el dibujo: los navegadores guardan mucho tiempo el icono de la pestaña.
  icons: {
    icon: [
      { url: '/icons/icon-192.png?v=2', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png?v=2', sizes: '512x512', type: 'image/png' },
    ],
    apple: '/icons/icon-192.png?v=2',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'EscuchaInterna',
  },
};

export const viewport: Viewport = {
  themeColor: '#2f5a44',
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Preferencias validadas desde cookies. El bootstrap resuelve el modo automático
  // en <html> antes de pintar y el proveedor sigue los cambios de Windows.
  const [jar, language] = await Promise.all([cookies(), requestLanguage()]);
  const appearance = parseAppearance(jar.get('ei-theme')?.value, jar.get('ei-palette')?.value, jar.get('ei-motion')?.value);
  return (
    <html lang={language} suppressHydrationWarning className={`${display.variable} ${sans.variable}${appearance.mode === 'dark' ? ' dark' : ''}`} data-palette={appearance.palette} data-motion={appearance.motion} data-edition={isDesktopEdition() ? 'pc' : undefined}>
      <head><script dangerouslySetInnerHTML={{ __html: appearanceBootstrap(appearance) }} /></head>
      <body className="antialiased">
        <LanguageProvider initial={language}>
          <AppearanceProvider initial={appearance}>{children}</AppearanceProvider>
        </LanguageProvider>
        {isDesktopEdition() ? null : <PwaRegister />}
      </body>
    </html>
  );
}
