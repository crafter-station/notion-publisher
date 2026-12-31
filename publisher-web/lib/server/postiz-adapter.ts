import { providerFetch } from './provider-fetch';
export {
  compilePostizDryRunPayload,
  type PostizDryRunInput,
} from '../postiz-dry-run';

type Inventory = {
  id: string;
  name: string;
  identifier: string;
  disabled: boolean;
}[];
type Discovery =
  | { configured: false }
  | { configured: true; accounts: Inventory; failed?: number };

// Clean-room read-only HTTP discovery against Postiz public REST API.
export async function readPostizIntegrations(
  env: Record<string, unknown>,
): Promise<Discovery> {
  const key = env.POSTIZ_API_KEY,
    raw = env.POSTIZ_BASE_URL || env.POSTIZ_API_BASE_URL;
  if (
    typeof key !== 'string' ||
    !key.trim() ||
    typeof raw !== 'string' ||
    !URL.canParse(raw)
  )
    return { configured: false };
  const url = new URL(raw);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(
      url.protocol === 'https:' ||
      (url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    )
  )
    return { configured: false };
  const prefix = url.href.replace(/\/$/, '').replace(/\/api\/public\/v1$/, '');
  try {
    const res = await providerFetch(prefix + '/api/public/v1/integrations', {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(4500),
      headers: { Authorization: key, Accept: 'application/json' },
    });
    if (!res.ok) return { configured: true, accounts: [], failed: res.status };
    const rows = await res.json();
    if (!Array.isArray(rows)) throw new Error();
    const accounts = rows.map(({ id, name, identifier, disabled }) => {
      if (
        [id, name, identifier].some(
          (v) => typeof v !== 'string' || !v.trim() || v.includes(key),
        ) ||
        typeof disabled !== 'boolean'
      )
        throw new Error();
      return { id, name, identifier, disabled };
    });
    return { configured: true, accounts };
  } catch {
    return { configured: true, accounts: [], failed: 502 };
  }
}
