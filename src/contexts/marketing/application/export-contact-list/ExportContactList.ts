import Papa from 'papaparse';
import { RecipientDirectory } from '../../domain/repositories/RecipientDirectory';

export interface ContactList {
  /** CSV UTF-8 con BOM (Excel reconoce acentos). Columnas: nombre, correo. */
  csv: string;
  contacts: number;
}

/**
 * Lista de contactos para un servicio de correo externo: SOLO nombre y correo de los
 * pacientes activos que tienen correo. A diferencia de la exportación de Pacientes, no
 * lleva motivo de consulta, notas, teléfonos ni ningún otro dato de la ficha.
 */
export class ExportContactList {
  public constructor(private readonly recipients: RecipientDirectory) {}

  public async export(): Promise<ContactList> {
    const rows = (await this.recipients.listForSegmentation())
      .filter((recipient) => !recipient.archived && recipient.email.trim() !== '')
      .map((recipient) => ({ nombre: recipient.fullName, correo: recipient.email.trim() }));
    const csv =
      rows.length === 0
        ? '' // PapaParse 5.7 escribiría la cabecera sola
        : Papa.unparse(rows, { columns: ['nombre', 'correo'], newline: '\r\n', escapeFormulae: true });
    return { csv: `﻿${csv}`, contacts: rows.length };
  }
}
