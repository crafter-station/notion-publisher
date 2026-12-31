// Content families for Channels and Integrations. The catalog keeps a
// coarse `category` for existing filters; this overlay is the display taxonomy.

export const CHANNEL_FAMILIES = [
  'Social short',
  'Professional',
  'Video and short-form',
  'Community and developer',
  'Launch and stores',
  'Events',
  'Streaming',
  'Music',
  'Messaging',
  'Newsletters and blogs',
] as const;

export type ChannelFamily = (typeof CHANNEL_FAMILIES)[number];

const FAMILY_BY_CHANNEL: Record<string, ChannelFamily> = {
  X: 'Social short',
  Threads: 'Social short',
  Bluesky: 'Social short',
  Mastodon: 'Social short',
  Instagram: 'Social short',
  Facebook: 'Social short',
  Pinterest: 'Social short',
  Tumblr: 'Social short',
  VK: 'Social short',
  MeWe: 'Social short',
  LinkedIn: 'Professional',
  GoogleBusinessProfile: 'Professional',
  YouTube: 'Video and short-form',
  TikTok: 'Video and short-form',
  Snapchat: 'Video and short-form',
  Reddit: 'Community and developer',
  Lemmy: 'Community and developer',
  Farcaster: 'Community and developer',
  Nostr: 'Community and developer',
  Moltbook: 'Community and developer',
  dailydev: 'Community and developer',
  HackerNews: 'Community and developer',
  Hashnode: 'Community and developer',
  Devto: 'Community and developer',
  IndieHackers: 'Community and developer',
  Quora: 'Community and developer',
  ProductHunt: 'Launch and stores',
  GumroadStorefront: 'Launch and stores',
  GitHubReleases: 'Launch and stores',
  Dribbble: 'Launch and stores',
  Whop: 'Launch and stores',
  Skool: 'Launch and stores',
  LemonSqueezy: 'Launch and stores',
  itchio: 'Launch and stores',
  Steam: 'Launch and stores',
  CrazyGames: 'Launch and stores',
  Poki: 'Launch and stores',
  Newgrounds: 'Launch and stores',
  EpicGames: 'Launch and stores',
  LumaEventPage: 'Events',
  Eventbrite: 'Events',
  Meetup: 'Events',
  Partiful: 'Events',
  Twitch: 'Streaming',
  Kick: 'Streaming',
  Spotify: 'Music',
  AppleMusic: 'Music',
  YouTubeMusic: 'Music',
  AmazonMusic: 'Music',
  Tidal: 'Music',
  Deezer: 'Music',
  Pandora: 'Music',
  ApplePodcasts: 'Music',
  Telegram: 'Messaging',
  WhatsApp: 'Messaging',
  Discord: 'Messaging',
  Slack: 'Messaging',
  Email: 'Messaging',
  Substack: 'Newsletters and blogs',
  WordPress: 'Newsletters and blogs',
  Ghost: 'Newsletters and blogs',
  Blogger: 'Newsletters and blogs',
  Medium: 'Newsletters and blogs',
  Listmonk: 'Newsletters and blogs',
  Kit: 'Newsletters and blogs',
  beehiiv: 'Newsletters and blogs',
};

export function familyForChannel(channelId: string): ChannelFamily {
  return FAMILY_BY_CHANNEL[channelId] ?? 'Social short';
}

export function familyMap(): Readonly<Record<string, ChannelFamily>> {
  return FAMILY_BY_CHANNEL;
}
