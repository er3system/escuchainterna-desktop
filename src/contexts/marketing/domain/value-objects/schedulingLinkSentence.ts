/**
 * Regla de los correos cuando NO hay liga pública de reservas (programa de PC: solo
 * escucha en esta máquina). La frase que ofrecía la liga se cambia por una invitación a
 * escribir; nunca sale un «agenda aquí:» sin enlace. Módulo puro: lo usan el dominio y
 * la vista previa del navegador.
 */
const SCHEDULING_LINK = '{{liga_agenda}}';
/** La frase completa que contiene la liga (hasta su punto o el fin de línea). */
const SENTENCE_WITH_LINK = /[^.!?…\n]*\{\{liga_agenda\}\}[^.!?…\n]*[.!?…]?/g;

export const WRITE_BACK_SENTENCE = 'Si quieres agendar o mover una sesión, escríbeme y buscamos un horario.';
export const SHARE_CONTACT_SENTENCE = 'Si conoces a alguien a quien le pueda servir, puedes compartirle mi contacto.';

export function mentionsSchedulingLink(text: string): boolean {
  return text.includes(SCHEDULING_LINK);
}

export function withoutSchedulingLink(text: string): string {
  if (!mentionsSchedulingLink(text)) return text;
  return text
    .replace(SENTENCE_WITH_LINK, (sentence) => {
      const lead = sentence.match(/^[^\S\n]*/)?.[0] ?? '';
      // «También puedes reagendar aquí: …» repite lo que ya dijo la frase anterior: se quita.
      if (/^\s*también\b/i.test(sentence)) return '';
      return lead + (/compart/i.test(sentence) ? SHARE_CONTACT_SENTENCE : WRITE_BACK_SENTENCE);
    })
    .replace(/[^\S\n]+\n/g, '\n');
}
