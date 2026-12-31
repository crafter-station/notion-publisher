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
