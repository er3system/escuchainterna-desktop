import { describe, expect, it } from 'vitest';
import { MessageTemplate } from '@/contexts/marketing/domain/value-objects/MessageTemplate';
import { MESSAGE_TEMPLATE_CATALOG, renderTemplateContent } from '@/contexts/marketing/domain/value-objects/messageTemplateCatalog';
import {
  SHARE_CONTACT_SENTENCE,
  WRITE_BACK_SENTENCE,
  mentionsSchedulingLink,
  withoutSchedulingLink,
} from '@/contexts/marketing/domain/value-objects/schedulingLinkSentence';

// Programa de PC: no hay página pública de reservas, así que ningún correo puede prometer una liga.
describe('correos sin liga de reservas', () => {
  const withLink = MESSAGE_TEMPLATE_CATALOG.filter((template) => mentionsSchedulingLink(template.body));

  it('el catálogo tiene plantillas que ofrecen la liga (si no, esta regla sobra)', () => {
    expect(withLink.length).toBeGreaterThanOrEqual(8);
  });

  it.each(withLink.map((template) => [template.key, template.body] as const))(
    'la plantilla «%s» queda sin liga y sin frases colgando',
    (_key, body) => {
      const text = withoutSchedulingLink(body);
      expect(text).not.toContain('{{liga_agenda}}');
      expect(text).not.toMatch(/(aquí|agendar|estoy|para ti):\s*$/m);
      expect(text).not.toMatch(/[^\S\n]$/m);
      expect(text.includes(WRITE_BACK_SENTENCE) || text.includes(SHARE_CONTACT_SENTENCE) || text.includes('escríbeme')).toBe(true);
      // Lo demás del correo no se toca: saludo y firma siguen ahí.
      expect(text.split('\n')[0]).toBe(body.split('\n')[0]);
      expect(text.trimEnd().endsWith('{{profesional}}')).toBe(body.trimEnd().endsWith('{{profesional}}'));
    },
  );

  it('cambia la frase de la liga por una invitación a escribir', () => {
    expect(withoutSchedulingLink('Hola. Si te gustaría retomar, aquí te dejo mi liga para agendar: {{liga_agenda}}\n\nUn abrazo')).toBe(
      `Hola. ${WRITE_BACK_SENTENCE}\n\nUn abrazo`,
    );
  });

  it('si la frase invitaba a compartir la liga, invita a compartir el contacto', () => {
    expect(withoutSchedulingLink('Si conoces a alguien, puedes compartirle mi liga: {{liga_agenda}}')).toBe(SHARE_CONTACT_SENTENCE);
  });

  it('quita el «También puedes… aquí» que repetía la frase anterior', () => {
    expect(withoutSchedulingLink('Escríbeme y buscamos un nuevo horario. También puedes reagendar directamente aquí: {{liga_agenda}}\n\nGracias')).toBe(
      'Escríbeme y buscamos un nuevo horario.\n\nGracias',
    );
  });

  it('sustituye la frase entera aunque la liga vaya a mitad de frase', () => {
    expect(withoutSchedulingLink('Listo. Agenda en {{liga_agenda}} cuando quieras. Saludos.')).toBe(`Listo. ${WRITE_BACK_SENTENCE} Saludos.`);
  });

  it('no toca un texto que no menciona la liga', () => {
    const text = 'Hola {{nombre}},\n\nFeliz cumpleaños.\n\n{{profesional}}';
    expect(withoutSchedulingLink(text)).toBe(text);
  });

  it('al enviar: sin liga se reescribe; con liga se conserva el enlace', () => {
    const template = new MessageTemplate('Hola {{nombre}}. Agenda aquí: {{liga_agenda}}\n\n{{profesional}}');
    expect(template.render({ nombre: 'Ana', profesional: 'Psic. Luz', ligaAgenda: '' })).toBe(`Hola Ana. ${WRITE_BACK_SENTENCE}\n\nPsic. Luz`);
    expect(template.render({ nombre: 'Ana', profesional: 'Psic. Luz', ligaAgenda: 'https://ejemplo.test/reservar/luz' })).toBe(
      'Hola Ana. Agenda aquí: https://ejemplo.test/reservar/luz\n\nPsic. Luz',
    );
  });

  it('las plantillas personalizadas de las automatizaciones siguen la misma regla', () => {
    const content = 'Hola {{nombre}}. Agenda aquí: {{liga_agenda}}';
    expect(renderTemplateContent(content, { nombre: 'Ana', profesional: 'Luz', liga_agenda: '' })).toBe(`Hola Ana. ${WRITE_BACK_SENTENCE}`);
    expect(renderTemplateContent(content, { nombre: 'Ana', profesional: 'Luz', liga_agenda: 'https://ejemplo.test/r' })).toBe('Hola Ana. Agenda aquí: https://ejemplo.test/r');
    // Sin la variable (plantillas de citas): no aplica la regla.
    expect(renderTemplateContent('Hola {{nombre}}', { nombre: 'Ana' })).toBe('Hola Ana');
  });
});
