import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AutosaveQueue, type AutosaveResult, type AutosaveStatus } from '@/shared/infrastructure/autosave/AutosaveQueue';
import { flushPendingSaves, hasPendingSaves, registerPendingSaves } from '@/shared/infrastructure/autosave/pendingSaves';

function deferred() {
  let resolve!: (result: AutosaveResult) => void;
  const promise = new Promise<AutosaveResult>((done) => (resolve = done));
  return { promise, resolve };
}

describe('AutosaveQueue', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('guarda junto lo cambiado cuando se deja de escribir', async () => {
    const save = vi.fn(async (_keys: ReadonlySet<string>) => ({ ok: true }));
    const queue = new AutosaveQueue(save);
    queue.mark('a');
    await vi.advanceTimersByTimeAsync(1000);
    queue.mark('b');
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(save).toHaveBeenCalledTimes(1);
    expect([...save.mock.calls[0][0]]).toEqual(['a', 'b']);
    expect(queue.hasPending()).toBe(false);
  });

  it('lo escrito mientras se guarda no se da por guardado y sale en la misma espera', async () => {
    const first = deferred();
    const batches: string[][] = [];
    const statuses: AutosaveStatus[] = [];
    const queue = new AutosaveQueue(
      (keys) => {
        batches.push([...keys]);
        return batches.length === 1 ? first.promise : Promise.resolve({ ok: true });
      },
      (status) => statuses.push(status),
    );
    queue.mark('a');
    const flushed = queue.flush();
    queue.mark('b');
    first.resolve({ ok: true });
    expect(await flushed).toBe(true);
    expect(batches).toEqual([['a'], ['b']]);
    expect(statuses).toEqual(['dirty', 'saving', 'dirty', 'saving', 'saved']);
  });

  it('si falla, conserva lo pendiente, lo dice y lo reintenta solo', async () => {
    let online = false;
    const save = vi.fn(async () => {
      if (!online) throw new Error('sin servidor');
      return { ok: true };
    });
    const onStatus = vi.fn();
    const queue = new AutosaveQueue(save, onStatus);
    queue.mark('a');
    expect(await queue.flush()).toBe(false);
    expect(queue.hasPending()).toBe(true);
    expect(onStatus).toHaveBeenLastCalledWith('error', 'No se pudo conectar con el programa.');
    online = true;
    await vi.advanceTimersByTimeAsync(8000);
    expect(queue.hasPending()).toBe(false);
    expect(onStatus).toHaveBeenLastCalledWith('saved', '');
  });
});

describe('pendingSaves', () => {
  it('un editor que se cierra sigue contando hasta que termina de guardar', async () => {
    const saving = deferred();
    const queue = new AutosaveQueue(() => saving.promise);
    const unregister = registerPendingSaves(queue);
    queue.mark('a');
    unregister();
    expect(hasPendingSaves()).toBe(true);
    const flushed = flushPendingSaves();
    saving.resolve({ ok: true });
    expect(await flushed).toBe(true);
    await Promise.resolve();
    expect(hasPendingSaves()).toBe(false);
  });

  it('avisa si algún editor no pudo guardar', async () => {
    const unregister = registerPendingSaves({ hasPending: () => false, flush: async () => false });
    expect(await flushPendingSaves()).toBe(false);
    unregister();
    expect(await flushPendingSaves()).toBe(true);
  });
});
