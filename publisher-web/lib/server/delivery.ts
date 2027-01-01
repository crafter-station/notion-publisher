import { env } from 'cloudflare:workers';
import {
  normalizeEvent,
  eventErrors,
  eventbritePayload,
  lumaPayload,
  meetupPayload,
  missingEventIdentifiers,
} from '../event-fanout';
import { compilePostizDryRunPayload } from '../postiz-dry-run';
import { redditPreview } from '../reddit-preview';
import { restreamPreview } from '../restream-preview';
import { resolveFirstComment } from '../channel-settings';
import { configuration, type DeliveryTarget } from './delivery-target';
import { socialAdapter } from './social-adapter-registry';
import { SocialAdapterError } from '../social-adapter-contract';
import {
  DeliveryError,
  identifier,
  jsonRequest,
  postly,
  record,
  setting,
  typefully,
  uploadBytes,
} from './delivery-transport';
import { publishZernioPost } from './zernio/posts';
import { usesNativeSchedule } from './zernio/register';

import { groupMediaByPost, parsePostMedia, POST_MEDIA_KEY } from '../post-media';

export { resolveTarget, type DeliveryTarget } from './delivery-target';

export type DeliveryContent = {
  title: string;
  text: string;
  mediaIds: string[];
  settings?: Record<string, string>;
  event?: Record<string, unknown>;
  scheduledAt?: string | null;
};
type Outcome = {
  status: 'sent' | 'failed' | 'unknown' | 'manual' | 'scheduled';
  receipt?: string;
  error?: string;
};

function receipt(value: unknown) {
  const id = identifier(value);
  if (!id)
    throw new DeliveryError(
      'No receipt returned. Check the provider account.',
      true,
    );
  return id;
}

async function mediaObject(workspace: string, id: string) {
  const bucket = (env as unknown as { BUCKET?: R2Bucket }).BUCKET;
  if (!bucket) throw new DeliveryError('Missing key: BUCKET');
  if (![workspace, id].every((part) => /^[\w-]{1,100}$/.test(part)))
    throw new DeliveryError('Invalid attachment.');
  const object = await bucket.get('private-media/' + workspace + '/' + id);
  const mime = object?.customMetadata?.declaredType;
  if (
    !object ||
    !object.size ||
    !mime ||
    object.customMetadata?.workspaceId !== workspace ||
    object.customMetadata.assetId !== id
  )
    throw new DeliveryError('Private attachment unavailable: ' + id);
  if (!/^(image|video)\/[\w.+-]+$/.test(mime))
    throw new DeliveryError('Unsupported attachment type: ' + mime);
  const extension = mime.split('/')[1].split('+')[0];
  return {
    body: object.body as unknown as BodyInit,
    size: object.size,
    type: mime,
    file_name: id + '.' + extension,
  };
}

async function publishTypefully(
  workspace: string,
  target: DeliveryTarget,
  content: DeliveryContent,
  key: string,
) {
  const headers = { Authorization: 'Bearer ' + key };
  const base = typefully + '/' + target.accountId;
  const posts = content.text
    .replace(/\r\n/g, '\n')
    .split('\n\n\n\n')
    .map((text) => ({ text }));
  if (posts.some((post) => !post.text.trim()))
    throw new DeliveryError('Finish every post in the thread.');
  // #187: each attachment goes to the post it was attached to (post_media);
  // attachments without an assignment stay on the first post.
  const groups = groupMediaByPost(content.mediaIds, parsePostMedia(content.settings?.[POST_MEDIA_KEY]), posts.length);
  for (const [index, group] of groups.entries()) {
    const ids: string[] = [];
    for (const id of group) {
      const file = await mediaObject(workspace, id);
      const session = record(
        await jsonRequest(base + '/media/upload', headers, {
          file_name: file.file_name,
        }),
      );
      const mediaId = receipt(session.media_id);
      await uploadBytes(session.upload_url, file.body);
      ids.push(mediaId);
    }
    if (ids.length) Object.assign(posts[index], { media_ids: ids });
  }
  const result = record(
    await jsonRequest(base + '/drafts', headers, {
      draft_title: content.title || undefined,
      platforms: { [target.channel.toLowerCase()]: { enabled: true, posts } },
      publish_at: 'now',
    }),
  );
  if (result.status === 'draft' || result.status === 'failed')
    throw new DeliveryError(
      'Verify the draft on Typefully. Publication was not confirmed.',
      true,
    );
  return receipt(result.id);
}

async function publishPostly(
  workspace: string,
  target: DeliveryTarget,
  content: DeliveryContent,
  key: string,
  scope: string,
) {
  const headers = { 'X-API-Key': key };
  const { channel, accountId } = target;
  if (
    !content.mediaIds.length &&
    ['Instagram', 'TikTok', 'YouTube', 'Pinterest'].includes(channel)
  )
    throw new DeliveryError(channel + ' requires attached media.');
  if (
    channel === 'YouTube' &&
    (content.mediaIds.length !== 1 || !content.title.trim())
  )
    throw new DeliveryError('YouTube requires one video and a title.');
  const media = [];
  for (const id of content.mediaIds) {
    const { body, ...metadata } = await mediaObject(workspace, id);
    if (channel === 'YouTube' && !metadata.type.startsWith('video/'))
      throw new DeliveryError('YouTube requires a video.');
    const start = record(
      await jsonRequest(postly + '/files/upload-session', headers, {
        ...metadata,
        workspace_id: scope,
      }),
    );
    const session = record(start.data);
    if (
      !session.file_path ||
      session.type !== metadata.type ||
      session.size !== metadata.size
    )
      throw new DeliveryError('Invalid Postly upload session.', true);
    await uploadBytes(session.upload_url, body, metadata.type);
    const finish = record(
      await jsonRequest(postly + '/files/upload-session/complete', headers, {
        file_path: session.file_path,
      }),
    );
    const { url, type } = record(finish.data);
    if (
      typeof url !== 'string' ||
      !url.startsWith('https://') ||
      typeof type !== 'string' ||
      !type
    )
      throw new DeliveryError('Postly has not confirmed the upload.', true);
    media.push({ url, type });
  }
  const first = resolveFirstComment(content.settings, channel);
  const network = channel.toLowerCase();
  const result = record(
    await jsonRequest(postly + '/posts', headers, {
      workspace: scope,
      text: content.text,
      media,
      target_platforms: accountId,
      publishing_mode: 'publish_now',
      ...(first || channel === 'YouTube'
        ? {
            platform_posts: [
              {
                identifier: network,
                settings: {
                  identifier: network,
                  ...(first ? { first_comment: first } : {}),
                  ...(channel === 'YouTube' ? { title: content.title } : {}),
                },
              },
            ],
          }
        : {}),
    }),
  );
  const data = record(result.data);
  return receipt(data._id ?? data.id);
}

async function publishEvent(
  target: DeliveryTarget,
  content: DeliveryContent,
  key: string,
) {
  const s = content.settings ?? {};
  const event = normalizeEvent(
    content.event ?? {
      title: content.title,
      description: content.text,
      start: s.event_start,
      end: s.event_end,
      venue: s.event_location,
    },
  );
  const errors = eventErrors(event);
  if (errors.length) throw new DeliveryError(errors.join(' '));
  const headers = { Authorization: 'Bearer ' + key };
  if (target.provider === 'eventbrite') {
    if (event.venue || event.coverUrl || !event.onlineUrl)
      throw new DeliveryError(
        'Eventbrite supports online events without a cover here. Enter the online URL and clear the venue and cover.',
      );
    if (
      !event.tickets.length ||
      event.tickets.some(
        (t) =>
          !Number.isSafeInteger(t.quantity) ||
          Number(t.quantity) < 1 ||
          t.price < 0,
      )
    )
      throw new DeliveryError(
        'Add a ticket with a positive quantity for Eventbrite.',
      );
    const payload = eventbritePayload(event);
    const base = 'https://www.eventbriteapi.com/v3/';
    const created = record(
      await jsonRequest(
        base +
          'organizations/' +
          encodeURIComponent(target.accountId) +
          '/events/',
        headers,
        { event: payload.event },
      ),
    );
    const id = receipt(created.id);
    // A later failure must not replay event creation.
    try {
      for (const ticket_class of payload.ticket_classes)
        await jsonRequest(base + 'events/' + id + '/ticket_classes/', headers, {
          ticket_class,
        });
      const result = record(
        await jsonRequest(base + 'events/' + id + '/publish/', headers, {}),
      );
      if (result.published !== true) throw new DeliveryError('Not published.');
    } catch {
      throw new DeliveryError(
        'Eventbrite event ' +
          id +
          ' exists. Verify tickets and publication on Eventbrite.',
        true,
      );
    }
    return id;
  }
  if (event.tickets.some((t) => t.price > 0))
    throw new DeliveryError(
      'Paid ticket setup requires manual handoff on this provider.',
    );
  if (target.provider === 'luma') {
    const result = record(
      await jsonRequest(
        'https://public-api.luma.com/v1/events/create',
        { 'x-luma-api-key': key },
        lumaPayload(event),
      ),
    );
    return receipt(result.id ?? result.api_id);
  }
  const missing = missingEventIdentifiers(event, 'Meetup');
  if (missing.length)
    throw new DeliveryError(
      'Enter ' + missing.map((x) => x.label).join(', ') + '.',
    );
  const payload = meetupPayload(event);
  Object.assign(payload.variables.input, { publishStatus: 'PUBLISHED' });
  if (event.onlineUrl)
    Object.assign(payload.variables.input, {
      onlineVenue: { url: event.onlineUrl },
    });
  const result = record(
    await jsonRequest('https://api.meetup.com/gql-ext', headers, payload),
  );
  const mutation = record(record(result.data).createEvent);
  if (
    Array.isArray(mutation.errors) &&
    mutation.errors.length &&
    !mutation.event
  )
    throw new DeliveryError(
      'Meetup rejected the event. Check the group and event information.',
    );
  return receipt(record(mutation.event).id);
}

async function publish(
  workspace: string,
  target: DeliveryTarget,
  content: DeliveryContent,
) {
  const { provider, channel, accountId } = target;
  const { title, text, settings: s = {} } = content;
  const { key, scope, url, suffix } = configuration(target);
  const headers = { Authorization: 'Bearer ' + key };
  if (
    content.mediaIds.length &&
    !['typefully', 'postly', 'zernio', 'buffer', 'metricool'].includes(provider)
  )
    throw new DeliveryError(
      'Attached media is unsupported by ' + provider + '. Nothing was sent.',
    );
  if (
    !text.trim() &&
    !content.event &&
    !content.mediaIds.length &&
    provider !== 'restream'
  )
    throw new DeliveryError('Add post text.');
  if (provider !== 'postly' && resolveFirstComment(s, channel))
    throw new DeliveryError('First comments require Postly or manual handoff.');
  switch (provider) {
    case 'typefully':
      return publishTypefully(workspace, target, content, key);
    case 'postly':
      return publishPostly(workspace, target, content, key, scope);
    case 'zernio':
      return publishZernioPost(workspace, target, content, key, mediaObject);
    case 'luma':
    case 'eventbrite':
    case 'meetup':
      return publishEvent(target, content, key);
    case 'restream': {
      const fileId = s.restream_file_id;
      const request = restreamPreview({
        title,
        description: text,
        settings: s,
        source: fileId ? 'file' : 'encoder',
        fileId,
      });
      if (request.issues.length)
        throw new DeliveryError(request.issues.join(', '));
      const result = record(
        await jsonRequest(request.url, headers, request.body),
      );
      return receipt(result.id ?? result.eventId ?? result.uuid);
    }
    case 'postiz': {
      const compiled = compilePostizDryRunPayload({
        channelId: channel,
        title,
        text,
        integrationId: accountId,
        settings: { ...s, ['postiz_variant_' + channel]: target.variant ?? '' },
      });
      if (compiled.issues.length)
        throw new DeliveryError(compiled.issues.join(', '));
      const result = await jsonRequest(
        url + '/posts',
        { Authorization: key },
        { ...compiled.payload, type: 'now' },
      );
      return receipt(
        Array.isArray(result) ? record(result[0]).postId : record(result).id,
      );
    }
    case 'composio_reddit': {
      const post = redditPreview(title, text, s);
      if (post.issues.length) throw new DeliveryError(post.issues.join(' '));
      const result = record(
        await jsonRequest(
          'https://backend.composio.dev/api/v3.1/tools/execute/REDDIT_CREATE_REDDIT_POST',
          { 'x-api-key': key },
          {
            user_id: scope,
            connected_account_id: accountId,
            version: '20260724_00',
            arguments: {
              subreddit: post.community,
              title: post.title,
              kind: post.kind,
              flair_id: s.reddit_flair,
              ...(post.url ? { url: post.url } : { text }),
            },
          },
        ),
      );
      const data = record(result.data);
      const reddit = record(record(data.json).data);
      const errors = record(data.json).errors;
      if (Array.isArray(errors) && errors.length && !reddit.id && !reddit.name)
        throw new DeliveryError(
          'Reddit rejected this submission. Check the community and flair.',
        );
      if (result.successful !== true)
        throw new DeliveryError(
          'Composio could not confirm the Reddit post.',
          true,
        );
      return receipt(
        reddit.id ?? reddit.name ?? data.id ?? data.name ?? result.log_id,
      );
    }
    case 'native_dailydev': {
      const link = s.dailydev_url || text.match(/https?:\/\/[^\s)]+/)?.[0];
      const path = scope ? '/squads/' + encodeURIComponent(scope) : '/profile';
      const body = link
        ? { url: link, commentary: text }
        : { title, content: text, imageUrl: s.dailydev_image_url };
      const result = record(
        await jsonRequest(
          'https://api.daily.dev/public/v1' + path + '/posts',
          headers,
          body,
        ),
      );
      return receipt(
        result.id ?? record(result.data).id ?? record(result.post).id,
      );
    }
    case 'native_devto': {
      const tags = s.devto_tags
        ?.split(',')
        .map((tag) => tag.trim())
        .filter(Boolean);
      const result = record(
        await jsonRequest(
          'https://dev.to/api/articles',
          { 'api-key': key },
          { article: { title, body_markdown: text, tags, published: true } },
        ),
      );
      return receipt(result.id);
    }
    case 'native_mastodon': {
      const result = record(
        await jsonRequest(url + '/api/v1/statuses', headers, {
          status: text,
          visibility: s.mastodon_visibility,
        }),
      );
      return receipt(result.id);
    }
    case 'native_x': {
      const result = record(
        await jsonRequest('https://api.x.com/2/tweets', headers, { text }),
      );
      return receipt(record(result.data).id);
    }
    case 'native_telegram': {
      const result = record(
        await jsonRequest(
          'https://api.telegram.org/bot' + key + '/sendMessage',
          {},
          { chat_id: scope, text },
        ),
      );
      return receipt(record(result.result).message_id);
    }
    case 'skool': {
      const result = record(
        await jsonRequest(
          'https://api.myskool.xyz/v1/groups/' +
            encodeURIComponent(scope) +
            '/posts',
          headers,
          { title, content: text },
        ),
      );
      return receipt(result.id ?? record(result.data).id);
    }
    case 'buffer':
    case 'metricool': {
      const adapter = socialAdapter(provider);
      if (!adapter) throw new DeliveryError('Unsupported publishing provider.');
      const media = publicAdapterMedia(content);
      if (content.mediaIds.length && !media.length)
        throw new DeliveryError(
          adapter.docs.label +
            ' needs a public HTTPS media URL (media_public_urls). Private library files cannot be uploaded.',
        );
      try {
        const published = await adapter.publish(
          jsonRequest,
          {
            ['BUFFER_API_KEY' + suffix]: key,
            ['METRICOOL_API_TOKEN' + suffix]: key,
            ['METRICOOL_USER_ID' + suffix]: scope,
            ['METRICOOL_BLOG_ID' + suffix]: setting(
              'METRICOOL_BLOG_ID' + suffix,
              false,
            ),
          },
          suffix,
          {
            text,
            title,
            channel,
            accountId,
            variant: target.variant,
            scheduledAt: content.scheduledAt,
            media,
          },
        );
        const id = String(published.id ?? '').trim();
        if (!id || id.length > 200 || /\s/.test(id))
          throw new DeliveryError(
            'No receipt returned. Check the provider account.',
            true,
          );
        return id;
      } catch (error) {
        if (error instanceof SocialAdapterError)
          throw new DeliveryError(error.message, error.unknownOutcome);
        throw error;
      }
    }
    default:
      throw new DeliveryError('Unsupported publishing provider.');
  }
}

function publicAdapterMedia(content: DeliveryContent) {
  const raw = content.settings?.media_public_urls ?? '';
  return raw
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
    .map((url) => ({
      url,
      mime: /\.(mp4|mov|webm)(\?|$)/i.test(url) ? 'video/mp4' : 'image/jpeg',
    }));
}

export async function deliver(
  workspace: string,
  target: DeliveryTarget,
  content: DeliveryContent,
): Promise<Outcome> {
  if (target.manual) return { status: 'manual' };
  if (target.error) return { status: 'failed', error: target.error };
  try {
    const receiptId = await publish(workspace, target, content);
    return {
      status:
        content.scheduledAt && usesNativeSchedule(target.provider)
          ? 'scheduled'
          : 'sent',
      receipt: receiptId,
    };
  } catch (error) {
    if (error instanceof DeliveryError)
      return {
        status: error.unknownOutcome ? 'unknown' : 'failed',
        error: error.message,
      };
    return {
      status: 'unknown',
      error: 'Could not confirm delivery. Check the provider account.',
    };
  }
}
