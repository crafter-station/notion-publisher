import { channelCatalog } from './channels';

const names: Record<string, string> = {
  native_x: 'X API',
  native_linkedin: 'LinkedIn Posts API',
  native_threads: 'Threads Graph API',
  native_telegram: 'Telegram Bot',
  native_bluesky: 'Bluesky ATProto',
  native_mastodon: 'Mastodon API',
  native_devto: 'Dev.to API',
  native_hashnode: 'Hashnode GraphQL',
  native_medium: 'Medium API',
  native_ghost: 'Ghost Admin API',
  native_substack: 'Substack Drafts',
  native_producthunt: 'Bring your own MCP · Product Hunt',
  native_hackernews: 'Hacker News',
  native_dailydev: 'daily.dev API',
  manual_quora: 'Copy-ready handoff',
  resend_email: 'Resend',
  postly: 'Postly',
  typefully: 'Typefully',
  zernio: 'Zernio',
  skool: 'MySkool',
  restream: 'Restream',
  github: 'GitHub',
  postiz: 'Postiz',
  gumroad: 'Gumroad',
  luma: 'Luma',
  once: 'ONCE',
  composio_eventbrite: 'Composio · Eventbrite',
  composio_telegram: 'Composio · Telegram',
  composio_reddit: 'Composio · Reddit',
  composio_discord: 'Composio · Discord',
  composio_youtube: 'Composio · YouTube',
  composio_linkedin: 'Composio · LinkedIn',
  buffer: 'Buffer',
  metricool: 'Metricool',
};

export const provider = (id: string) => names[id] ?? id;
export const channel = (id: string) =>
  channelCatalog.find((c) => c.id === id)?.name ?? id;
