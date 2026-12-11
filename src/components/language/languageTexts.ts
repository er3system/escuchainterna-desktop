import { translations } from '@/shared/domain/language';

interface LanguageTexts {
  /** Título del selector. Va en los dos idiomas para que lo encuentre quien quedó en el que no lee. */
  legend: string;
  hint: string;
  /** Aviso honesto mientras la traducción no cubre todo el programa (en español no hace falta). */
  partial: string | null;
}

export const languageTexts = translations<LanguageTexts>(
  {
    legend: 'Idioma · Language',
    hint: 'Se cambia al instante y se recuerda en este equipo.',
    partial: null,
  },
  {
    legend: 'Language · Idioma',
    hint: 'It changes right away and is remembered on this computer.',
    partial:
      'English is being added step by step. So far it covers the welcome tour, account creation and sign-in, the menus, the main Settings screen, Appearance, Backup and sync, and the PC guide in Help. Everything else is still in Spanish for now: the daily work screens (Today, Calendar, Patients, Payments, Library), the first-time details form, the other Settings screens, the help tutorials and all clinical content.',
  },
);
