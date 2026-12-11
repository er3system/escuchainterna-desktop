import { describe, expect, it } from 'vitest';
import { ExportContactList } from '@/contexts/marketing/application/export-contact-list/ExportContactList';
import type { RecipientDirectory, SegmentationRecipient } from '@/contexts/marketing/domain/repositories/RecipientDirectory';

const recipient = (overrides: Partial<SegmentationRecipient>): SegmentationRecipient => ({
  id: 'p-1',
  fullName: 'Paciente Ficticio',
  email: 'paciente@ejemplo.test',
  phone: '3000000000',
  birthDate: '1990-01-01',
  lastSessionAt: null,
  gender: 'femenino',
  archived: false,
  tags: ['VIP'],
  ...overrides,
});

const directory = (recipients: SegmentationRecipient[]): RecipientDirectory => ({
  listAll: async () => recipients,
  search: async () => recipients,
  findByIds: async () => recipients,
  listWithBirthdayOn: async () => [],
  listInactiveSince: async () => [],
  listForSegmentation: async () => recipients,
});

describe('lista de contactos para un servicio de correo externo', () => {
  it('lleva solo nombre y correo: nada más de la ficha sale de la PC', async () => {
    const list = await new ExportContactList(directory([recipient({})])).export();
    expect(list.contacts).toBe(1);
    expect(list.csv).toBe('﻿nombre,correo\r\nPaciente Ficticio,paciente@ejemplo.test');
    for (const leaked of ['3000000000', '1990', 'femenino', 'VIP', 'p-1']) expect(list.csv).not.toContain(leaked);
  });

  it('deja fuera a los archivados y a quienes no tienen correo', async () => {
    const list = await new ExportContactList(
      directory([
        recipient({ id: 'a', fullName: 'Activa Con Correo', email: ' activa@ejemplo.test ' }),
        recipient({ id: 'b', fullName: 'Archivado', archived: true }),
        recipient({ id: 'c', fullName: 'Sin Correo', email: '  ' }),
      ]),
    ).export();
    expect(list.contacts).toBe(1);
    expect(list.csv).toContain('Activa Con Correo,activa@ejemplo.test');
    expect(list.csv).not.toContain('Archivado');
    expect(list.csv).not.toContain('Sin Correo');
  });

  it('protege comas, comillas y fórmulas para que Excel no las ejecute', async () => {
    const list = await new ExportContactList(directory([recipient({ fullName: '=SUMA(A1), "Ana"' })])).export();
    expect(list.csv).toContain('"\'=SUMA(A1), ""Ana"""');
  });

  it('sin pacientes no hay filas (la pantalla no ofrece la descarga)', async () => {
    const list = await new ExportContactList(directory([])).export();
    expect(list.contacts).toBe(0);
    expect(list.csv).toBe('﻿');
  });
});
