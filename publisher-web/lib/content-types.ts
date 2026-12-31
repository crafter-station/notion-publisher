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
      { key: 'launch_links', label: 'Launch links', placeholder: 'https://producthunt.com/... https://...', max: 1000 },
    ],
    previewChannel: 'ProductHunt',
  },
  {
    id: 'game',
    label: 'Game',
    short: 'Game',
    channels: ['X', 'Reddit', 'Discord', 'YouTube', 'TikTok', 'Bluesky', 'Mastodon'],
    hint: 'Proposal: platforms, store links, trailer, genre and release date. Clips and devlogs for X, Reddit, Discord, YouTube and TikTok.',
    proposal: true,
    fields: [
      { key: 'game_platforms', label: 'Platforms', placeholder: 'PC, Switch, PlayStation', max: 200 },
      { key: 'game_store_links', label: 'Store links', placeholder: 'https://store.steampowered.com/...', max: 1000 },
      { key: 'game_trailer', label: 'Trailer', placeholder: 'https://youtu.be/...', max: 500 },
      { key: 'game_genre', label: 'Genre', placeholder: 'Roguelike, puzzle', max: 120 },
      { key: 'game_release_date', label: 'Release date', placeholder: 'YYYY-MM-DD', max: 10 },
    ],
    previewChannel: 'X',
  },
  {
    id: 'stream',
    label: 'Stream',
    short: 'Stream',
    channels: ['Twitch', 'Kick', 'YouTube', 'X', 'Discord', 'Bluesky'],
    hint: 'Go-live announcements. Twitch and Kick are route ready, credentials pending.',
    fields: [
      { key: 'stream_start', label: 'Start time', placeholder: '2027-01-14T19:00:00-05:00', max: 40 },
      { key: 'stream_title', label: 'Stream title', placeholder: 'Title shown on the stream', max: 140 },
      { key: 'stream_category', label: 'Category', placeholder: 'Software and Game Development', max: 120 },
      { key: 'stream_platforms', label: 'Platforms (via Restream)', placeholder: 'Twitch, YouTube, Kick', max: 200 },
      { key: 'restream_file_id', label: 'Restream Video Storage file ID (optional)', placeholder: 'UUID from Restream Video Storage', max: 100 },
      { key: 'stream_thumbnail_url', label: 'Thumbnail URL', placeholder: 'https://.../thumbnail.png', max: 500 },
    ],
    previewChannel: 'Twitch',
  },
  {
    id: 'music',
    label: 'Music/Podcast',
    short: 'Music',
    channels: ['Spotify', 'AppleMusic', 'YouTubeMusic', 'AmazonMusic', 'Tidal', 'Deezer', 'Pandora', 'YouTube', 'Instagram', 'TikTok'],
    hint: 'Release metadata for ONCE distribution and music socials.',
    fields: [
      { key: 'music_release_title', label: 'Release title', placeholder: 'Single, album or episode title', max: 200 },
      { key: 'music_artist', label: 'Artist', placeholder: 'Artist or podcast name', max: 200 },
      { key: 'music_isrc', label: 'ISRC (optional)', placeholder: 'PE-ABC-26-00001', max: 20 },
      { key: 'music_upc', label: 'UPC (optional)', placeholder: '012345678905', max: 20 },
      { key: 'music_release_date', label: 'Release date', placeholder: 'YYYY-MM-DD', max: 10 },
      { key: 'podcast_episode', label: 'Episode number (podcasts)', placeholder: '12', max: 10 },
      { key: 'music_track', label: 'Track', placeholder: 'Track name if different from the release', max: 200 },
      { key: 'music_platform_links', label: 'Platform links', placeholder: 'https://open.spotify.com/... https://music.apple.com/...', max: 1000 },
      { key: 'music_cover_url', label: 'Cover URL', placeholder: 'https://.../cover.jpg', max: 500 },
    ],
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
