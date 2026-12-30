// Content-type families chosen before writing.
// Each family drives suggested channels and the hint shown in the Composer.
// Game is a proposal: no earlier mapping from Ignacio was found (see DAY-PLAN).

export type ContentTypeId =
  | 'social'
  | 'launch'
  | 'game'
  | 'stream'
  | 'music'
  | 'event'
  | 'article';

export type ContentType = {
  id: ContentTypeId;
  label: string;
  short: string;
  channels: string[];
  hint: string;
  proposal?: boolean;
  fields: ContentTypeField[];
  previewChannel: string;
};

export type ContentTypeField = {
  key: string;
  label: string;
  placeholder: string;
  max: number;
};

export const contentTypes: ContentType[] = [
  {
    id: 'social',
    label: 'Social post',
    short: 'Social',
    channels: ['X', 'Threads', 'LinkedIn', 'Bluesky', 'Instagram', 'Facebook', 'Mastodon', 'TikTok', 'Reddit', 'Telegram', 'Discord', 'Pinterest', 'WhatsApp', 'GoogleBusinessProfile', 'Skool'],
    hint: 'Short copy, threads and images for social networks.',
    fields: [],
    previewChannel: 'X',
  },
  {
    id: 'launch',
    label: 'Product launch',
    short: 'Launch',
    channels: ['ProductHunt', 'GumroadStorefront', 'GitHubReleases', 'HackerNews', 'X', 'LinkedIn', 'dailydev', 'Reddit'],
    hint: 'Launch fields: tagline, topics, makers, launch day, price and release tag.',
    fields: [
      { key: 'producthunt_tagline', label: 'Tagline', placeholder: 'One line about the product', max: 120 },
      { key: 'producthunt_topics', label: 'Topics', placeholder: 'Productivity, Developer Tools', max: 200 },
      { key: 'producthunt_makers', label: 'Makers', placeholder: 'Maker names', max: 500 },
      { key: 'producthunt_launch_day', label: 'Launch day', placeholder: 'YYYY-MM-DD', max: 10 },
      { key: 'gumroad_price_cents', label: 'Price (cents)', placeholder: '0', max: 10 },
      { key: 'github_tag', label: 'Release tag', placeholder: 'v1.0.0', max: 128 },
    ],
    previewChannel: 'ProductHunt',
  },
  {
    id: 'game',
    label: 'Game',
    short: 'Game',
    channels: ['X', 'Reddit', 'Discord', 'YouTube', 'TikTok', 'Bluesky', 'Mastodon'],
    hint: 'Proposal: clips and devlogs for X, Reddit, Discord, YouTube and TikTok.',
    proposal: true,
    fields: [],
    previewChannel: 'X',
  },
  {
    id: 'stream',
    label: 'Stream',
    short: 'Stream',
    channels: ['Twitch', 'Kick', 'YouTube', 'X', 'Discord', 'Bluesky'],
    hint: 'Go-live announcements. Twitch and Kick are route ready, credentials pending.',
    fields: [],
    previewChannel: 'Twitch',
  },
  {
    id: 'music',
    label: 'Music/Podcast',
    short: 'Music',
    channels: ['Spotify', 'AppleMusic', 'YouTubeMusic', 'AmazonMusic', 'Tidal', 'Deezer', 'Pandora', 'YouTube', 'Instagram', 'TikTok'],
    hint: 'Release metadata for ONCE distribution and music socials.',
    fields: [],
    previewChannel: 'Spotify',
  },
  {
    id: 'event',
    label: 'Event',
    short: 'Event',
    channels: ['LumaEventPage', 'Eventbrite', 'LinkedIn', 'X'],
    hint: 'Event fields: start, end and location.',
    fields: [
      { key: 'event_start', label: 'Starts', placeholder: 'YYYY-MM-DD HH:MM', max: 40 },
      { key: 'event_end', label: 'Ends', placeholder: 'YYYY-MM-DD HH:MM', max: 40 },
      { key: 'event_location', label: 'Location', placeholder: 'Venue or online link', max: 500 },
    ],
    previewChannel: 'LumaEventPage',
  },
  {
    id: 'article',
    label: 'Article/Newsletter',
    short: 'Article',
    channels: ['Substack', 'Ghost', 'Devto', 'Medium', 'Hashnode', 'WordPress', 'Blogger', 'LinkedIn', 'Email', 'dailydev'],
    hint: 'Long-form copy with title, subtitle and tags.',
    fields: [
      { key: 'substack_subtitle', label: 'Subtitle', placeholder: 'Optional subtitle', max: 250 },
      { key: 'devto_tags', label: 'Tags', placeholder: 'webdev, ai', max: 300 },
    ],
    previewChannel: 'Substack',
  },
];

export function contentTypeById(id: string): ContentType {
  return contentTypes.find((t) => t.id === id) ?? contentTypes[0];
}
