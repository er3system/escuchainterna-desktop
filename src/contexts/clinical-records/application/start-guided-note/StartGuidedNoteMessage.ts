export class StartGuidedNoteMessage {
  private readonly patientIdValue: string;
  private readonly bookingIdValue: string | null;

  public constructor(input: { patientId: string; bookingId?: string | null }) {
    if (!input.patientId) throw new Error('Falta el paciente para tomar la nota de sesión.');
    this.patientIdValue = input.patientId;
    const bookingId = input.bookingId?.trim() ?? '';
    this.bookingIdValue = bookingId === '' ? null : bookingId;
  }

  public patientId(): string {
    return this.patientIdValue;
  }

  public bookingId(): string | null {
    return this.bookingIdValue;
  }
}
