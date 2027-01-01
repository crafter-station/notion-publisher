// Client for the loopback bridge (scripts/agent-cli-bridge.mjs). The Worker runtime cannot
// read this Mac, so detection and credential extraction happen in that Node process.
import { env } from 'cloudflare:workers';
import { openBridgePayload, type SealedPayload } from '../bridge-seal';
import type { DetectedConnector, LocalBridgeState } from '../local-connector-detect';
import { ApiError } from './context';
import { mockMode } from './connect-flow';
import { masterKeyBytes } from './credential-store';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function bridgeBase(): string | null {
  const raw = (env as unknown as Record<string, unknown>).AGENT_BRIDGE_PORT;
  const port = typeof raw === 'string' && /^\d{2,5}$/.test(raw) ? raw : '';
  // Isolated tests must name a bridge. They never fall back to the developer's real one.
  if (!port && mockMode()) return null;
  return 'http://127.0.0.1:' + (port || '3119');
}

type Reply = { bridge: LocalBridgeState; status: number; body: Record<string, unknown> };

async function call(request: Request, path: string, body?: unknown): Promise<Reply> {
  const failed = (bridge: LocalBridgeState): Reply => ({ bridge, status: 0, body: {} });
  if (!LOCAL_HOSTS.has(new URL(request.url).hostname)) return failed('remote');
  const base = bridgeBase();
  if (!base) return failed('offline');
  let response: Response;
  try {
    response = await fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    return failed('offline');
  }
  let data: Record<string, unknown> = {};
  try {
    const parsed: unknown = await response.json();
    if (parsed && typeof parsed === 'object') data = parsed as Record<string, unknown>;
  } catch {
    return failed('error');
  }
  // Bridges started before connector detection answer unknown paths this way.
  if (response.status === 404 && data.error === 'not found') return failed('outdated');
  return { bridge: 'ready', status: response.status, body: data };
}

export async function bridgeDetections(
  request: Request,
): Promise<{ bridge: LocalBridgeState; items: Partial<DetectedConnector>[] }> {
  const reply = await call(request, '/local-connectors');
  if (reply.bridge !== 'ready') return { bridge: reply.bridge, items: [] };
  if (reply.status !== 200 || !Array.isArray(reply.body.items)) return { bridge: 'error', items: [] };
  return { bridge: 'ready', items: reply.body.items as Partial<DetectedConnector>[] };
}

export async function bridgeCredentials(request: Request, detectionId: string): Promise<Record<string, string>> {
  const masterKey = masterKeyBytes();
  const nonce = crypto.randomUUID();
  const reply = await call(request, '/local-connectors/extract', { detectionId, nonce });
  if (reply.bridge !== 'ready')
    throw new ApiError(503, 'bridge_' + reply.bridge, 'The local bridge is not available.');
  if (reply.status === 404)
    throw new ApiError(404, 'detection_not_found', 'This connector is no longer detected on this machine.');
  if (reply.status === 409)
    throw new ApiError(409, 'no_credential', 'No importable credential was found for this connector.');
  if (reply.status !== 200)
    throw new ApiError(502, 'bridge_error', 'The local bridge could not read this connector.');
  try {
    return await openBridgePayload(reply.body.sealed as SealedPayload, masterKey, { nonce, detectionId });
  } catch {
    throw new ApiError(502, 'bridge_key_mismatch', 'The local bridge uses a different master key. Restart it.');
  }
}
