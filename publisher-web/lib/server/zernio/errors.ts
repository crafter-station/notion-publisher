export class ZernioError extends Error {
  constructor(
    message: string,
    readonly unknownOutcome = false,
    readonly status?: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

export function mapZernioHttpError(
  status: number,
  body: unknown,
): ZernioError {
  const record =
    body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};
  const nested =
    record.error && typeof record.error === 'object' && !Array.isArray(record.error)
      ? (record.error as Record<string, unknown>)
      : record;
  const code =
    typeof nested.code === 'string'
      ? nested.code
      : typeof nested.error === 'string'
        ? nested.error
        : undefined;
  const detail =
    typeof nested.message === 'string'
      ? nested.message
      : typeof nested.error === 'string'
        ? nested.error
        : typeof record.message === 'string'
          ? record.message
          : '';
  const uncertain = status >= 500 || status < 400 || [408, 409].includes(status);
  const suffix = uncertain ? '. Check the account.' : '.';
  const mapped = mapKnownZernioCode(code);
  return new ZernioError(
    mapped ??
      (detail
        ? 'Zernio: ' + detail
        : 'Zernio returned HTTP ' + status + suffix),
    uncertain,
    status,
    code,
  );
}

function mapKnownZernioCode(code: string | undefined): string | undefined {
  switch (code) {
    case 'platform_beta_restricted':
      return 'Zernio has not been approved for this platform yet.';
    case 'account_disconnected':
    case 'needs_reconnection':
      return 'Reconnect the Zernio social account and try again.';
    case 'invalid_media':
      return 'Zernio rejected the media. Check the file type and size.';
    case 'idempotency_conflict':
      return 'Zernio already accepted this post. Check the account before posting again.';
    case undefined:
      return undefined;
    default:
      return undefined;
  }
}
