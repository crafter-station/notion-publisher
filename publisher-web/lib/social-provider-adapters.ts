// Dry-run payload adapters for social provider routes.
// Shapes follow the official docs read on 2026-12-30. Nothing is sent to any provider.
// Auth headers reference environment variable NAMES only.

export type SocialProviderId = 'upload_post' | 'zernio' | 'buffer';

export const socialProviderDocs: Record<SocialProviderId, { label: string; source: string; checked: string }> = {
  upload_post: { label: 'Upload-Post', source: 'https://docs.upload-post.com/api/upload-text (POST /api/upload_text, Authorization: Apikey)', checked: '2026-12-30' },
  zernio: { label: 'Zernio', source: 'https://docs.zernio.com/quickstart.mdx (POST /v2/posts with content, isDraft, platforms[{platform, accountId}])', checked: '2026-12-30' },
  buffer: { label: 'Buffer', source: 'https://developers.buffer.com/examples/create-text-post.html (GraphQL mutation createPost with text, channelId, schedulingType, mode)', checked: '2026-12-30' },
};

const uploadPostPlatforms: Record<string, string> = {
  X: 'x', LinkedIn: 'linkedin', Facebook: 'facebook', Threads: 'threads', Bluesky: 'bluesky', Discord: 'discord', Telegram: 'telegram',
  GoogleBusinessProfile: 'google_business', Slack: 'slack', Mastodon: 'mastodon', Nostr: 'nostr', Lemmy: 'lemmy', Devto: 'devto', Hashnode: 'hashnode',
  WordPress: 'wordpress', Whop: 'whop', Listmonk: 'listmonk',
};

const zernioPlatforms: Record<string, string> = {
  X: 'twitter', Instagram: 'instagram', TikTok: 'tiktok', LinkedIn: 'linkedin', Facebook: 'facebook', YouTube: 'youtube', Threads: 'threads',
  Pinterest: 'pinterest', Bluesky: 'bluesky', Reddit: 'reddit', Telegram: 'telegram', WhatsApp: 'whatsapp', GoogleBusinessProfile: 'googlebusiness',
};

const bufferChannels = new Set(['Facebook', 'Instagram', 'TikTok', 'LinkedIn', 'Threads', 'Bluesky', 'YouTube', 'Pinterest', 'GoogleBusinessProfile', 'Mastodon', 'X', 'Substack']);

export type DryRunRequest = {
  provider: SocialProviderId;
  providerLabel: string;
  method: 'POST';
  url: string;
  headers: Record<string, string>;
  body: unknown;
  supportedChannels: string[];
  unsupportedChannels: string[];
  source: string;
  dryRunOnly: true;
  liveAllowed: false;
  sent: false;
};

export function buildSocialProviderPayload(provider: SocialProviderId, input: { text: string; channels: string[]; profile?: string; envVarName?: string; scheduledAt?: string | null }): DryRunRequest {
  const docs = socialProviderDocs[provider];
  const envName = input.envVarName ?? (provider === 'upload_post' ? 'UPLOAD_POST_API_KEY' : provider === 'zernio' ? 'ZERNIO_API_KEY' : 'BUFFER_API_KEY');
  const base = { provider, providerLabel: docs.label, method: 'POST' as const, source: docs.source + ', checked ' + docs.checked, dryRunOnly: true as const, liveAllowed: false as const, sent: false as const };
  if (provider === 'upload_post') {
    const supported = input.channels.filter((c) => uploadPostPlatforms[c]);
    return {
      ...base,
      url: 'https://api.upload-post.com/api/upload_text',
      headers: { Authorization: 'Apikey $' + envName, 'Content-Type': 'application/json' },
      body: { user: input.profile ?? '<upload-post profile>', 'platform[]': supported.map((c) => uploadPostPlatforms[c]), title: input.text, ...(input.scheduledAt ? { scheduled_date: input.scheduledAt } : {}) },
      supportedChannels: supported,
      unsupportedChannels: input.channels.filter((c) => !uploadPostPlatforms[c]),
    };
  }
  if (provider === 'zernio') {
    const supported = input.channels.filter((c) => zernioPlatforms[c]);
    return {
      ...base,
      url: 'https://zernio.com/api/v2/posts',
      headers: { Authorization: 'Bearer $' + envName, 'Content-Type': 'application/json' },
      body: {
        content: input.text,
        isDraft: true,
        platforms: supported.map((c) => ({ platform: zernioPlatforms[c], accountId: '<connected ' + c + ' account id>' })),
        ...(input.scheduledAt ? { scheduledFor: input.scheduledAt } : {}),
      },
      supportedChannels: supported,
      unsupportedChannels: input.channels.filter((c) => !zernioPlatforms[c]),
    };
  }
  const supported = input.channels.filter((c) => bufferChannels.has(c));
  return {
    ...base,
    url: 'https://api.buffer.com',
    headers: { Authorization: 'Bearer $' + envName, 'Content-Type': 'application/json' },
    body: {
      query: 'mutation CreatePost($input: CreatePostInput!) { createPost(input: $input) { ... on PostActionSuccess { post { id } } ... on MutationError { message } } }',
      variables: { input: { text: input.text, channelId: '<buffer channel id for ' + (supported[0] ?? 'channel') + '>', schedulingType: 'automatic', mode: input.scheduledAt ? 'customScheduled' : 'addToQueue', ...(input.scheduledAt ? { dueAt: input.scheduledAt } : {}) } },
      perChannel: supported.map((c) => ({ channel: c, channelId: '<buffer channel id for ' + c + '>' })),
    },
    supportedChannels: supported,
    unsupportedChannels: input.channels.filter((c) => !bufferChannels.has(c)),
  };
}
