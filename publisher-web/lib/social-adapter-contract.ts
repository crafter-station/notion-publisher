// Self-contained social-provider adapter contract.
// Buffer, Metricool (and later Zernio) register through this shape so the
// orchestrator only needs a one-line registration hook.
// Docs and dates live on each adapter. Never store secret values.

export type SocialAdapterId = 'buffer' | 'metricool';

export type SocialAdapterErrorCode =
  | 'auth'
  | 'plan'
  | 'rate_limit'
  | 'validation'
  | 'not_found'
  | 'media'
  | 'unknown';

export class SocialAdapterError extends Error {
  constructor(
    message: string,
    readonly unknownOutcome = false,
    readonly code: SocialAdapterErrorCode = 'unknown',
  ) {
    super(message);
  }
}

export type JsonClient = (
  url: string,
  headers: Record<string, string>,
  body?: unknown,
) => Promise<unknown>;

export type DiscoveredChannel = {
  id: string;
  name: string;
  channel: string;
  service: string;
  type?: string;
  disabled: boolean;
};

export type AdapterDiscovery =
  | { configured: false }
  | { configured: true; accounts: DiscoveredChannel[]; failed?: number };

export type AdapterMedia = {
  url: string;
  mime: string;
};

export type AdapterPublishInput = {
  text: string;
  title?: string;
  /** Open Publisher channel id (X, Instagram, ...). */
  channel: string;
  /** Provider-native destination id from discovery. */
  accountId: string;
  /** Buffer channel type (profile/group/page) or Metricool network. */
  variant?: string;
  scheduledAt?: string | null;
  media?: AdapterMedia[];
  firstComment?: string;
};

export type AdapterPublishResult = {
  id: string;
  status: AdapterRemoteStatus;
  scheduledAt?: string | null;
};

export type AdapterRemoteStatus =
  | 'scheduled'
  | 'sent'
  | 'failed'
  | 'pending'
  | 'unknown';

export type AdapterStatusResult = {
  id: string;
  status: AdapterRemoteStatus;
  publicUrl?: string;
  detail?: string;
};

export type SocialAdapterDocs = {
  label: string;
  apiKind: 'graphql' | 'rest';
  sourceUrl: string;
  checked: string;
  channels: string[];
  webhooks: false;
  planNotes: string;
};

export type RegisteredSocialAdapter = {
  id: SocialAdapterId;
  docs: SocialAdapterDocs;
  envBase: string;
  extraEnvBases: string[];
  channels: string[];
  definition: [string, string[], string[]];
  discover: (client: JsonClient, env: Record<string, unknown>, suffix: string) => Promise<AdapterDiscovery>;
  publish: (
    client: JsonClient,
    env: Record<string, unknown>,
    suffix: string,
    input: AdapterPublishInput,
  ) => Promise<AdapterPublishResult>;
  status: (
    client: JsonClient,
    env: Record<string, unknown>,
    suffix: string,
    id: string,
  ) => Promise<AdapterStatusResult>;
};
