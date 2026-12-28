const limits: Record<string, number> = {
  X: 280,
  Bluesky: 300,
  Threads: 500,
  Mastodon: 500,
  Instagram: 2200,
  TikTok: 2200,
  LinkedIn: 3000,
  Facebook: 63206,
  Reddit: 40000,
};
type CaptionOptions = {
  title?: string;
  subreddit?: string;
  tags?: string[];
  connectorId?: string;
};
export function validateChannelCaption(
  channelId: string,
  caption: string,
  options: CaptionOptions = {},
) {
  const errors: string[] = [];
  const warnings: string[] = [];
  const maxChars = Object.hasOwn(limits, channelId) ? limits[channelId] : null;
  const charCount = Array.from(caption).length;
  const parts =
    options.connectorId === 'typefully'
      ? caption.replace(/\r\n/g, '\n').split('\n\n\n\n')
      : [caption];
  if (maxChars && parts.some((part) => Array.from(part).length > maxChars))
    errors.push('Shorten each post to ' + maxChars + ' characters or fewer.');
  if (parts.length > 1 && parts.some((part) => !part.trim()))
    errors.push('Remove empty thread posts.');
  if (
    /\[\s*(?:embed\s+video|todo|tbd|link)\s*\]|\{\{[\s\S]*?\}\}/i.test(
      [caption, options.title, ...(options.tags ?? [])].join('\n'),
    )
  )
    errors.push('Replace placeholder text with final copy or a real link.');
  if (channelId === 'Reddit') {
    if (!options.title?.trim() || Array.from(options.title).length > 300)
      errors.push('Provide a Reddit title of 1 to 300 characters.');
    if (!/^\w+$/.test(options.subreddit?.trim().replace(/^\/?r\//i, '') ?? ''))
      errors.push('Choose a valid subreddit.');
  }
  if (channelId === 'Devto' || channelId === 'Dev.to') {
    if (!caption.trim()) errors.push('Add a Markdown body.');
    const tags = options.tags ?? [];
    if (!tags.length || tags.length > 4 || tags.some((t) => !t.trim()))
      errors.push('Provide one to four non-empty Dev.to tags.');
  }
  if (options.connectorId === 'composio_linkedin')
    warnings.push('LinkedIn mentions render as plain text.');
  if (
    channelId === 'TikTok' &&
    options.connectorId === 'postiz' &&
    charCount > 2000
  )
    errors.push('Shorten the Postiz TikTok caption to 2000 characters.');
  return {
    channelId,
    charCount,
    maxChars,
    valid: !errors.length,
    errors,
    warnings,
  };
}
