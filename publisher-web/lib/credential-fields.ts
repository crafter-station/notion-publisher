// Client-safe connect fields and catalog copy. Names only, never values.
// Account N uses envBase + suffix (_2, _DISTILLEDBREW, ...).

export type CredentialField = {
  envBase: string;
  label: string;
  input: 'secret' | 'text';
  required: boolean;
  help?: string;
};

export type AuthMode = 'oauth' | 'api_key' | 'api_key_or_oauth';

export type ProviderCategory = 'Social' | 'Video' | 'Events' | 'Launch' | 'Native' | 'Other';

export type ProviderAuth = {
  mode: AuthMode;
  oauthNote?: string;
  keyUrl?: string;
  keyUrlLabel?: string;
  fields: CredentialField[];
};

export type CatalogCopy = {
  blurb: string;
  category: ProviderCategory;
};

const apiKey = (envBase: string, label = 'API key', help?: string): CredentialField => ({
  envBase,
  label,
  input: 'secret',
  required: true,
  help,
});

const textField = (envBase: string, label: string, required = true): CredentialField => ({
  envBase,
  label,
  input: 'text',
  required,
});

const AUTH: Record<string, ProviderAuth> = {
  typefully: {
    mode: 'api_key',
    keyUrl: 'https://typefully.com/settings',
    keyUrlLabel: 'Typefully settings',
    fields: [apiKey('TYPEFULLY_API_KEY'), textField('TYPEFULLY_SOCIAL_SET_ID', 'Social set id', false)],
  },
  postly: {
    mode: 'api_key',
    keyUrl: 'https://app.postly.ai/settings',
    keyUrlLabel: 'Postly settings',
    fields: [apiKey('POSTLY_API_KEY'), textField('POSTLY_WORKSPACE_ID', 'Workspace id')],
  },
  zernio: {
    mode: 'api_key',
    keyUrl: 'https://app.zernio.com/settings/api',
    keyUrlLabel: 'Zernio API settings',
    fields: [apiKey('ZERNIO_API_KEY')],
  },
  buffer: {
    mode: 'api_key',
    keyUrl: 'https://publish.buffer.com/settings/api',
    keyUrlLabel: 'Buffer API settings',
    oauthNote: 'Buffer GraphQL uses an organization API key, not a third-party OAuth app.',
    fields: [apiKey('BUFFER_API_KEY')],
  },
  metricool: {
    mode: 'api_key',
    keyUrl: 'https://help.metricool.com/en/article/how-to-use-the-api-1dsj5wh',
    keyUrlLabel: 'Metricool API help',
    fields: [
      apiKey(
        'METRICOOL_API_TOKEN',
        'API token',
        'X-Mc-Auth from a Metricool Advanced or Custom plan. METRICOOL_API_KEY is also accepted.',
      ),
      textField('METRICOOL_USER_ID', 'User id'),
      textField('METRICOOL_BLOG_ID', 'Brand / blog id', false),
    ],
  },
  postiz: {
    mode: 'api_key',
    keyUrl: 'https://docs.postiz.com/public-api',
    keyUrlLabel: 'Postiz API docs',
    fields: [apiKey('POSTIZ_API_KEY'), textField('POSTIZ_BASE_URL', 'API base URL', false)],
  },
  composio: {
    mode: 'api_key',
    keyUrl: 'https://platform.composio.dev',
    keyUrlLabel: 'Composio dashboard',
    fields: [apiKey('COMPOSIO_API_KEY'), textField('COMPOSIO_USER_ID', 'User id', false)],
  },
  upload_post: { mode: 'api_key', keyUrl: 'https://upload-post.com', fields: [apiKey('UPLOAD_POST_API_KEY')] },
  myskool: { mode: 'api_key', fields: [apiKey('SKOOL_API_KEY', 'MySkool API key')] },
  skool: { mode: 'api_key', fields: [apiKey('SKOOL_API_KEY', 'MySkool API key')] },
  restream: {
    mode: 'oauth',
    keyUrl: 'https://restream.io/settings/api',
    keyUrlLabel: 'Restream API settings',
    fields: [apiKey('RESTREAM_ACCESS_TOKEN', 'Access token')],
  },
  gumroad: {
    mode: 'oauth',
    keyUrl: 'https://app.gumroad.com/settings/advanced',
    keyUrlLabel: 'Gumroad advanced settings',
    fields: [apiKey('GUMROAD_TOKEN', 'Token')],
  },
  luma: {
    mode: 'api_key',
    keyUrl: 'https://lu.ma/settings',
    keyUrlLabel: 'Luma settings',
    fields: [apiKey('LUMA_API_KEY')],
  },
  native_dailydev: { mode: 'api_key', fields: [apiKey('DAILY_DEV_TOKEN', 'Token')] },
  open_publisher_events: {
    mode: 'oauth',
    keyUrl: 'https://www.eventbrite.com/account-settings/apps',
    keyUrlLabel: 'Eventbrite API apps',
    fields: [apiKey('EVENTBRITE_API_TOKEN', 'Token')],
  },
};

const COPY: Record<string, CatalogCopy> = {
  typefully: { category: 'Social', blurb: 'Draft, schedule and publish to X, LinkedIn, Threads, Bluesky and Mastodon.' },
  postly: { category: 'Social', blurb: 'One workspace for social networks, blogs and email.' },
  zernio: { category: 'Social', blurb: 'Several platforms in one request. Free plan is two channels per account.' },
  buffer: { category: 'Social', blurb: 'Discover connected profiles and schedule through Buffer GraphQL.' },
  metricool: { category: 'Social', blurb: 'Plan, schedule and report across brands. API on Advanced and Custom plans.' },
  postiz: { category: 'Social', blurb: 'Self-hosted social scheduler with connected integrations.' },
  upload_post: { category: 'Social', blurb: 'Send text and media to the usual social destinations.' },
  native_dailydev: { category: 'Native', blurb: 'Publish links and articles to daily.dev.' },
  restream: { category: 'Video', blurb: 'Live streams to YouTube, Twitch, Kick and more.' },
  luma: { category: 'Events', blurb: 'Create and update Luma event pages.' },
  open_publisher_events: { category: 'Events', blurb: 'Eventbrite and Luma through the events adapter.' },
  gumroad: { category: 'Launch', blurb: 'Product storefront pages on Gumroad.' },
  composio: { category: 'Other', blurb: 'Connected accounts for Reddit, LinkedIn, Telegram, Discord and more.' },
  myskool: { category: 'Other', blurb: 'Posts in your Skool community.' },
  once: { category: 'Other', blurb: 'Music and podcast distribution. Manual handoff for now.' },
  gameshipper: { category: 'Other', blurb: 'Game storefronts. Proposal only.' },
  gamepush: { category: 'Other', blurb: 'Game publishing. Proposal only.' },
  deskifier: { category: 'Other', blurb: 'Desktop game storefronts. Proposal only.' },
};

export const CATEGORY_FILTERS: ProviderCategory[] = ['Social', 'Video', 'Events', 'Launch', 'Native', 'Other'];

export function envSuffix(envVarName: string, envBase: string): string {
  if (envVarName === envBase) return '';
  if (envVarName.startsWith(envBase) && envVarName.charAt(envBase.length) === '_') {
    return envVarName.slice(envBase.length);
  }
  return '';
}

export function fieldEnvName(envBase: string, suffix: string): string {
  return envBase + suffix;
}

export function providerAuth(providerId: string, envBase: string): ProviderAuth {
  return AUTH[providerId] ?? { mode: 'api_key', fields: [apiKey(envBase)] };
}

export function catalogCopy(providerId: string): CatalogCopy {
  return COPY[providerId] ?? { category: 'Other', blurb: 'Publishing route for this provider.' };
}

export function instanceFieldNames(providerId: string, envVarName: string, envBase: string): string[] {
  const suffix = envSuffix(envVarName, envBase);
  return providerAuth(providerId, envBase).fields.map((field) => fieldEnvName(field.envBase, suffix));
}

export function authBadge(mode: AuthMode): 'OAuth' | 'API key' {
  switch (mode) {
    case 'oauth':
      return 'OAuth';
    case 'api_key':
    case 'api_key_or_oauth':
      return 'API key';
    default: {
      const _exhaustive: never = mode;
      return _exhaustive;
    }
  }
}

export function fieldLabelForEnv(envKey: string): string | undefined {
  for (const auth of Object.values(AUTH)) {
    for (const field of auth.fields) {
      if (envKey === field.envBase || envKey.startsWith(field.envBase + '_')) {
        const extra = envKey.slice(field.envBase.length).replace(/^_/, '');
        return extra ? field.label + ' · ' + extra : field.label;
      }
    }
  }
  return undefined;
}
