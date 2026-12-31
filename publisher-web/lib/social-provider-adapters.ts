// Dry-run payload adapters for social provider routes.
// Shapes follow the official docs read on 2026-12-31. Nothing is sent to any provider.
// Auth headers reference environment variable NAMES only.

export type SocialProviderId = 'upload_post' | 'zernio' | 'buffer' | 'metricool';

export const socialProviderDocs: Record<SocialProviderId, { label: string; source: string; checked: string }> = {
  upload_post: { label: 'Upload-Post', source: 'https://docs.upload-post.com/api/upload-text (POST /api/upload_text, Authorization: Apikey)', checked: '2026-12-30' },
  zernio: { label: 'Zernio', source: 'https://docs.zernio.com/quickstart.mdx (POST /v2/posts with content, mediaItems, platforms[{platform, accountId}], publishNow or scheduledFor, Idempotency-Key)', checked: '2026-12-31' },
  buffer: { label: 'Buffer', source: 'https://developers.buffer.com/examples/create-text-post.html (GraphQL mutation createPost with text, channelId, schedulingType, mode shareNow|customScheduled)', checked: '2026-12-31' },
  metricool: { label: 'Metricool', source: 'https://help.metricool.com/en/article/how-to-use-the-api-1dsj5wh (POST /v2/scheduler/posts, X-Mc-Auth, userId, blogId)', checked: '2026-12-31' },
};

const uploadPostPlatforms: Record<string, string> = {
  X: 'x', LinkedIn: 'linkedin', Facebook: 'facebook', Threads: 'threads', Bluesky: 'bluesky', Discord: 'discord', Telegram: 'telegram',
  GoogleBusinessProfile: 'google_business', Slack: 'slack', Mastodon: 'mastodon', Nostr: 'nostr', Lemmy: 'lemmy', Devto: 'devto', Hashnode: 'hashnode',
  WordPress: 'wordpress', Whop: 'whop', Listmonk: 'listmonk',
};

const zernioPlatforms: Record<string, string> = {
  X: 'twitter', Instagram: 'instagram', TikTok: 'tiktok', LinkedIn: 'linkedin', Facebook: 'facebook', YouTube: 'youtube', Threads: 'threads',
  Pinterest: 'pinterest', Bluesky: 'bluesky', Reddit: 'reddit', Telegram: 'telegram', WhatsApp: 'whatsapp', GoogleBusinessProfile: 'googlebusiness',
  Snapchat: 'snapchat', Discord: 'discord', Slack: 'slack',
};

const bufferChannels = new Set(['Facebook', 'Instagram', 'TikTok', 'LinkedIn', 'Threads', 'Bluesky', 'YouTube', 'Pinterest', 'GoogleBusinessProfile', 'Mastodon', 'X', 'Substack']);
const metricoolChannels = new Set(['Facebook', 'Instagram', 'X', 'LinkedIn', 'TikTok', 'Pinterest', 'YouTube', 'GoogleBusinessProfile', 'Threads', 'Bluesky']);
const metricoolNetworks: Record<string, string> = {
  Facebook: 'facebook', Instagram: 'instagram', X: 'twitter', LinkedIn: 'linkedin', TikTok: 'tiktok',
  Pinterest: 'pinterest', YouTube: 'youtube', GoogleBusinessProfile: 'gmb', Threads: 'threads', Bluesky: 'bluesky',
};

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
  sent: false;
};

function envVarFor(provider: SocialProviderId, override?: string) {
  if (override) return override;
  switch (provider) {
    case 'upload_post':
      return 'UPLOAD_POST_API_KEY';
    case 'zernio':
      return 'ZERNIO_API_KEY';
    case 'buffer':
      return 'BUFFER_API_KEY';
    case 'metricool':
      return 'METRICOOL_API_TOKEN';
    default: {
      const exhaustive: never = provider;
      return exhaustive;
    }
  }
}

export function buildSocialProviderPayload(provider: SocialProviderId, input: { text: string; channels: string[]; profile?: string; envVarName?: string; scheduledAt?: string | null }): DryRunRequest {
  const docs = socialProviderDocs[provider];
  const envName = envVarFor(provider, input.envVarName);
  const base = { provider, providerLabel: docs.label, method: 'POST' as const, source: docs.source + ', checked ' + docs.checked, sent: false as const };
  switch (provider) {
    case 'upload_post': {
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
    case 'zernio': {
      const supported = input.channels.filter((c) => zernioPlatforms[c]);
      return {
        ...base,
        url: 'https://api.zernio.com/v2/posts',
        headers: { Authorization: 'Bearer $' + envName, 'Content-Type': 'application/json', 'Idempotency-Key': '<publication uuid>' },
        body: {
          content: input.text,
          platforms: supported.map((c) => ({ platform: zernioPlatforms[c], accountId: '<connected ' + c + ' account id>' })),
          ...(input.scheduledAt ? { scheduledFor: input.scheduledAt } : { publishNow: true }),
        },
        supportedChannels: supported,
        unsupportedChannels: input.channels.filter((c) => !zernioPlatforms[c]),
      };
    }
    case 'buffer': {
      const supported = input.channels.filter((c) => bufferChannels.has(c));
      return {
        ...base,
        url: 'https://api.buffer.com',
        headers: { Authorization: 'Bearer $' + envName, 'Content-Type': 'application/json' },
        body: {
          query: 'mutation CreatePost($input: CreatePostInput!) { createPost(input: $input) { ... on PostActionSuccess { post { id } } ... on MutationError { message } } }',
          variables: { input: { text: input.text, channelId: '<buffer channel id for ' + (supported[0] ?? 'channel') + '>', schedulingType: 'automatic', mode: input.scheduledAt ? 'customScheduled' : 'shareNow', ...(input.scheduledAt ? { dueAt: input.scheduledAt } : {}) } },
          perChannel: supported.map((c) => ({ channel: c, channelId: '<buffer channel id for ' + c + '>' })),
        },
        supportedChannels: supported,
        unsupportedChannels: input.channels.filter((c) => !bufferChannels.has(c)),
      };
    }
    case 'metricool': {
      const supported = input.channels.filter((c) => metricoolChannels.has(c));
      return {
        ...base,
        url: 'https://app.metricool.com/api/v2/scheduler/posts?userId=$METRICOOL_USER_ID&blogId=$METRICOOL_BLOG_ID',
        headers: { 'X-Mc-Auth': '$' + envName, 'Content-Type': 'application/json' },
        body: {
          text: input.text,
          publicationDate: {
            dateTime: (input.scheduledAt ?? '<future ISO local datetime>').slice(0, 19),
            timezone: 'UTC',
          },
          providers: supported.map((c) => ({ network: metricoolNetworks[c] })),
          autoPublish: supported.some((c) => c === 'Instagram' || c === 'TikTok') ? true : undefined,
        },
        supportedChannels: supported,
        unsupportedChannels: input.channels.filter((c) => !metricoolChannels.has(c)),
      };
    }
    default: {
      const exhaustive: never = provider;
      return exhaustive;
    }
  }
}
