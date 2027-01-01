export function createAbortError(message = 'Cancelled'): DOMException {
  return new DOMException(message, 'AbortError');
}

export function abortWithReason(
  controller: AbortController | null | undefined,
  message = 'Cancelled',
): void {
  if (!controller || controller.signal.aborted) return;
  controller.abort(createAbortError(message));
}

export function isAbortError(
  error: unknown,
  signal?: AbortSignal | null,
): boolean {
  if (signal?.aborted) return true;
  if (!error || typeof error !== 'object') return false;
  return (error as { name?: unknown }).name === 'AbortError';
}

export function isCancelledError(
  err: unknown,
  signal?: AbortSignal | null,
): boolean {
  if (signal?.aborted) return true;
  if (!err) return false;
  if (typeof err === 'object') {
    const e = err as { name?: unknown; message?: unknown };
    if (e.name === 'AbortError') return true;
    const msg = typeof e.message === 'string' ? e.message : '';
    if (msg === 'Cancelled' || msg === 'Canceled') return true;
    if (msg.toLowerCase().includes('signal is aborted')) return true;
    if (msg === 'The user aborted a request.' || msg === 'The user aborted a request') return true;
    if (msg === 'Failed to fetch') return true;
  }
  if (typeof err === 'string') {
    if (err === 'Cancelled' || err === 'Canceled' || err === 'cancelled' || err === 'unmount' || err === 'superseded') return true;
  }
  return false;
}
