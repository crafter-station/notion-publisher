export function redditPreview(
  title: string,
  body: string,
  settings: Record<string, string>,
) {
  const postTitle = settings.reddit_title || title;
  const community = (settings.reddit_subreddit || '')
    .trim()
    .replace(/^\/?r\//i, '');
  const kind = settings.reddit_kind || (settings.reddit_link ? 'link' : 'self');
  const issues: string[] = [];
  if (!postTitle.trim()) issues.push('Add a title.');
  if (Array.from(postTitle).length > 300)
    issues.push('Title exceeds 300 characters.');
  if (!community) issues.push('Choose a community.');
  else if (!/^[A-Za-z0-9_]+$/.test(community))
    issues.push('Enter the community name instead of its URL.');
  let url: string | null = null;
  let domain = '';
  if (kind === 'link') {
    try {
      const parsed = new URL(settings.reddit_link || '');
      if (
        !['http:', 'https:'].includes(parsed.protocol) ||
        parsed.username ||
        parsed.password
      )
        throw new Error();
      url = parsed.href;
      domain = parsed.hostname;
    } catch {
      issues.push('Add a valid HTTP(S) link without credentials.');
    }
  } else {
    if (!body.trim()) issues.push('Add post text.');
    if (Array.from(body).length > 40000)
      issues.push('Text exceeds 40,000 characters.');
  }
  if (
    settings.reddit_flair &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      settings.reddit_flair.trim(),
    )
  )
    issues.push(
      'Enter a flair template ID from this community.',
    );
  return { title: postTitle, body, community, kind, url, domain, issues };
}
