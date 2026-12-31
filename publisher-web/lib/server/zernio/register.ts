/** Minimal registration hook for the concurrent provider-account registry. */

export const ZERNIO_PROVIDER = 'zernio' as const;
export const ZERNIO_CREDENTIAL_BASE = 'ZERNIO_API_KEY';
export const ZERNIO_API_BASE = 'https://api.zernio.com/v2';
export const ZERNIO_WEBHOOK_SECRET = 'ZERNIO_WEBHOOK_SECRET';

export const zernioRegistration = {
  provider: ZERNIO_PROVIDER,
  credentialBase: ZERNIO_CREDENTIAL_BASE,
  apiBase: ZERNIO_API_BASE,
  webhookSecretEnv: ZERNIO_WEBHOOK_SECRET,
  usesNativeSchedule: true,
} as const;

export function usesNativeSchedule(provider: string): boolean {
  return provider === ZERNIO_PROVIDER;
}

export function isZernioEnvVar(name: string): boolean {
  return /^ZERNIO_API_KEY(_[A-Z0-9]+)*$/.test(name);
}

/** Account 1 is ZERNIO_API_KEY; account N is ZERNIO_API_KEY_N. */
export function zernioEnvVarName(accountIndex: number): string {
  return accountIndex <= 1
    ? ZERNIO_CREDENTIAL_BASE
    : ZERNIO_CREDENTIAL_BASE + '_' + accountIndex;
}
