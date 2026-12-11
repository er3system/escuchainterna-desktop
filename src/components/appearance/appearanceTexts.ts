import { translations } from '@/shared/domain/language';
import type { AppearancePalette } from './appearancePreferences';

interface PaletteTexts { name: string; description: string; simpleDescription: string }

/** Textos de «Apariencia» y del interruptor Día/Noche. Módulo puro. */
export const appearanceTexts = translations(
  {
    sectionLabel: 'Apariencia',
    pageTitle: 'Apariencia',
    pageSubtitle: 'Un espacio de trabajo a tu ritmo. Elige la luz, el color y el movimiento.',
    title: 'Hazlo tuyo',
    saved: 'Los cambios se aplican al instante y se guardan en este equipo.',
    lighting: 'Iluminación',
    modes: { light: 'Día', dark: 'Noche', system: 'Automático' },
    palette: 'Paleta de color',
    palettes: {
      bosque: { name: 'Bosque', description: 'Pino, helecho y salvia sobre papel', simpleDescription: 'Verde con toques ámbar, sobre gris neutro' },
      salvia: { name: 'Salvia', description: 'Eucalipto, oliva y arena cálida', simpleDescription: 'Verde suave con toques ámbar' },
      jardin: { name: 'Jardín', description: 'Verde hoja, menta y verde azulado', simpleDescription: 'Verde hoja con toques ámbar' },
      oceano: { name: 'Océano', description: 'Azul profundo, verde mar y perla', simpleDescription: 'Azul con toques coral' },
      lavanda: { name: 'Lavanda', description: 'Violeta, salvia y fondo mineral', simpleDescription: 'Violeta con toques turquesa' },
      terracota: { name: 'Terracota', description: 'Arcilla, oliva y tonos de arena', simpleDescription: 'Arcilla con toques azules' },
    } as Record<AppearancePalette, PaletteTexts>,
    motion: 'Movimiento suave',
    motionHint: 'Transiciones y efectos sutiles. Se respeta el movimiento reducido de Windows.',
    toDay: 'Cambiar a modo día',
    toNight: 'Cambiar a modo noche',
    dayMode: 'Modo día',
    nightMode: 'Modo noche',
  },
  {
    sectionLabel: 'Appearance',
    pageTitle: 'Appearance',
    pageSubtitle: 'A workspace at your own pace. Choose the light, the color and the motion.',
    title: 'Make it yours',
    saved: 'Changes apply right away and are saved on this computer.',
    lighting: 'Lighting',
    modes: { light: 'Day', dark: 'Night', system: 'Automatic' },
    palette: 'Color palette',
    palettes: {
      bosque: { name: 'Forest', description: 'Pine, fern and sage on paper', simpleDescription: 'Green with amber accents, on neutral gray' },
      salvia: { name: 'Sage', description: 'Eucalyptus, olive and warm sand', simpleDescription: 'Soft green with amber accents' },
      jardin: { name: 'Garden', description: 'Leaf green, mint and teal', simpleDescription: 'Leaf green with amber accents' },
      oceano: { name: 'Ocean', description: 'Deep blue, sea green and pearl', simpleDescription: 'Blue with coral accents' },
      lavanda: { name: 'Lavender', description: 'Violet, sage and a mineral background', simpleDescription: 'Violet with turquoise accents' },
      terracota: { name: 'Terracotta', description: 'Clay, olive and sand tones', simpleDescription: 'Clay with blue accents' },
    },
    motion: 'Gentle motion',
    motionHint: 'Subtle transitions and effects. The reduced motion setting of Windows is respected.',
    toDay: 'Switch to day mode',
    toNight: 'Switch to night mode',
    dayMode: 'Day mode',
    nightMode: 'Night mode',
  },
);
