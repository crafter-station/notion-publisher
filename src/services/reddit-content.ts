import { PUBLISHER_PROPERTY_NAMES as PN } from '../config/schema';
import { createPropertyReader } from '../readers/props';

export type ComposioRedditKind = 'self' | 'link';

export interface ComposioRedditContent {
  title: string;
  body: string;
  subreddit: string;
  link_url: string;
  kind: ComposioRedditKind;
  flair_id: string;
  channels: string[];
  composio_user_id: string;
  composio_connected_account_id: string;
  is_complete: boolean;
  missing: string[];
}

function normalizeSubreddit(raw: string): string {
  return raw.trim().replace(/^r\//i, '');
}

/**
 * Publisher Composio + Reddit props → create payload.
 * kind: explicit option, else link if Reddit Link URL / Image / Screenshot, else self.
 */
export function extractComposioRedditContent(
  props: any,
  options: { kind?: ComposioRedditKind; defaultSubreddit?: string } = {}
): ComposioRedditContent {
  const r = createPropertyReader(props || {});
  const missing: string[] = [];
  const title = r.richText(PN.redditTitle) || r.title(PN.name) || '';
  // Empty Notion overrides inherit Caption, matching the web Notion adapter.
  const body = r.richText(PN.redditBody) || r.richText(PN.caption);
  const subreddit =
    normalizeSubreddit(r.richText(PN.redditSubreddit)) ||
    normalizeSubreddit(options.defaultSubreddit || '');
  const linkFromProp = r.url(PN.redditLinkUrl);
  const mediaUrl = r.fileUrl(PN.image) || r.fileUrl(PN.screenshot) || '';
  const link_url = linkFromProp || mediaUrl;
  const channels = r.multiSelect(PN.channels);
  const composio_user_id = r.richText(PN.composioUserId);
  const composio_connected_account_id = r.richText(PN.composioConnectedAccountId);

  const storedKind = r.select(PN.redditPostType);
  if (storedKind && !['self', 'link'].includes(storedKind)) missing.push('Reddit Post Type must be self or link');
  const explicitKind = options.kind || (['self', 'link'].includes(storedKind) ? storedKind as ComposioRedditKind : undefined);
  const flair_id = r.richText(PN.redditFlairId).trim();
  let kind: ComposioRedditKind = explicitKind || (link_url ? 'link' : 'self');
  if (explicitKind === 'link' && !link_url) {
    missing.push('Reddit Link URL (or Image / Screenshot) for kind=link');
  }
  if (explicitKind === 'self' && !body) {
    missing.push('Reddit Body (or Caption) for kind=self');
  }
  if (!explicitKind) {
    if (kind === 'link' && !link_url) kind = 'self';
    if (kind === 'self' && !body && link_url) kind = 'link';
  }

  if (!title.trim()) missing.push('Reddit Title (or Name)');
  if (Array.from(title).length > 300) missing.push('Reddit Title must be at most 300 characters');
  if (subreddit && !/^[A-Za-z0-9_]+$/.test(subreddit)) missing.push('Reddit Subreddit must be a community name, not a URL');
  if (kind === 'self' && Array.from(body).length > 40000) missing.push('Reddit Body must be at most 40000 characters');
  if (kind === 'link' && link_url) {
    try {
      const parsed = new URL(link_url);
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error();
    } catch { missing.push('Reddit Link URL must be an HTTP(S) URL without credentials'); }
  }
  if (flair_id && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(flair_id)) missing.push('Reddit Flair ID must be a flair template UUID for this subreddit');
  if (!subreddit) missing.push('Reddit Subreddit (or COMPOSIO_REDDIT_SUBREDDIT)');
  if (kind === 'self' && !body) missing.push('Reddit Body (or Caption)');
  if (kind === 'link' && !link_url) missing.push('Reddit Link URL (or Image / Screenshot)');

  return {
    title,
    body,
    subreddit,
    link_url,
    kind,
    flair_id,
    channels,
    composio_user_id,
    composio_connected_account_id,
    is_complete: missing.length === 0,
    missing,
  };
}
