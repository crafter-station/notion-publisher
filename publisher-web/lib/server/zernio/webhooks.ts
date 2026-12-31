import { env } from 'cloudflare:workers';
import { ApiError, database } from '../context';
import { mockProviders, setting } from '../delivery-transport';
import {
  mapZernioWebhookEvent,
  type ZernioWebhookStatus,
} from './events';
import { ZERNIO_WEBHOOK_SECRET } from './register';

export { mapZernioWebhookEvent } from './events';

const MAX_SKEW_SECONDS = 300;

type WebhookStatus = ZernioWebhookStatus;

function decodeSecret(secret: string): ArrayBuffer {
  const raw = secret.startsWith('whsec_') ? secret.slice(6) : secret;
  const binary = atob(raw);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function hmacBase64(key: ArrayBuffer, message: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    cryptoKey,
    new TextEncoder().encode(message),
  );
  return btoa(String.fromCharCode(...new Uint8Array(signature)));
}

function signatures(header: string): string[] {
  return header
    .split(' ')
    .flatMap((part) => part.split(','))
    .map((part) => part.trim())
    .filter((part) => part.startsWith('v1,'))
    .map((part) => part.slice(3));
}

export async function verifyZernioWebhook(
  rawBody: string,
  headers: Headers,
  secret: string,
): Promise<void> {
  const id = headers.get('webhook-id') ?? headers.get('svix-id') ?? '';
  const timestamp =
    headers.get('webhook-timestamp') ?? headers.get('svix-timestamp') ?? '';
  const header =
    headers.get('webhook-signature') ?? headers.get('svix-signature') ?? '';
  if (!id || !timestamp || !header)
    throw new ApiError(400, 'invalid_webhook', 'Missing webhook signature.');
  const ts = Number(timestamp);
  if (!Number.isFinite(ts))
    throw new ApiError(400, 'invalid_webhook', 'Invalid webhook timestamp.');
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - ts) > MAX_SKEW_SECONDS)
    throw new ApiError(400, 'invalid_webhook', 'Webhook timestamp is too old.');
  const expected = await hmacBase64(
    decodeSecret(secret),
    id + '.' + timestamp + '.' + rawBody,
  );
  const matched = signatures(header).some((value) => value === expected);
  if (!matched)
    throw new ApiError(401, 'invalid_webhook', 'Invalid webhook signature.');
}

export async function applyZernioWebhook(
  rawBody: string,
  headers: Headers,
): Promise<{ ok: true; status?: WebhookStatus; receipt?: string }> {
  const bindings = env as unknown as Record<string, unknown>;
  const secret = setting(ZERNIO_WEBHOOK_SECRET, false);
  const skipVerify =
    mockProviders &&
    (bindings.OPEN_PUBLISHER_PROVIDER_MOCK === '1' || !secret);
  if (!skipVerify) {
    if (!secret)
      throw new ApiError(
        503,
        'missing_webhook_secret',
        'Missing key: ' + ZERNIO_WEBHOOK_SECRET,
      );
    await verifyZernioWebhook(rawBody, headers, secret);
  }
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    throw new ApiError(400, 'invalid_webhook', 'Unreadable webhook body.');
  }
  const type = typeof payload.type === 'string' ? payload.type : '';
  const status = mapZernioWebhookEvent(type);
  const eventId =
    headers.get('webhook-id') ??
    headers.get('svix-id') ??
    (typeof payload.id === 'string' ? payload.id : '');
  const data =
    payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
      ? (payload.data as Record<string, unknown>)
      : payload;
  const object =
    data.object && typeof data.object === 'object' && !Array.isArray(data.object)
      ? (data.object as Record<string, unknown>)
      : data;
  const receipt =
    typeof object.id === 'string'
      ? object.id
      : typeof data.id === 'string'
        ? data.id
        : '';
  const db = database();
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS webhook_events (id TEXT PRIMARY KEY, received TEXT NOT NULL)',
    )
    .run();
  if (eventId) {
    const inserted = await db
      .prepare(
        'INSERT OR IGNORE INTO webhook_events (id, received) VALUES (?, ?)',
      )
      .bind(eventId, new Date().toISOString())
      .run();
    if (!inserted.meta.changes) return { ok: true, status: status ?? undefined, receipt };
  }
  if (!status || !receipt) return { ok: true };
  const error =
    status === 'failed'
      ? typeof object.error === 'string'
        ? object.error
        : 'Zernio reported a publish failure.'
      : null;
  await db
    .prepare(
      `UPDATE publications SET status=?, error=?, updated=?
       WHERE receipt=? AND status IN ('sending','scheduled','sent','unknown','failed')`,
    )
    .bind(status, error, new Date().toISOString(), receipt)
    .run();
  return { ok: true, status, receipt };
}
