import { PostlyPlatformPost, PostlyService, PostlyTargetPlatform } from '../services/postly.service';
import { updatePostlyMetadata, getPostlyMetadata, PostlyContent, FinalStatus, PostlyPublishStatus } from '../services/notion.service';
import {
  carouselNetworkIds,
  formatNetworkPlanLog,
  isVideoType,
  planPostlyCarousel,
  PostlyCarouselPlan,
  slidesToPostlyMedia,
} from '../services/postly-carousel';
import { summarizePostlyOutcome } from '../services/postly-outcome.service';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { postlyPlatformKey, resolveDefaultPostlyTargetPlatforms } from '../services/postly-targets.service';

export interface PublishPostlyParams {
  workspace_id: string;
  target_platforms: PostlyTargetPlatform[];
  content: PostlyContent;
  notion_page_id: string;
}

const POLLING_SCHEDULE_SECONDS = [30, 10, 20, 30, 40, 50, 60];

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const execFileAsync = promisify(execFile);

async function resolveVideoCoverKeyFrameSeconds(content: PostlyContent) {
  if (!isVideoType(content.media_type) || !content.media_url) return undefined;

  const parsedDuration = await resolveMp4DurationSeconds(content.media_url);
  if (parsedDuration) {
    const midpoint = Math.max(1, Math.floor(parsedDuration / 2));
    console.log(`[POSTLY-USE-CASE] Video duration ${parsedDuration.toFixed(2)}s from MP4 metadata; Pinterest cover keyframe ${midpoint}s`);
    return midpoint;
  }

  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      content.media_url,
    ], { timeout: 20000 });
    const duration = Number.parseFloat(stdout.trim());
    if (!Number.isFinite(duration) || duration <= 0) {
      console.warn(`[POSTLY-USE-CASE] Could not determine video duration from ffprobe output: ${stdout.trim()}`);
      return 1;
    }

    const midpoint = Math.max(1, Math.floor(duration / 2));
    console.log(`[POSTLY-USE-CASE] Video duration ${duration.toFixed(2)}s; Pinterest cover keyframe ${midpoint}s`);
    return midpoint;
  } catch (error: any) {
    console.warn(`[POSTLY-USE-CASE] ffprobe unavailable or failed; using Pinterest cover keyframe fallback 1s. ${error.message}`);
    return 1;
  }
}

async function resolveMp4DurationSeconds(url: string) {
  const chunks = await fetchMp4ProbeChunks(url);
  for (const chunk of chunks) {
    const duration = parseMp4DurationSeconds(chunk);
    if (duration) return duration;
  }
  return undefined;
}

async function fetchMp4ProbeChunks(url: string) {
  const chunkSize = 2 * 1024 * 1024;
  const chunks: Buffer[] = [];

  const firstChunk = await fetchRange(url, 0, chunkSize - 1).catch((error: any) => {
    console.warn(`[POSTLY-USE-CASE] Could not fetch MP4 first probe chunk: ${error.message}`);
    return undefined;
  });
  if (firstChunk) chunks.push(firstChunk);

  const contentLength = await fetchContentLength(url);
  if (contentLength && contentLength > chunkSize) {
    const lastChunk = await fetchRange(url, Math.max(0, contentLength - chunkSize), contentLength - 1).catch((error: any) => {
      console.warn(`[POSTLY-USE-CASE] Could not fetch MP4 last probe chunk: ${error.message}`);
      return undefined;
    });
    if (lastChunk) chunks.push(lastChunk);
  }

  return chunks;
}

async function fetchContentLength(url: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, { method: 'HEAD', signal: controller.signal });
    const value = response.headers.get('content-length');
    const parsed = value ? Number.parseInt(value, 10) : NaN;
    return Number.isFinite(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchRange(url: string, start: number, end: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url, {
      headers: { Range: `bytes=${start}-${end}` },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return Buffer.from(await response.arrayBuffer());
  } finally {
    clearTimeout(timeout);
  }
}

function parseMp4DurationSeconds(buffer: Buffer) {
  let searchFrom = 0;
  while (searchFrom < buffer.length) {
    const mvhdTypeOffset = buffer.indexOf('mvhd', searchFrom, 'ascii');
    if (mvhdTypeOffset === -1) return undefined;

    const versionOffset = mvhdTypeOffset + 4;
    if (versionOffset >= buffer.length) return undefined;

    const version = buffer.readUInt8(versionOffset);
    if (version === 0 && mvhdTypeOffset + 24 <= buffer.length) {
      const timescale = buffer.readUInt32BE(mvhdTypeOffset + 16);
      const duration = buffer.readUInt32BE(mvhdTypeOffset + 20);
      if (timescale > 0 && duration > 0) return duration / timescale;
    }
    if (version === 1 && mvhdTypeOffset + 36 <= buffer.length) {
      const timescale = buffer.readUInt32BE(mvhdTypeOffset + 24);
      const duration = Number(buffer.readBigUInt64BE(mvhdTypeOffset + 28));
      if (timescale > 0 && duration > 0) return duration / timescale;
    }

    searchFrom = mvhdTypeOffset + 4;
  }

  return undefined;
}

/**
 * Build platform_posts array for Postly. Postly expects each override to name
 * the target platform and carry caption text in `text_override`; putting text
 * inside `settings` makes the API parser fall back to PlatformIdentifier.none.
 */
export type PostlyPublishPayload = {
  text: string;
  media: Array<{ url: string; type: string }>;
  target_platforms: PostlyTargetPlatform[];
  platform_posts: PostlyPlatformPost[];
  plan: PostlyCarouselPlan;
};

export function buildPostlyPublishPayload(
  content: PostlyContent,
  targetPlatforms: PostlyTargetPlatform[],
  options: { pinterestCoverKeyFrame?: number } = {}
): PostlyPublishPayload {
  const identifiers = carouselNetworkIds(targetPlatforms.map(p => p.identifier));
  const plan = planPostlyCarousel(content.media || [], content.document, identifiers, content.unknown || []);
  const accepted = targetPlatforms.filter(p => plan.networks[p.identifier]?.status !== 'rejected');
  const platform_posts = buildPlatformPosts(content, accepted, plan, options.pinterestCoverKeyFrame);
  return {
    text: content.global_text,
    media: slidesToPostlyMedia(plan.slides),
    target_platforms: accepted,
    platform_posts,
    plan,
  };
}

function buildPlatformPosts(
  content: PostlyContent,
  targetPlatforms: PostlyTargetPlatform[],
  plan: PostlyCarouselPlan,
  pinterestCoverKeyFrame?: number
) {
  const targetIdentifiers = new Set(targetPlatforms.map(p => p.identifier));
  const out: PostlyPlatformPost[] = [];
  const firstCommentSettings = content.first_comment
    ? {
        auto_generate_first_comment: false,
        first_comment: content.first_comment,
      }
    : {};

  const push = (identifier: string, text_override?: string, settings: Record<string, any> = {}) => {
    if (!targetIdentifiers.has(identifier)) return;

    const cleanSettings: Record<string, any> = {};
    for (const [k, v] of Object.entries(settings)) {
      if (v !== undefined && v !== null && v !== '') cleanSettings[k] = v;
    }

    const cleanText = text_override?.trim();
    if (!cleanText && Object.keys(cleanSettings).length === 0) return;

    out.push({
      identifier,
      ...(cleanText ? { text_override: cleanText } : {}),
      settings: { identifier, ...cleanSettings },
    });
  };

  const instagramCount = plan.networks.instagram?.media.length ?? 0;
  const facebookCount = plan.networks.facebook?.media.length ?? 0;
  const linkedinContentType = plan.networks.linkedin?.content_type || 'regular';

  push('instagram', content.caption_instagram, {
    share_to_feed: true,
    share_as_story: false,
    share_as_reel: instagramCount === 1 && isVideoType(plan.networks.instagram?.media[0]?.type),
    add_first_comment: !!content.first_comment,
    ...firstCommentSettings,
  });
  push('facebook', content.caption_facebook, {
    share_to_feed: true,
    // Postly Linked Carousel needs a carousel[] with picture_url. Multi-photo is a regular feed post.
    share_as_carousel: false,
    share_as_story: false,
    share_as_reel: facebookCount === 1 && isVideoType(plan.networks.facebook?.media[0]?.type),
    ...firstCommentSettings,
  });
  push('linkedin', content.caption_linkedin, {
    content_type: linkedinContentType,
    feed_distribution: 'mainFeed',
    visibility: 'public',
    lifecycle_state: 'published',
    publish_with_author_account: false,
    enable_resharing: true,
    ...firstCommentSettings,
  });
  push('tiktok', content.caption_tiktok, {
    share_to_feed: true,
    share_as_story: false,
    privacy_level: 'PUBLIC_TO_EVERYONE',
    disable_duet: false,
    disable_stitch: false,
    disable_comment: false,
    brand_content_toggle: false,
    brand_organic_toggle: false,
    is_aigc: false,
  });
  push('threads', content.caption_threads, {
    reply_control: 'everyone',
    allow_quotes: true,
  });
  push('pinterest', content.pinterest_description, {
    title: content.pinterest_title,
    description: content.pinterest_description,
    create_idea_pin: false,
    allow_comments: true,
    allow_try_on: false,
    cover_image_key_frame_time: pinterestCoverKeyFrame,
  });
  push('youtube', content.youtube_caption, {
    title: content.youtube_title,
    privacy: 'Public',
    region_code: 'US',
    made_for_kids: false,
    embeddable: true,
    notify_subscribers: true,
    ...firstCommentSettings,
  });

  // Capability stubs: only emit when identifier is in resolved targets (env unchanged today).
  const socialFallback = content.global_text || content.caption_threads || content.caption_instagram;
  push('bluesky', socialFallback, {});
  push('telegram', socialFallback, {});
  push('x', socialFallback, {});

  for (const post of out) {
    const network = plan.networks[post.identifier];
    if (network && network.status !== 'rejected' && network.media.length > 0) {
      post.media_override = slidesToPostlyMedia(network.media);
    }
  }

  return out;
}

/** Post ID field: one `<network>: <real id>` line per published result. Diagnostics live in Postly Plan. */
export interface PostlyPlatformResult {
  platform_id?: string;
  platform_name: string;
  status: 'published' | 'failed' | 'pending';
  external_id?: string;
  url?: string;
  error?: string;
  published_at?: string;
}

/**
 * Legacy writers put plan and queue notes in `Post ID` (`accepted:`, `trimmed:`, `rejected:`,
 * `ERR:`, `queued:`...). None of those are external ids, so they are never parsed or merged.
 */
const LEGACY_ID_VALUE = /^(?:err|error|accepted|trimmed|rejected|unknown|queued|failed|pending|published|processing|skipped|dry-run)\b/i;

/** Free-form notes that contain a colon but are not `<network>: <id>`. */
const LEGACY_NOTE_LINE = /^(?:missing|auto queue started at|nota)\b/i;

/** A platform slug: one lowercase token, no spaces or prose. */
const PLATFORM_SLUG = /^[a-z][a-z0-9_-]*$/i;

/** Configured target keys by Postly platform id, so an upstream alias stays under its key. */
function configuredKeysByPlatformId(): Map<string, string> {
  const keys = new Map<string, string>();
  try {
    for (const target of resolveDefaultPostlyTargetPlatforms()) {
      keys.set(target.id, postlyPlatformKey(target.identifier));
    }
  } catch (error: any) {
    console.warn(`[POSTLY-USE-CASE] Could not read configured target platforms: ${error.message}`);
  }
  return keys;
}

/** The key a result is persisted under: its configured target key, else the alias table. */
function resultPlatformKey(result: PostlyPlatformResult, configured: Map<string, string>): string {
  return (
    (result.platform_id ? configured.get(result.platform_id) : undefined) ??
    postlyPlatformKey(result.platform_name)
  );
}

export function formatPostlyPostIds(results: PostlyPlatformResult[]): string {
  const configured = configuredKeysByPlatformId();
  return results
    .filter(result => result.external_id)
    .map(result => `${resultPlatformKey(result, configured)}: ${result.external_id}`)
    .join('\n');
}

/**
 * Existing `<network>: <id>` lines. Any well-formed platform slug is accepted so ids from a
 * platform later removed from the config survive a merge; legacy notes, prose, and status text
 * are rejected. The id must be a single token, which rules out free-form prose.
 */
export function parsePostlyPostIds(value: string): Map<string, string> {
  const ids = new Map<string, string>();
  for (const line of (value || '').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || LEGACY_NOTE_LINE.test(trimmed)) continue;
    const sep = trimmed.indexOf(':');
    if (sep <= 0) continue;
    const network = trimmed.slice(0, sep).trim();
    const id = trimmed.slice(sep + 1).trim();
    if (!PLATFORM_SLUG.test(network) || !id || /\s/.test(id) || LEGACY_ID_VALUE.test(id)) {
      continue;
    }
    ids.set(postlyPlatformKey(network), id);
  }
  return ids;
}

/**
 * Keep every previously stored real id and only overlay ids produced by this run, so a partial or
 * all-failed retry can never overwrite published ids with error or status text.
 */
export function mergePostlyPostIds(existing: string, results: PostlyPlatformResult[]): string {
  const ids = parsePostlyPostIds(existing);
  const configured = configuredKeysByPlatformId();
  for (const result of results) {
    if (!result.external_id) continue;
    ids.set(resultPlatformKey(result, configured), String(result.external_id));
  }
  return Array.from(ids, ([network, id]) => `${network}: ${id}`).join('\n');
}

/** Per-network outcome lines for `Postly Plan`; the only place errors and statuses are written. */
export function formatPostlyResultNotes(results: PostlyPlatformResult[]): string {
  return results
    .map(result => {
      const network = result.platform_name;
      if (result.status === 'published') {
        return `${network}: published id=${result.external_id || 'unknown'}${result.url ? ` url=${result.url}` : ''}`;
      }
      if (result.status === 'failed') {
        return `${network}: failed ${String(result.error || 'unknown error').slice(0, 200)}`;
      }
      return `${network}: pending`;
    })
    .join('\n');
}

export type StoredPostIdsRead = { ok: true; value: string } | { ok: false; error: string };

/**
 * Reads the stored `Post ID`, retrying once. A failed read stays tagged as failed: it must never
 * look like an empty field, or a retry would overwrite real ids that were still there.
 */
async function readStoredPostIds(notion_page_id: string): Promise<StoredPostIdsRead> {
  let lastError = 'read failed';
  for (let attempt = 0; attempt < 2; attempt++) {
    const read = await getPostlyMetadata(notion_page_id);
    if (read.ok) return { ok: true, value: read.post_id };
    lastError = read.error;
  }
  return { ok: false, error: lastError };
}

/**
 * Notion has no conditional write, so a read-merge-write must not interleave with another one for
 * the same page. This queue serializes callers inside this process; a second publisher process
 * can still race, so only one publisher should own a page at a time.
 */
const postIdWriteQueues = new Map<string, Promise<void>>();

async function withPostIdQueue<T>(pageId: string, task: () => Promise<T>): Promise<T> {
  const previous = postIdWriteQueues.get(pageId) ?? Promise.resolve();
  const run = previous.then(task, task);
  const settled = run.then(
    () => undefined,
    () => undefined
  );
  postIdWriteQueues.set(pageId, settled);
  void settled.then(() => {
    if (postIdWriteQueues.get(pageId) === settled) {
      postIdWriteQueues.delete(pageId);
    }
  });
  return run;
}

/**
 * Phase 6 writeback. `Postly Plan` carries the plan plus every status/error. `Post ID` only ever
 * holds real external ids and is merged with what Notion already has, so retries are additive.
 * When the stored value cannot be read, `Post ID` is omitted from the write and its stored value
 * stays untouched. Read-merge-write runs one call at a time per page.
 */
export async function persistPostlyResults(params: {
  notion_page_id: string;
  plan: PostlyCarouselPlan;
  results: PostlyPlatformResult[];
  postly_status: PostlyPublishStatus;
  final_status: FinalStatus;
  postly_url?: string;
  postly_error?: string;
  internal_post_id?: string;
}) {
  const plan = [formatNetworkPlanLog(params.plan), params.internal_post_id && `Postly: ${params.internal_post_id}`, formatPostlyResultNotes(params.results)]
    .filter(Boolean)
    .join('\n');

  return withPostIdQueue(params.notion_page_id, async () => {
    let postIds: string | undefined;
    let postIdSkipped = false;
    if (formatPostlyPostIds(params.results)) {
      const stored = await readStoredPostIds(params.notion_page_id);
      if (stored.ok) {
        postIds = mergePostlyPostIds(stored.value, params.results) || undefined;
      } else {
        postIdSkipped = true;
        console.warn(
          `[POSTLY-USE-CASE] Could not read the stored Post ID (${stored.error}); leaving Post ID untouched so real ids are never overwritten.`
        );
      }
    }

    const recorded = await updatePostlyMetadata(params.notion_page_id, {
      ...(params.postly_error !== undefined ? { postly_error: params.postly_error } : {}),
      postly_status: params.postly_status,
      postly_plan: plan,
      final_status: params.final_status,
      ...(params.postly_url ? { postly_url: params.postly_url } : {}),
      // Only a run with real ids touches Post ID; an all-failed retry leaves stored ids untouched.
      ...(postIds ? { post_id: postIds } : {}),
    });

    if (!recorded.success) throw new Error("Postly result write failed");
    return { post_ids: postIds, plan, post_id_skipped: postIdSkipped };
  });
}

export async function executePublishPostlyUseCase(params: PublishPostlyParams) {
  const postly = new PostlyService();
  const { notion_page_id, workspace_id, target_platforms, content } = params;
  let persistPlan = '';
  let submissionStarted = false;

  try {
    console.log(`[POSTLY-USE-CASE] Starting pipeline for Notion page: ${notion_page_id}`);
    console.log(`[POSTLY-USE-CASE] Target platforms (${target_platforms.length}): ${target_platforms.map(p => `${p.identifier}:${p.id}`).join(', ')}`);
    console.log(`[POSTLY-USE-CASE] Media: ${content.media_type} ${content.media_url} slides=${(content.media || []).length}`);

    // PHASE 2 first so the per-network plan is on Notion before Postly is called.
    const pinterestCoverKeyFrame = await resolveVideoCoverKeyFrameSeconds(content);
    const payload = buildPostlyPublishPayload(content, target_platforms, { pinterestCoverKeyFrame });
    persistPlan = formatNetworkPlanLog(payload.plan);

    const started = await updatePostlyMetadata(notion_page_id, {
      postly_error: '',
      postly_status: 'In progress',
      postly_plan: persistPlan,
    });

    if (!started.success) throw new Error('Could not record Postly attempt in Notion');
    console.log(`[POSTLY-USE-CASE] Phase 2: posting (${payload.platform_posts.length} per-platform overrides)`);
    logPublishDiagnostics(content, payload.target_platforms, payload.platform_posts);
    logCarouselPlan(payload.plan);

    if (payload.target_platforms.length === 0) {
      throw new Error('No Postly target accepted the media set');
    }

    submissionStarted = true;
    const acceptedPost = await postly.createPost({
      workspace: workspace_id,
      target_platforms: payload.target_platforms,
      text: payload.text,
      media: payload.media,
      platform_posts: payload.platform_posts,
    });

    console.log(`[POSTLY-USE-CASE] Post accepted. Waiting 3s to fetch its internal ID...`);
    await delay(3000);

    const matchUrl = payload.media[0]?.url || content.media_url;
    const createdPost = typeof acceptedPost?._id === 'string' && acceptedPost._id
      ? acceptedPost
      : findMatchingPost(await postly.listPosts(workspace_id), content.global_text, matchUrl);

    if (!createdPost || !createdPost._id) {
      throw new Error("Could not find the newly created post's ID in Postly via list matching.");
    }

    const internal_post_id = createdPost._id;
    persistPlan += `\nPostly: ${internal_post_id}`;
    await updatePostlyMetadata(notion_page_id, { postly_plan: persistPlan });
    console.log(`[POSTLY-USE-CASE] Post found. Internal ID: ${internal_post_id}`);
    logStoredPostDiagnostics('created/list', createdPost, target_platforms);

    // PHASE 3 — Polling loop
    let finalResults: any[] = [];
    let currentAttempt = 0;
    let isResolved = false;

    for (const waitTime of POLLING_SCHEDULE_SECONDS) {
      currentAttempt++;
      console.log(`[POSTLY-USE-CASE] Phase 3: wait ${waitTime}s before attempt ${currentAttempt}`);
      await delay(waitTime * 1000);

      const postStatus = await postly.getPost(workspace_id, internal_post_id);
      if (!postStatus) {
        console.warn(`[POSTLY-USE-CASE] Post ${internal_post_id} not found. Retrying...`);
        continue;
      }
      if (currentAttempt === 1) {
        logStoredPostDiagnostics('poll/first', postStatus, target_platforms);
      }

      // PHASE 4 — Normalize per-platform results
      finalResults = normalizePostlyResults(postStatus, payload.target_platforms);
      const unresolved = finalResults.filter(r => r.status === 'pending');
      if (unresolved.length === 0) {
        console.log(`[POSTLY-USE-CASE] All platforms resolved.`);
        isResolved = true;
        break;
      }
      console.log(`[POSTLY-USE-CASE] ${unresolved.length}/${finalResults.length} pending. Continuing...`);
    }

    // PHASE 5 — Fallback match
    if (!isResolved) {
      console.log(`[POSTLY-USE-CASE] Phase 5: fallback match`);
      const allPosts = await postly.listPosts(workspace_id);
      const match = allPosts.find((post: any) => post._id === internal_post_id);
      if (match) {
        logStoredPostDiagnostics('fallback/list', match, target_platforms);
        finalResults = normalizePostlyResults(match, payload.target_platforms);
        isResolved = finalResults.every(r => r.status !== 'pending');
      }
    }

    // PHASE 6 — Aggregate and update Notion
    const publishedResults = finalResults.filter(r => r.status === 'published');
    const outcome = summarizePostlyOutcome(finalResults, payload.target_platforms.length);

    // First IG URL goes to `Postly URL`; fallback to any first published URL
    const igResult = publishedResults.find(r => r.platform_name === 'instagram');
    const firstUrl = igResult?.url || publishedResults[0]?.url;

    await persistPostlyResults({
      notion_page_id,
      plan: payload.plan,
      results: finalResults,
      ...outcome,
      internal_post_id,
      postly_url: firstUrl,
    });


    console.log(`[POSTLY-USE-CASE] Pipeline finished. postly_status=${outcome.postly_status} final=${outcome.final_status}`);
    return { status: outcome.final_status, results: finalResults, attempts: currentAttempt };

  } catch (error: any) {
    console.error(`[POSTLY-USE-CASE] Critical failure:`, error);
    await updatePostlyMetadata(notion_page_id, {
      ...(persistPlan ? { postly_plan: persistPlan } : {}),
      postly_status: submissionStarted ? 'In progress' : 'Failed',
      final_status: submissionStarted ? 'In progress' : 'Error',
      postly_error: submissionStarted
        ? 'Resultado no confirmado tras enviar a Postly. Consultar el post existente antes de reintentar; puede haber destinos publicados.'
        : 'No se envió a Postly. Falló la preparación del contenido; revisar los campos y medios.',
    });
    throw error;
  }
}

function normalizePostlyResults(post: any, target_platforms: PostlyTargetPlatform[]) {
  const results: any[] = [];
  const platforms = post.target_platforms || [];

  for (const targetPlatform of target_platforms) {
    const platformData = platforms.find((p: any) => p.id === targetPlatform.id);
    if (!platformData) {
      results.push({
        platform_id: targetPlatform.id,
        platform_name: targetPlatform.identifier,
        status: 'pending',
        error: 'Platform not yet present in Postly response',
      });
      continue;
    }
    const platformName = platformData.target || targetPlatform.identifier;

    if (platformData.success_responses && platformData.success_responses.length > 0) {
      const resp = platformData.success_responses[0];
      results.push({
        platform_id: targetPlatform.id,
        platform_name: platformName,
        status: 'published',
        external_id: resp.post_id || resp.media_id || resp.uri,
        url: resp.uri,
        published_at: resp.published_at,
      });
    } else if (platformData.error_responses && platformData.error_responses.length > 0) {
      results.push({
        platform_id: targetPlatform.id,
        platform_name: platformName,
        status: 'failed',
        error: platformData.error_responses[0].message,
      });
    } else {
      results.push({ platform_id: targetPlatform.id, platform_name: platformName, status: 'pending' });
    }
  }
  return results;
}

function logPublishDiagnostics(
  content: PostlyContent,
  targetPlatforms: PostlyTargetPlatform[],
  platformPosts: Array<{ identifier: string; text_override?: string; settings?: Record<string, any> }>
) {
  const contentFields = {
    queue: {
      brand: content.brand || undefined,
      select: content.select || undefined,
      source_url_host: content.source_url ? safeHost(content.source_url) : undefined,
    },
    captions: {
      instagram: content.caption_instagram.length,
      facebook: content.caption_facebook.length,
      linkedin: content.caption_linkedin.length,
      tiktok: content.caption_tiktok.length,
      threads: content.caption_threads.length,
      pinterest_title: content.pinterest_title.length,
      pinterest_description: content.pinterest_description.length,
      youtube_title: content.youtube_title.length,
      youtube_caption: content.youtube_caption.length,
      first_comment: content.first_comment.length,
      global_text: content.global_text.length,
    },
    media: {
      type: content.media_type,
      has_url: !!content.media_url,
      slide_count: (content.media || []).length,
      has_document: !!content.document,
      url_host: content.media_url ? safeHost(content.media_url) : undefined,
    },
  };
  console.log(`[POSTLY-USE-CASE] Content fields: ${JSON.stringify(contentFields)}`);
  console.log(`[POSTLY-USE-CASE] Requested targets: ${targetPlatforms.map(p => `${p.identifier}:${p.id}`).join(', ')}`);
  console.log(`[POSTLY-USE-CASE] Platform override fields: ${platformPosts.map(p => {
    const settingKeys = Object.keys(p.settings || {}).sort().join('|');
    return `${p.identifier}{text=${!!p.text_override};settings=${settingKeys}}`;
  }).join(', ')}`);
}

function logCarouselPlan(plan: PostlyCarouselPlan) {
  const networks = Object.values(plan.networks).map(network => ({
    identifier: network.identifier,
    status: network.status,
    reason: network.reason,
    kept: network.media.length,
    dropped: network.dropped.length,
    content_type: network.content_type,
  }));
  console.log(`[POSTLY-USE-CASE] Carousel plan: slides=${plan.slides.length} document=${!!plan.document} networks=${JSON.stringify(networks)}`);
}

function logStoredPostDiagnostics(stage: string, post: any, requestedTargets: PostlyTargetPlatform[]) {
  const returnedTargets = post.target_platforms || [];
  const returnedTargetIds = new Set(returnedTargets.map((p: any) => p.id));
  const missingTargets = requestedTargets.filter(target => !returnedTargetIds.has(target.id));
  const mediaFields = (post.media || []).map((media: any) => Object.keys(media || {}).sort());
  const platformPostFields = (post.platform_posts || []).map((platformPost: any) => ({
    identifier: platformPost.identifier,
    fields: Object.keys(platformPost || {}).sort(),
    settings: Object.keys(platformPost.settings || {}).sort(),
  }));

  console.log(`[POSTLY-USE-CASE] Stored post diagnostics (${stage}): requested=${requestedTargets.length} returned=${returnedTargets.length} platform_posts=${(post.platform_posts || []).length}`);
  console.log(`[POSTLY-USE-CASE] Stored targets (${stage}): ${returnedTargets.map((p: any) => `${p.target || '?'}:${p.id}:${p.name || ''}`).join(', ')}`);
  console.log(`[POSTLY-USE-CASE] Stored media fields (${stage}): ${JSON.stringify(mediaFields)}`);
  console.log(`[POSTLY-USE-CASE] Stored platform_post fields (${stage}): ${JSON.stringify(platformPostFields)}`);

  if (missingTargets.length > 0) {
    console.warn(`[POSTLY-USE-CASE] Missing returned targets (${stage}): ${missingTargets.map(p => `${p.identifier}:${p.id}`).join(', ')}`);
  }

  const pinterestPost = (post.platform_posts || []).find((p: any) => p.identifier === 'pinterest');
  if (pinterestPost && !Object.prototype.hasOwnProperty.call(pinterestPost.settings || {}, 'cover_image_key_frame_time')) {
    console.warn(`[POSTLY-USE-CASE] Pinterest settings stored without cover_image_key_frame_time (${stage}). Available settings: ${Object.keys(pinterestPost.settings || {}).sort().join(', ')}`);
  }
}

function safeHost(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return 'invalid-url';
  }
}

function findMatchingPost(posts: any[], text: string, media_url?: string) {
  return posts.find(post => {
    const textMatch = post.text && text && post.text.includes(text.substring(0, 50));
    const mediaMatch =
      media_url && post.media && post.media.some((m: any) => m.remote_url === media_url || m.url === media_url);
    return textMatch || mediaMatch;
  });
}
