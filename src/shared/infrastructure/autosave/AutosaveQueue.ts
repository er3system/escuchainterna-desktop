export type AutosaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';
export type AutosaveResult = { ok: boolean; error?: string };

export const AUTOSAVE_DELAY_MS = 1200;
export const AUTOSAVE_RETRY_MS = 8000;

/**
 * Cola de autoguardado de un editor: junta los campos cambiados, los guarda cuando se deja de
 * escribir y nunca marca como guardado algo que cambió mientras se guardaba. Si falla, lo
 * pendiente se conserva y se reintenta solo.
 */
export class AutosaveQueue {
  private pending = new Set<string>();
  private running: Promise<boolean> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  public constructor(
    /** Recibe las claves cambiadas; lee el valor más reciente al ser llamada. */
    private readonly save: (keys: ReadonlySet<string>) => Promise<AutosaveResult>,
    private readonly onStatus: (status: AutosaveStatus, error: string) => void = () => {},
    private readonly delayMs = AUTOSAVE_DELAY_MS,
    private readonly retryMs = AUTOSAVE_RETRY_MS,
  ) {}

  public mark(key: string): void {
    this.pending.add(key);
    if (!this.running) this.onStatus('dirty', '');
    this.schedule(this.delayMs);
  }

  public hasPending(): boolean {
    return this.pending.size > 0 || this.running !== null;
  }

  /** Guarda ahora, incluido lo que se escriba mientras tanto. `false` si algo no se guardó. */
  public async flush(): Promise<boolean> {
    if (this.running) {
      const saved = await this.running;
      return saved ? this.flush() : false;
    }
    this.cancelTimer();
    if (this.pending.size === 0) return true;
    this.running = this.saveBatch();
    const saved = await this.running;
    return saved ? this.flush() : false;
  }

  private async saveBatch(): Promise<boolean> {
    const batch = this.pending;
    this.pending = new Set();
    this.onStatus('saving', '');
    let result: AutosaveResult;
    try {
      result = await this.save(batch);
    } catch {
      result = { ok: false, error: 'No se pudo conectar con el programa.' };
    }
    this.running = null;
    if (result.ok) {
      this.onStatus(this.pending.size > 0 ? 'dirty' : 'saved', '');
      return true;
    }
    for (const key of batch) this.pending.add(key);
    this.onStatus('error', result.error ?? 'No se pudo guardar.');
    this.schedule(this.retryMs);
    return false;
  }

  private schedule(delay: number): void {
    this.cancelTimer();
    this.timer = setTimeout(() => void this.flush(), delay);
  }

  private cancelTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
