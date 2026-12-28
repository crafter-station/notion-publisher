import { channelCatalog } from './channels';

const names: Record<string, string> = {
  native_x: 'X API',
  native_telegram: 'Telegram Bot',
  native_bluesky: 'Bluesky ATProto',
  native_mastodon: 'Mastodon API',
  native_devto: 'Dev.to API',
  resend_email: 'Resend',
  postly: 'Postly',
  typefully: 'Typefully',
  skool: 'Skool',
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
};

export const provider = (id: string) => names[id] ?? id;
export const channel = (id: string) =>
  channelCatalog.find((c) => c.id === id)?.name ?? id;
