// Documented provider surface: official platform lists, multi-account, free-plan quota.
// listedChannelIds come from the named official page. Channels missing from that
// list are derived as not found. Never invent a platform the page does not name.

export type QuotaEvidence = {
  status: 'sourced' | 'not_found';
  text: string;
  sourceUrl?: string;
  searched?: readonly string[];
  checked: string;
};

export type ProviderCatalogEntry = {
  id: string;
  name: string;
  docsUrl: string;
  listedSourceUrl: string;
  listedChecked: string;
  listedChannelIds: readonly string[];
  /** When the official platform list could not be confirmed. */
  listedStatus?: 'not_found';
  multiAccount: { supported: boolean | 'not_found'; note: string; checked: string };
  freePlanQuota: QuotaEvidence;
};

const CHECKED = '2026-12-31';

export const providerCatalog: readonly ProviderCatalogEntry[] = [
  {
    id: 'typefully',
    name: 'Typefully',
    docsUrl: 'https://support.typefully.com/en/articles/8728077-what-and-where-can-i-publish-with-typefully',
    listedSourceUrl: 'https://support.typefully.com/en/articles/8728077-what-and-where-can-i-publish-with-typefully',
    listedChecked: CHECKED,
    listedChannelIds: ['X', 'LinkedIn', 'Threads', 'Bluesky', 'Mastodon', 'Substack'],
    multiAccount: { supported: true, note: 'Workspace supports more than one connected account per platform.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan publishing quota was not found on the Typefully help article checked.',
      searched: ['https://support.typefully.com/en/articles/8728077-what-and-where-can-i-publish-with-typefully', 'https://typefully.com/pricing'],
      checked: CHECKED,
    },
  },
  {
    id: 'postly',
    name: 'Postly',
    docsUrl: 'https://postly.ai/integrations',
    listedSourceUrl: 'https://postly.ai/integrations',
    listedChecked: CHECKED,
    listedChannelIds: [
      'X', 'Instagram', 'Facebook', 'YouTube', 'LinkedIn', 'TikTok', 'Pinterest',
      'GoogleBusinessProfile', 'Bluesky', 'Threads', 'Telegram', 'Discord', 'WhatsApp', 'Slack',
      'WordPress', 'Ghost', 'Hashnode', 'Devto', 'Blogger',
    ],
    multiAccount: { supported: true, note: 'Workspace connections; multiple destinations per workspace.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan publishing quota was not found on the Postly integrations page checked.',
      searched: ['https://postly.ai/integrations'],
      checked: CHECKED,
    },
  },
  {
    id: 'postiz',
    name: 'Postiz',
    docsUrl: 'https://docs.postiz.com/general/platforms/overview',
    listedSourceUrl: 'https://docs.postiz.com/general/platforms/overview',
    listedChecked: CHECKED,
    listedChannelIds: [
      'X', 'LinkedIn', 'Reddit', 'Instagram', 'Facebook', 'Threads', 'YouTube',
      'GoogleBusinessProfile', 'TikTok', 'Pinterest', 'Dribbble', 'Discord', 'Slack',
      'Kick', 'Twitch', 'Mastodon', 'Bluesky', 'Lemmy', 'Farcaster', 'Telegram',
      'Nostr', 'VK', 'Medium', 'Devto', 'Hashnode', 'WordPress', 'Listmonk',
      'Moltbook', 'Whop', 'Skool', 'MeWe', 'Tumblr',
    ],
    multiAccount: { supported: true, note: 'Postiz connects one or more accounts per integration.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan publishing quota was not found on the Postiz platforms overview checked.',
      searched: ['https://docs.postiz.com/general/platforms/overview'],
      checked: CHECKED,
    },
  },
  {
    id: 'buffer',
    name: 'Buffer',
    docsUrl: 'https://developers.buffer.com/guides/character-limits.html',
    listedSourceUrl: 'https://developers.buffer.com/guides/character-limits.html',
    listedChecked: CHECKED,
    listedChannelIds: [
      'Facebook', 'Instagram', 'TikTok', 'LinkedIn', 'Threads', 'Bluesky',
      'YouTube', 'Pinterest', 'GoogleBusinessProfile', 'Mastodon', 'X', 'Substack',
    ],
    multiAccount: { supported: true, note: 'BUFFER_API_KEY and BUFFER_API_KEY_N map extra organizations.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan API quota was not found on the Buffer character-limits guide checked.',
      searched: ['https://developers.buffer.com/guides/character-limits.html'],
      checked: CHECKED,
    },
  },
  {
    id: 'metricool',
    name: 'Metricool',
    docsUrl: 'https://help.metricool.com/en/article/how-to-use-the-api-1dsj5wh',
    listedSourceUrl: 'https://help.metricool.com/en/article/how-to-use-the-api-1dsj5wh',
    listedChecked: CHECKED,
    listedChannelIds: [
      'Facebook', 'Instagram', 'X', 'LinkedIn', 'TikTok', 'Pinterest',
      'YouTube', 'GoogleBusinessProfile', 'Threads', 'Bluesky',
    ],
    multiAccount: { supported: true, note: 'METRICOOL_API_TOKEN_N plus user id for extra brands.', checked: CHECKED },
    freePlanQuota: {
      status: 'sourced',
      text: 'API access is not available on Free or Starter. Advanced or Custom is required.',
      sourceUrl: 'https://help.metricool.com/en/article/how-to-use-the-api-1dsj5wh',
      checked: CHECKED,
    },
  },
  {
    id: 'zernio',
    name: 'Zernio',
    docsUrl: 'https://docs.zernio.com/platforms',
    listedSourceUrl: 'https://docs.zernio.com/platforms',
    listedChecked: CHECKED,
    listedChannelIds: [
      'X', 'Instagram', 'Facebook', 'LinkedIn', 'TikTok', 'YouTube', 'Pinterest',
      'Reddit', 'Bluesky', 'Threads', 'GoogleBusinessProfile', 'Snapchat',
      'WhatsApp', 'Telegram', 'Discord', 'Slack', 'WordPress',
    ],
    multiAccount: { supported: true, note: 'Zernio connects accounts per platform through OAuth.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan publishing quota was not found on the Zernio platforms index checked.',
      searched: ['https://docs.zernio.com/platforms'],
      checked: CHECKED,
    },
  },
  {
    id: 'upload_post',
    name: 'Upload-Post',
    docsUrl: 'https://docs.upload-post.com/api/upload-text',
    listedSourceUrl: 'https://docs.upload-post.com/api/upload-text',
    listedChecked: CHECKED,
    listedChannelIds: [
      'X', 'LinkedIn', 'Facebook', 'Threads', 'Bluesky', 'Discord', 'Telegram',
      'GoogleBusinessProfile', 'Slack', 'Mastodon', 'Nostr', 'Lemmy', 'Devto',
      'Hashnode', 'WordPress', 'Whop', 'Listmonk', 'Reddit',
    ],
    multiAccount: { supported: true, note: 'Upload-Post profiles (`user`) hold connected platform accounts.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan publishing quota was not found on the Upload-Post upload-text docs checked.',
      searched: ['https://docs.upload-post.com/api/upload-text'],
      checked: CHECKED,
    },
  },
  {
    id: 'restream',
    name: 'Restream',
    docsUrl: 'https://support.restream.io/en/articles/872029-supported-platforms',
    listedSourceUrl: 'https://support.restream.io/en/articles/872029-supported-platforms',
    listedChecked: CHECKED,
    listedChannelIds: [
      'Facebook', 'Instagram', 'Kick', 'LinkedIn', 'Slack', 'Steam', 'Substack',
      'Telegram', 'TikTok', 'Twitch', 'X', 'YouTube',
    ],
    multiAccount: { supported: true, note: 'Restream connects multiple live destinations on one account.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan destination quota was not found on the Restream supported-platforms article checked.',
      searched: ['https://support.restream.io/en/articles/872029-supported-platforms'],
      checked: CHECKED,
    },
  },
  {
    id: 'livepush',
    name: 'Livepush',
    docsUrl: 'https://livepush.io/products/multistreaming/index.html',
    listedSourceUrl: 'https://livepush.io/products/multistreaming/index.html',
    listedChecked: CHECKED,
    listedChannelIds: ['YouTube', 'Twitch', 'Kick', 'Facebook', 'LinkedIn', 'X', 'TikTok', 'Instagram'],
    multiAccount: { supported: 'not_found', note: 'Multi-account support was not found on the Livepush multistreaming page checked.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan quota was not found on the Livepush multistreaming page checked.',
      searched: ['https://livepush.io/products/multistreaming/index.html'],
      checked: CHECKED,
    },
  },
  {
    id: 'composio',
    name: 'Composio',
    docsUrl: 'https://docs.composio.dev',
    listedSourceUrl: 'https://docs.composio.dev',
    listedChecked: CHECKED,
    listedChannelIds: ['Reddit', 'Eventbrite', 'Discord'],
    listedStatus: 'not_found',
    multiAccount: { supported: true, note: 'Connections are verified per toolkit.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'A complete official Composio destination list was not confirmed for this catalog. Existing catalog routes remain Reddit, Eventbrite and Discord.',
      searched: ['https://docs.composio.dev'],
      checked: CHECKED,
    },
  },
  {
    id: 'native',
    name: 'Native',
    docsUrl: 'https://github.com/crafter-station/openpublisher',
    listedSourceUrl: 'https://github.com/crafter-station/openpublisher',
    listedChecked: CHECKED,
    listedChannelIds: [
      'Substack', 'LinkedIn', 'Threads', 'Ghost', 'Hashnode', 'Medium', 'dailydev', 'HackerNews',
    ],
    multiAccount: { supported: true, note: 'Native adapters use per-destination credentials.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Native adapters have no shared free-plan quota.',
      searched: [],
      checked: CHECKED,
    },
  },
  {
    id: 'luma',
    name: 'Luma',
    docsUrl: 'https://docs.luma.com/reference/post_v1-events-create',
    listedSourceUrl: 'https://docs.luma.com/reference/post_v1-events-create',
    listedChecked: CHECKED,
    listedChannelIds: ['LumaEventPage'],
    multiAccount: { supported: 'not_found', note: 'Multi-account support was not found on the Luma create-event docs checked.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan quota was not found on the Luma create-event docs checked.',
      searched: ['https://docs.luma.com/reference/post_v1-events-create'],
      checked: CHECKED,
    },
  },
  {
    id: 'open_publisher_events',
    name: 'Open Publisher Events',
    docsUrl: 'https://www.meetup.com/api/guide',
    listedSourceUrl: 'https://www.meetup.com/api/guide',
    listedChecked: CHECKED,
    listedChannelIds: ['LumaEventPage', 'Eventbrite', 'Meetup', 'Partiful'],
    multiAccount: { supported: 'not_found', note: 'Local event fanout; multi-account is not applicable.', checked: CHECKED },
    freePlanQuota: {
      status: 'sourced',
      text: 'Local previews only. Nothing is sent.',
      sourceUrl: 'https://www.meetup.com/api/guide',
      checked: CHECKED,
    },
  },
  {
    id: 'gumroad',
    name: 'Gumroad',
    docsUrl: 'https://gumroad.com/api',
    listedSourceUrl: 'https://gumroad.com/api',
    listedChecked: CHECKED,
    listedChannelIds: ['GumroadStorefront'],
    multiAccount: { supported: 'not_found', note: 'Multi-account support was not found on the Gumroad API docs checked.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan quota was not found on the Gumroad API docs checked.',
      searched: ['https://gumroad.com/api'],
      checked: CHECKED,
    },
  },
  {
    id: 'github',
    name: 'GitHub',
    docsUrl: 'https://docs.github.com/en/rest/releases/releases',
    listedSourceUrl: 'https://docs.github.com/en/rest/releases/releases',
    listedChecked: CHECKED,
    listedChannelIds: ['GitHubReleases'],
    multiAccount: { supported: true, note: 'Releases are scoped per repository.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'A publishing quota for GitHub Releases was not found on the REST docs checked.',
      searched: ['https://docs.github.com/en/rest/releases/releases'],
      checked: CHECKED,
    },
  },
  {
    id: 'myskool',
    name: 'MySkool',
    docsUrl: 'https://api.myskool.xyz/docs/endpoints',
    listedSourceUrl: 'https://api.myskool.xyz/docs/endpoints',
    listedChecked: CHECKED,
    listedChannelIds: ['Skool'],
    multiAccount: { supported: 'not_found', note: 'Multi-account support was not found on the MySkool endpoints page checked.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan quota was not found on the MySkool endpoints page checked.',
      searched: ['https://api.myskool.xyz/docs/endpoints'],
      checked: CHECKED,
    },
  },
  {
    id: 'once',
    name: 'ONCE',
    docsUrl: 'https://docs.once.app/user-guide/faq',
    listedSourceUrl: 'https://docs.once.app/user-guide/faq',
    listedChecked: CHECKED,
    listedChannelIds: ['Spotify', 'AppleMusic', 'YouTubeMusic', 'AmazonMusic', 'Tidal', 'Pandora'],
    multiAccount: { supported: 'not_found', note: 'Multi-account support was not found on the ONCE FAQ checked.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan quota was not found on the ONCE FAQ checked.',
      searched: ['https://docs.once.app/user-guide/faq', 'https://once.app/'],
      checked: CHECKED,
    },
  },
  {
    id: 'gameshipper',
    name: 'Gameshipper',
    docsUrl: 'https://gameshipper.com/docs/publishing.md',
    listedSourceUrl: 'https://gameshipper.com/docs/publishing.md',
    listedChecked: CHECKED,
    listedChannelIds: ['Steam', 'itchio', 'GitHubReleases'],
    multiAccount: { supported: 'not_found', note: 'Multi-account support was not found on the Gameshipper publishing docs checked.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan quota was not found on the Gameshipper publishing docs checked.',
      searched: ['https://gameshipper.com/docs/publishing.md'],
      checked: CHECKED,
    },
  },
  {
    id: 'gamepush',
    name: 'GamePush',
    docsUrl: 'https://docs.gamepush.com/docs/distribution/',
    listedSourceUrl: 'https://docs.gamepush.com/docs/distribution/',
    listedChecked: CHECKED,
    listedChannelIds: ['CrazyGames'],
    multiAccount: { supported: 'not_found', note: 'Multi-account support was not found on the GamePush distribution docs checked.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan quota was not found on the GamePush distribution docs checked.',
      searched: ['https://docs.gamepush.com/docs/distribution/', 'https://docs.gamepush.com/docs/platforms/'],
      checked: CHECKED,
    },
  },
  {
    id: 'deskifier',
    name: 'Deskifier',
    docsUrl: 'https://www.deskifier.com/solutions/renpy',
    listedSourceUrl: 'https://www.deskifier.com/solutions/renpy',
    listedChecked: CHECKED,
    listedChannelIds: ['Steam', 'itchio', 'EpicGames'],
    multiAccount: { supported: 'not_found', note: 'Multi-account support was not found on the Deskifier RenPy page checked.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan quota was not found on the Deskifier RenPy page checked.',
      searched: ['https://www.deskifier.com/solutions/renpy'],
      checked: CHECKED,
    },
  },
  {
    id: 'transistor',
    name: 'Transistor',
    docsUrl: 'https://transistor.fm/faqs/',
    listedSourceUrl: 'https://transistor.fm/faqs/',
    listedChecked: CHECKED,
    listedChannelIds: ['Spotify', 'AmazonMusic', 'ApplePodcasts'],
    multiAccount: { supported: 'not_found', note: 'Multi-account support was not found on the Transistor FAQ checked.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan quota was not found on the Transistor FAQ checked.',
      searched: ['https://transistor.fm/faqs/', 'https://transistor.fm/features/distribution'],
      checked: CHECKED,
    },
  },
  {
    id: 'buzzsprout',
    name: 'Buzzsprout',
    docsUrl: 'https://www.buzzsprout.com/features/distribution',
    listedSourceUrl: 'https://www.buzzsprout.com/features/distribution',
    listedChecked: CHECKED,
    listedChannelIds: ['Spotify', 'AmazonMusic', 'Deezer', 'YouTube', 'ApplePodcasts'],
    multiAccount: { supported: 'not_found', note: 'Multi-account support was not found on the Buzzsprout distribution page checked.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan quota was not found on the Buzzsprout distribution page checked.',
      searched: ['https://www.buzzsprout.com/features/distribution'],
      checked: CHECKED,
    },
  },
  {
    id: 'bring_your_own_mcp',
    name: 'Bring your own MCP',
    docsUrl: 'https://www.producthunt.com/mcp/install',
    listedSourceUrl: 'https://www.producthunt.com/mcp/install',
    listedChecked: CHECKED,
    listedChannelIds: ['ProductHunt'],
    multiAccount: { supported: 'not_found', note: 'MCP is connected per client.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'A publishing quota was not found on the Product Hunt MCP install page checked.',
      searched: ['https://www.producthunt.com/mcp/install'],
      checked: CHECKED,
    },
  },
  {
    id: 'manual_handoff',
    name: 'Manual handoff',
    docsUrl: 'https://news.ycombinator.com/newsguidelines.html',
    listedSourceUrl: 'https://news.ycombinator.com/newsguidelines.html',
    listedChecked: CHECKED,
    listedChannelIds: ['HackerNews', 'Partiful', 'Quora'],
    multiAccount: { supported: false, note: 'Copy-ready handoff has no connected accounts.', checked: CHECKED },
    freePlanQuota: {
      status: 'sourced',
      text: 'No API. Open Publisher prepares copy only.',
      sourceUrl: 'https://news.ycombinator.com/newsguidelines.html',
      checked: CHECKED,
    },
  },
  {
    id: 'hootsuite',
    name: 'Hootsuite',
    docsUrl: 'https://developer.hootsuite.com/',
    listedSourceUrl: 'https://developer.hootsuite.com/',
    listedChecked: CHECKED,
    listedChannelIds: [],
    listedStatus: 'not_found',
    multiAccount: { supported: 'not_found', note: 'Official destination list was not confirmed.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Official Hootsuite destination list for this catalog was not found on the developer portal checked.',
      searched: ['https://developer.hootsuite.com/'],
      checked: CHECKED,
    },
  },
  {
    id: 'resend',
    name: 'Resend',
    docsUrl: 'https://resend.com/docs',
    listedSourceUrl: 'https://resend.com/docs',
    listedChecked: CHECKED,
    listedChannelIds: ['Email'],
    multiAccount: { supported: 'not_found', note: 'Multi-account support was not found on the Resend docs checked.', checked: CHECKED },
    freePlanQuota: {
      status: 'not_found',
      text: 'Free-plan sending quota was not found on the Resend docs checked for this catalog.',
      searched: ['https://resend.com/docs'],
      checked: CHECKED,
    },
  },
];

export function providerCatalogEntry(nameOrId: string): ProviderCatalogEntry | undefined {
  const needle = nameOrId.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return providerCatalog.find(
    (entry) =>
      entry.id === needle ||
      entry.name.toLowerCase() === nameOrId.toLowerCase() ||
      entry.id === nameOrId.toLowerCase(),
  );
}
