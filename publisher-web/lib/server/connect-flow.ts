import { env } from 'cloudflare:workers';
import { authBadge, type AuthMode } from '../credential-fields';
import { mockProviders, oauthConfig, oauthReady as oauthClientReady } from './connect-oauth';

export function providerAuthMode(providerId: string, fallback: AuthMode): AuthMode {
  if (oauthConfig(providerId) && (mockProviders() || oauthClientReady(providerId))) return 'oauth';
  return fallback;
}

export { authBadge, oauthClientReady };

export function mockMode() {
  return (env as unknown as Record<string, unknown>).OPEN_PUBLISHER_PROVIDER_MOCK === '1';
}

export function invalidMockSecret(value: string): boolean {
  const lower = value.toLowerCase();
  if (lower.includes('valid') && !lower.includes('invalid')) return false;
  return lower.includes('invalid');
}
