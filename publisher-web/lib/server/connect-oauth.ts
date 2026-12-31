// OAuth start + loopback callback. Opens in a new browser tab (not a popup).
// Mock mode never leaves this origin. Live token exchange only when a client id is configured.
import { env } from 'cloudflare:workers';
import { decryptSecret, encryptSecret, parseMasterKey } from '../credential-crypto';
import { ApiError } from './context';
import { envBinding } from './credential-resolver';

export type OAuthProviderConfig = {
  authorizeUrl: string;
  tokenUrl: string;
  clientIdEnv: string;
  clientSecretEnv: string;
  scopes: string;
  tokenEnvBase: string;
};

const OAUTH: Record<string, OAuthProviderConfig> = {
  restream: {
    authorizeUrl: 'https://api.restream.io/oauth/authorize',
    tokenUrl: 'https://api.restream.io/oauth/token',
    clientIdEnv: 'RESTREAM_CLIENT_ID',
    clientSecretEnv: 'RESTREAM_CLIENT_SECRET',
    scopes: '',
    tokenEnvBase: 'RESTREAM_ACCESS_TOKEN',
  },
  gumroad: {
    authorizeUrl: 'https://app.gumroad.com/oauth/authorize',
    tokenUrl: 'https://api.gumroad.com/oauth/token',
    clientIdEnv: 'GUMROAD_CLIENT_ID',
    clientSecretEnv: 'GUMROAD_CLIENT_SECRET',
    scopes: 'edit_products',
    tokenEnvBase: 'GUMROAD_TOKEN',
  },
  open_publisher_events: {
    authorizeUrl: 'https://www.eventbrite.com/oauth/authorize',
    tokenUrl: 'https://www.eventbrite.com/oauth/token',
    clientIdEnv: 'EVENTBRITE_CLIENT_ID',
    clientSecretEnv: 'EVENTBRITE_CLIENT_SECRET',
    scopes: '',
    tokenEnvBase: 'EVENTBRITE_API_TOKEN',
  },
};

export function oauthConfig(provider: string): OAuthProviderConfig | undefined {
  return OAUTH[provider];
}

export function mockProviders(): boolean {
  return (env as unknown as Record<string, unknown>).OPEN_PUBLISHER_PROVIDER_MOCK === '1';
}

export function oauthReady(provider: string): boolean {
  if (mockProviders() && oauthConfig(provider)) return true;
  const config = oauthConfig(provider);
  if (!config) return false;
  return Boolean(envBinding(config.clientIdEnv));
}

function masterKey(): Uint8Array {
  const raw = envBinding('OPEN_PUBLISHER_MASTER_KEY');
  if (!raw) throw new ApiError(503, 'credential_master_missing', 'In-app secrets need OPEN_PUBLISHER_MASTER_KEY.');
  return parseMasterKey(raw);
}

export async function ensureOauthState(db: D1Database) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS connect_oauth_state (
        state text PRIMARY KEY NOT NULL,
        workspace_id text NOT NULL,
        provider text NOT NULL,
        instance_id text NOT NULL,
        code_verifier text NOT NULL,
        created_at text NOT NULL
      )`,
    )
    .run();
}

function randomUrlPart(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function loopbackCallback(origin: string, provider: string): string {
  const url = new URL(origin);
  if (url.hostname === 'localhost') url.hostname = '127.0.0.1';
  url.pathname = '/api/connect/' + encodeURIComponent(provider) + '/callback';
  url.search = '';
  url.hash = '';
  return url.href;
}

export async function createOauthStart(
  db: D1Database,
  input: { workspaceId: string; provider: string; instanceId: string; origin: string },
): Promise<{ authorizeUrl: string }> {
  const config = oauthConfig(input.provider);
  if (!config) throw new ApiError(400, 'oauth_unsupported', 'This provider connects with an API key.');
  await ensureOauthState(db);
  const state = randomUrlPart();
  const verifier = randomUrlPart();
  const sealed = await encryptSecret(verifier, masterKey());
  await db
    .prepare(
      'INSERT INTO connect_oauth_state (state, workspace_id, provider, instance_id, code_verifier, created_at) VALUES (?,?,?,?,?,?)',
    )
    .bind(
      state,
      input.workspaceId,
      input.provider,
      input.instanceId,
      JSON.stringify({ iv: sealed.iv, ciphertext: sealed.ciphertext, hint: sealed.hint }),
      new Date().toISOString(),
    )
    .run();
  const redirectUri = loopbackCallback(input.origin, input.provider);
  if (mockProviders()) {
    const mock = new URL(input.origin);
    mock.pathname = '/api/connect/' + encodeURIComponent(input.provider) + '/mock-authorize';
    mock.searchParams.set('state', state);
    mock.searchParams.set('redirect_uri', redirectUri);
    return { authorizeUrl: mock.href };
  }
  const clientId = envBinding(config.clientIdEnv);
  if (!clientId) throw new ApiError(400, 'oauth_client_missing', 'This OAuth app is not configured. Paste an API key instead.');
  const authorize = new URL(config.authorizeUrl);
  authorize.searchParams.set('response_type', 'code');
  authorize.searchParams.set('client_id', clientId);
  authorize.searchParams.set('redirect_uri', redirectUri);
  authorize.searchParams.set('state', state);
  if (config.scopes) authorize.searchParams.set('scope', config.scopes);
  return { authorizeUrl: authorize.href };
}

export type OauthCallback = {
  workspaceId: string;
  provider: string;
  instanceId: string;
  accessToken: string;
  tokenEnvBase: string;
};

export async function completeOauthCallback(
  db: D1Database,
  provider: string,
  origin: string,
  params: URLSearchParams,
): Promise<OauthCallback> {
  const config = oauthConfig(provider);
  if (!config) throw new ApiError(400, 'oauth_unsupported', 'This provider connects with an API key.');
  const error = params.get('error');
  if (error) throw new ApiError(400, 'oauth_denied', 'The provider did not authorize this app.');
  const state = params.get('state') || '';
  const code = params.get('code') || '';
  if (!state || !code) throw new ApiError(400, 'oauth_invalid', 'Missing OAuth state or code.');
  await ensureOauthState(db);
  const row = await db
    .prepare('SELECT * FROM connect_oauth_state WHERE state=? AND provider=?')
    .bind(state, provider)
    .first<{ workspace_id: string; instance_id: string; code_verifier: string; created_at: string }>();
  await db.prepare('DELETE FROM connect_oauth_state WHERE state=?').bind(state).run();
  if (!row) throw new ApiError(400, 'oauth_state', 'This connect tab expired. Close it and try Connect again.');
  const age = Date.now() - Date.parse(row.created_at);
  if (!Number.isFinite(age) || age > 15 * 60 * 1000) {
    throw new ApiError(400, 'oauth_state', 'This connect tab expired. Close it and try Connect again.');
  }
  if (mockProviders()) {
    return {
      workspaceId: row.workspace_id,
      provider,
      instanceId: row.instance_id,
      accessToken: 'oauth-mock-' + provider,
      tokenEnvBase: config.tokenEnvBase,
    };
  }
  let verifier = '';
  try {
    const sealed = JSON.parse(row.code_verifier) as { iv: string; ciphertext: string; hint: string };
    verifier = await decryptSecret(sealed, masterKey());
  } catch {
    throw new ApiError(500, 'oauth_state', 'Could not read the saved OAuth session.');
  }
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: loopbackCallback(origin, provider),
    client_id: envBinding(config.clientIdEnv),
    client_secret: envBinding(config.clientSecretEnv),
    code_verifier: verifier,
  });
  const response = await fetch(config.tokenUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body,
  });
  const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  const token = typeof json.access_token === 'string' ? json.access_token : '';
  if (!response.ok || !token) throw new ApiError(400, 'oauth_token', 'The provider did not return an access token.');
  return {
    workspaceId: row.workspace_id,
    provider,
    instanceId: row.instance_id,
    accessToken: token,
    tokenEnvBase: config.tokenEnvBase,
  };
}

export function connectedTabHtml(): string {
  return `<!doctype html>
<meta charset="utf-8">
<title>Connected</title>
<body style="font:15px/1.5 system-ui,sans-serif;background:#111;color:#eee;display:grid;place-items:center;min-height:100vh;margin:0">
  <p data-oauth-connected="true">Connected, you can close this tab</p>
</body>`;
}

export function oauthErrorHtml(message: string): string {
  return `<!doctype html>
<meta charset="utf-8">
<title>Connect failed</title>
<body style="font:15px/1.5 system-ui,sans-serif;background:#111;color:#eee;display:grid;place-items:center;min-height:100vh;margin:0">
  <p data-oauth-error="true">${message.replace(/[<>&]/g, '')}</p>
</body>`;
}
