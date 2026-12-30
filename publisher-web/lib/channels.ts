import { postizIntegrations } from './postiz-integrations';
const destinations = [
  {
    name: 'Substack',
    category: 'Social',
    logo: '',
    routes: ['Typefully via Composio', 'Native'],
  },
  {
    name: 'Instagram',
    category: 'Social',
    logo: 'instagram.png',
    routes: ['Postly', 'Postiz'],
  },
  {
    name: 'Facebook',
    category: 'Social',
    logo: 'facebook.png',
    routes: ['Postly', 'Postiz'],
  },
  {
    name: 'LinkedIn',
    category: 'Social',
    logo: 'linkedin.png',
    routes: ['Postly', 'Typefully via Composio', 'Postiz', 'Native'],
  },
  {
    name: 'X / Twitter',
    category: 'Social',
    logo: 'x.png',
    routes: ['Postly', 'Typefully via Composio', 'Postiz'],
  },
  {
    name: 'Threads',
    category: 'Social',
    logo: 'threads.png',
    routes: ['Typefully via Composio', 'Postly', 'Postiz', 'Native'],
  },
  {
    name: 'TikTok',
    category: 'Social',
    logo: 'tiktok.png',
    routes: ['Postly', 'Postiz'],
  },
  {
    name: 'YouTube',
    category: 'Social',
    logo: 'youtube.png',
    routes: ['Postly', 'Postiz'],
  },
  {
    name: 'Pinterest',
    category: 'Social',
    logo: 'pinterest.png',
    routes: ['Postly', 'Postiz'],
  },
  {
    name: 'Bluesky',
    category: 'Social',
    logo: 'bluesky.png',
    routes: ['Postly', 'Typefully via Composio', 'Postiz'],
  },
  {
    name: 'Google Business Profile',
    category: 'Social',
    logo: 'google-business.png',
    routes: ['Postly', 'Postiz'],
  },
  {
    name: 'Telegram',
    category: 'Social',
    logo: 'telegram.png',
    routes: ['Postly', 'Postiz'],
  },
  {
    name: 'WhatsApp',
    category: 'Social',
    logo: 'whatsapp.png',
    routes: ['Postly'],
  },
  {
    name: 'WordPress',
    category: 'Social',
    logo: 'wordpress.png',
    routes: ['Postly', 'Postiz'],
  },
  {
    name: 'Ghost',
    category: 'Social',
    logo: 'ghost.png',
    routes: ['Postly', 'Native'],
  },
  {
    name: 'Hashnode',
    category: 'Social',
    logo: 'hashnode.png',
    routes: ['Postly', 'Native', 'Postiz'],
  },
  {
    name: 'Dev.to',
    category: 'Social',
    logo: 'devto.png',
    routes: ['Postly', 'Postiz'],
  },
  {
    name: 'Blogger',
    category: 'Social',
    logo: 'blogger.png',
    routes: ['Postly'],
  },
  {
    name: 'Email',
    category: 'Social',
    logo: 'email.png',
    routes: ['Postly'],
  },
  {
    name: 'Reddit',
    category: 'Social',
    logo: 'reddit.png',
    routes: ['Composio', 'Postiz'],
  },
  {
    name: 'Mastodon',
    category: 'Social',
    logo: 'mastodon.png',
    routes: ['Typefully via Composio', 'Postiz'],
  },
  {
    name: 'Medium',
    category: 'Social',
    logo: 'medium.png',
    routes: ['Native', 'Postiz'],
  },
  {
    name: 'Discord',
    category: 'Social',
    logo: 'discord.png',
    routes: ['Composio', 'Postiz'],
  },
  {
    name: 'Slack',
    category: 'Social',
    logo: 'slack.png',
    routes: ['Postiz'],
  },
  {
    name: 'Twitch',
    category: 'Social',
    logo: 'twitch.png',
    routes: ['Postiz'],
  },
  {
    name: 'Luma Event Page',
    category: 'Events',
    logo: 'luma.png',
    routes: ['Luma'],
  },
  {
    name: 'Eventbrite',
    category: 'Events',
    logo: 'eventbrite.png',
    routes: ['Composio'],
  },
  {
    name: 'Gumroad Storefront',
    category: 'Products',
    logo: 'gumroad.png',
    routes: ['Gumroad'],
  },
  {
    name: 'GitHub Releases',
    category: 'Products',
    logo: 'github.png',
    routes: ['GitHub'],
  },
  {
    name: 'Skool',
    category: 'Products',
    logo: 'skool.png',
    routes: ['MySkool', 'Postiz'],
  },
  {
    name: 'Spotify',
    category: 'Music & podcasts',
    logo: 'spotify.png',
    routes: ['ONCE'],
  },
  {
    name: 'Apple Music',
    category: 'Music & podcasts',
    logo: 'apple-music.png',
    routes: ['ONCE'],
  },
  {
    name: 'YouTube Music',
    category: 'Music & podcasts',
    logo: 'youtube.png',
    routes: ['ONCE'],
  },
  {
    name: 'Amazon Music',
    category: 'Music & podcasts',
    logo: 'once.png',
    routes: ['ONCE'],
  },
  {
    name: 'Tidal',
    category: 'Music & podcasts',
    logo: 'once.png',
    routes: ['ONCE'],
  },
  {
    name: 'Deezer',
    category: 'Music & podcasts',
    logo: 'once.png',
    routes: ['ONCE'],
  },
  {
    name: 'Pandora',
    category: 'Music & podcasts',
    logo: 'once.png',
    routes: ['ONCE'],
  },
  {
    name: 'Tumblr',
    category: 'Social',
    logo: '',
    routes: ['Postiz'],
  },
  {
    name: 'VK',
    category: 'Social',
    logo: '',
    routes: ['Postiz'],
  },
  {
    name: 'MeWe',
    category: 'Social',
    logo: '',
    routes: ['Postiz'],
  },
  {
    name: 'Lemmy',
    category: 'Social',
    logo: '',
    routes: ['Postiz'],
  },
  {
    name: 'Whop',
    category: 'Social',
    logo: '',
    routes: ['Postiz'],
  },
  {
    name: 'Farcaster',
    category: 'Social',
    logo: '',
    routes: ['Postiz'],
  },
  {
    name: 'Nostr',
    category: 'Social',
    logo: '',
    routes: ['Postiz'],
  },
  {
    name: 'Kick',
    category: 'Social',
    logo: '',
    routes: ['Postiz'],
  },
  {
    name: 'Dribbble',
    category: 'Social',
    logo: '',
    routes: ['Postiz'],
  },
  {
    name: 'Listmonk',
    category: 'Social',
    logo: '',
    routes: ['Postiz'],
  },
  { name: 'Moltbook', category: 'Social', logo: '', routes: ['Postiz'] },
  {
    name: 'Product Hunt',
    category: 'Products',
    logo: '',
    routes: ['Bring your own MCP'],
  },
  {
    name: 'daily.dev',
    category: 'Social',
    logo: '',
    routes: ['Native'],
    availability: 'native, coming next',
  },
  {
    name: 'Quora',
    category: 'Social',
    logo: '',
    routes: [],
    availability: 'copy-ready handoff',
  },
  {
    name: 'Hacker News',
    category: 'Social',
    logo: '',
    routes: ['Native'],
  },
] as const;

// These IDs are persisted in draft versions and consumed by API/MCP clients.
// Preserve existing text-channel keys; display names may contain spaces or punctuation.
export const channelCatalog = destinations.map((destination) => {
  const id =
    destination.name === 'X / Twitter'
      ? 'X'
      : destination.name.replace(/[^a-zA-Z0-9_-]/g, '');
  return {
    ...destination,
    id,
    postizIntegrations: postizIntegrations.filter(
      (integration) => integration.channelId === id,
    ),
  };
});
