export const redditSettings = {
  reddit_title: { notion: 'Reddit Title', type: 'rich_text', max: 300 },
  reddit_subreddit: { notion: 'Reddit Subreddit', type: 'rich_text', max: 100 },
  reddit_kind: { notion: 'Reddit Post Type', type: 'select', max: 4 },
  reddit_link: { notion: 'Reddit Link URL', type: 'url', max: 2000 },
  reddit_flair: { notion: 'Reddit Flair ID', type: 'rich_text', max: 100 },
} as const;
// Local preview metadata is never projected onto unrelated Notion properties.
const previewFields: Record<string, number> = {
  mastodon_visibility: 12,
  devto_tags: 300,
  postiz_variant_LinkedIn: 32,
  postiz_variant_Instagram: 32,
  tiktok_method: 20,
  tiktok_privacy: 40,
  tiktok_ai: 3,
  medium_subtitle: 250,
  medium_tags: 300,
  hashnode_tags: 300,
  hashnode_publication: 120,
  ghost_tags: 300,
  substack_subtitle: 250,
  producthunt_tagline: 120,
  producthunt_topics: 200,
  producthunt_maker_comment: 2000,
  hn_url: 2000,
  lemmy_community: 120,
  discord_channel: 120,
  slack_channel: 120,
  pinterest_board: 120,
  listmonk_list: 120,
  listmonk_preview: 300,
  gumroad_price_cents: 10,
  gumroad_tags: 500,
  github_repo: 140,
  github_tag: 128,
  event_start: 40,
  event_end: 40,
  event_location: 500,
};
export function parseChannelSettings(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Los campos de canal deben ser un objeto.');
  const entries = Object.entries(value);
  for (const [key, field] of entries) {
    if (
      Object.hasOwn(previewFields, key) &&
      typeof field === 'string' &&
      field.length <= previewFields[key]
    )
      continue;
    const spec = redditSettings[key as keyof typeof redditSettings];
    if (
      !Object.hasOwn(redditSettings, key) ||
      typeof field !== 'string' ||
      Array.from(field).length > spec.max
    )
      throw new Error('Campo de canal desconocido o demasiado largo: ' + key);
    if (key === 'reddit_kind' && !['', 'self', 'link'].includes(field))
      throw new Error('El tipo de Reddit debe ser self o link.');
    if (key === 'reddit_link' && field) {
      let url: URL;
      try {
        url = new URL(field);
      } catch {
        throw new Error('El enlace de Reddit debe ser una URL HTTP(S).');
      }
      if (
        !['http:', 'https:'].includes(url.protocol) ||
        url.username ||
        url.password
      )
        throw new Error(
          'El enlace de Reddit debe ser una URL HTTP(S) sin credenciales.',
        );
    }
  }
  return Object.fromEntries(
    entries.filter(([, field]) => field !== ''),
  ) as Record<string, string>;
}
