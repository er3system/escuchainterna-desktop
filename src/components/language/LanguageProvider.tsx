'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { DEFAULT_LANGUAGE, languageCookie, type Language } from '@/shared/domain/language';

interface LanguageContextValue {
  language: Language;
  /** Cambia el idioma al instante, lo recuerda en este equipo y vuelve a pedir la pantalla. */
  change: (next: Language) => void;
}

// Sin proveedor (pruebas de un componente suelto) el programa se lee en español.
const LanguageContext = createContext<LanguageContextValue>({ language: DEFAULT_LANGUAGE, change: () => undefined });

export function LanguageProvider({ initial, children }: { initial: Language; children: ReactNode }) {
  const [language, setLanguage] = useState(initial);
  const router = useRouter();

  function change(next: Language): void {
    if (next === language) return;
    document.cookie = languageCookie(next);
    // Los lectores de pantalla pronuncian según este atributo; la barra de la ventana lo observa.
    document.documentElement.lang = next;
    setLanguage(next);
    router.refresh();
  }

  return <LanguageContext.Provider value={{ language, change }}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
