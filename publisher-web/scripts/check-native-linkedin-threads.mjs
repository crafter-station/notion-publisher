import assert from 'node:assert/strict';
import { tsImport } from 'tsx/esm/api';

const { nativePreview, nativeRoutes } = await tsImport(
  '../lib/server/native-previews.ts',
  import.meta.url,
);
const { validateChannelCaption } = await tsImport(
  '../lib/caption-validator.ts',
  import.meta.url,
);
const { resolveDryRunReadiness } = await tsImport(
  '../lib/connector-readiness.ts',
  import.meta.url,
);
const { extractPreviewFromQueueItem } = await tsImport(
  '../components/channel-preview-card.tsx',
  import.meta.url,
);

// 1. Pure unit tests with strict zero-network guard
let networkCalls = 0;
const originalFetch = globalThis.fetch;
globalThis.fetch = async () => {
  networkCalls++;
  throw new Error('Native LinkedIn/Threads dry-run must never make network calls');
};

try {
  // --- Env-var-only readiness ---
  assert.deepEqual(nativeRoutes.native_linkedin, [
    'social',
    ['LinkedIn'],
    ['LINKEDIN_ACCESS_TOKEN', 'LINKEDIN_AUTHOR_URN'],
  ]);
  assert.deepEqual(nativeRoutes.native_threads, [
    'social',
    ['Threads'],
    ['THREADS_ACCESS_TOKEN', 'THREADS_USER_ID'],
  ]);

  const PLACEHOLDER = 'mock-placeholder-value';
  const missing = (keys, envMap) =>
    keys.filter(
      (k) => typeof envMap[k] !== 'string' || envMap[k].trim().length === 0,
    );

  for (const id of ['native_linkedin', 'native_threads']) {
    const keys = nativeRoutes[id][2];
    assert.equal(
      resolveDryRunReadiness({
        capabilityMode: 'publish',
        missingEnvVars: missing(keys, {}),
      }),
      'missing-config',
    );
    assert.equal(
      resolveDryRunReadiness({
        capabilityMode: 'publish',
        missingEnvVars: missing(keys, { [keys[0]]: PLACEHOLDER }),
      }),
      'missing-config',
    );
    assert.equal(
      resolveDryRunReadiness({
        capabilityMode: 'publish',
        missingEnvVars: missing(
          keys,
          Object.fromEntries(keys.map((k) => [k, PLACEHOLDER])),
        ),
      }),
      'ready',
    );
  }

  // --- Recorded fixture: LinkedIn member URN text + first comment ---
  const liMember = nativePreview(
    'native_linkedin',
    'Open Publisher Launch',
    'Shipping Open Publisher in local dry-run mode.',
    {
      linkedin_author_urn: 'urn:li:person:member123',
      first_comment_LinkedIn: 'Read the full changelog in the repo.',
    },
    [],
  );
  assert.deepEqual(liMember.issues, []);
  assert.deepEqual(liMember.payload, {
    endpoint: '/rest/posts',
    method: 'POST',
    headers: {
      'LinkedIn-Version': '202501',
      'X-Restli-Protocol-Version': '2.0.0',
    },
    author: 'urn:li:person:member123',
    commentary: 'Shipping Open Publisher in local dry-run mode.',
    visibility: 'PUBLIC',
    distribution: {
      feedDistribution: 'MAIN_FEED',
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
    firstComment: 'Read the full changelog in the repo.',
    firstCommentRequest: {
      method: 'POST',
      endpoint: '/rest/socialActions/{{POST_URN}}/comments',
      body: {
        actor: 'urn:li:person:member123',
        message: { text: 'Read the full changelog in the repo.' },
      },
    },
  });

  // --- Recorded fixture: LinkedIn org URN + single image ---
  const liOrgImage = nativePreview(
    'native_linkedin',
    'Crafter Station Release',
    'New release notes for Crafter Station.',
    {
      linkedin_author_urn: 'urn:li:organization:987654',
      linkedin_visibility: 'CONNECTIONS',
    },
    [{ id: 'img-1', bytes: 120000, mime: 'image/png' }],
  );
  assert.deepEqual(liOrgImage.issues, ['media_upload_required']);
  assert.equal(liOrgImage.payload.author, 'urn:li:organization:987654');
  assert.equal(liOrgImage.payload.visibility, 'CONNECTIONS');
  assert.deepEqual(liOrgImage.payload.content, {
    media: {
      id: 'urn:li:image:{{UPLOADED_img-1}}',
      title: 'Crafter Station Release',
    },
  });

  // --- LinkedIn multi-image carousel (3 images) & single video ---
  const liCarousel = nativePreview(
    'native_linkedin',
    '',
    'Carousel walkthrough.',
    {},
    [
      { id: 'img-1', bytes: 10000, mime: 'image/jpeg' },
      { id: 'img-2', bytes: 12000, mime: 'image/png' },
      { id: 'img-3', bytes: 14000, mime: 'image/webp' },
    ],
    'urn:li:organization:42',
  );
  assert.deepEqual(liCarousel.issues, ['media_upload_required']);
  assert.equal(liCarousel.payload.author, 'urn:li:organization:42');
  assert.equal(liCarousel.payload.content.multiImage.images.length, 3);

  const liVideo = nativePreview(
    'native_linkedin',
    'Demo clip',
    'Watch the local dry-run demo.',
    {},
    [{ id: 'vid-1', bytes: 500000, mime: 'video/mp4' }],
  );
  assert.deepEqual(liVideo.issues, ['media_upload_required']);
  assert.equal(liVideo.payload.author, '{{LINKEDIN_AUTHOR_URN}}');
  assert.equal(
    liVideo.payload.content.media.id,
    'urn:li:video:{{UPLOADED_vid-1}}',
  );

  // --- LinkedIn validation failures ---
  const liTooLong = nativePreview(
    'native_linkedin',
    '',
    'a'.repeat(3001),
    { linkedin_author_urn: 'not-a-valid-urn', linkedin_visibility: 'PRIVATE' },
    [
      { id: 'vid-1', bytes: 500000, mime: 'video/mp4' },
      { id: 'img-1', bytes: 10000, mime: 'image/png' },
    ],
  );
  assert(liTooLong.issues.includes('linkedin_commentary_too_long'));
  assert(liTooLong.issues.includes('invalid_linkedin_author_urn'));
  assert(liTooLong.issues.includes('invalid_visibility'));
  assert(liTooLong.issues.includes('invalid_linkedin_media'));
  assert.equal(
    validateChannelCaption('LinkedIn', 'a'.repeat(3001), {
      connectorId: 'native_linkedin',
    }).valid,
    false,
  );
  assert.equal(
    validateChannelCaption('LinkedIn', 'a'.repeat(3000), {
      connectorId: 'native_linkedin',
    }).valid,
    true,
  );

  // --- Recorded fixture: Threads single text post (two-step create -> publish) ---
  const thSingle = nativePreview(
    'native_threads',
    '',
    'Hello Threads from Open Publisher dry-run.',
    { threads_user_id: '17841400000000001' },
    [],
  );
  assert.deepEqual(thSingle.issues, []);
  assert.deepEqual(thSingle.payload, {
    endpoint: '/v1.0/17841400000000001/threads',
    publishEndpoint: '/v1.0/17841400000000001/threads_publish',
    userId: '17841400000000001',
    replyControl: 'everyone',
    isThread: false,
    postCount: 1,
    steps: [
      {
        step: 1,
        action: 'create_container',
        method: 'POST',
        endpoint: '/v1.0/17841400000000001/threads',
        body: {
          media_type: 'TEXT',
          text: 'Hello Threads from Open Publisher dry-run.',
          reply_control: 'everyone',
        },
      },
      {
        step: 2,
        action: 'publish_container',
        method: 'POST',
        endpoint: '/v1.0/17841400000000001/threads_publish',
        body: {
          creation_id: '{{THREAD_CONTAINER_1}}',
        },
      },
    ],
  });

  // --- Recorded fixture: Threads multi-post thread with reply_to_id + firstComment ---
  const thThreadText = [
    '1/ Launching Open Publisher native Threads dry-run.',
    '2/ Each post creates a container and publishes in two steps.',
    '3/ Replies chain via reply_to_id without hitting the network.',
  ].join('\n\n\n\n');
  const thThread = nativePreview(
    'native_threads',
    '',
    thThreadText,
    {
      threads_user_id: '17841400000000001',
      threads_reply_control: 'accounts_you_follow',
      first_comment_Threads: 'Link to the docs in bio.',
    },
    [],
  );
  assert.deepEqual(thThread.issues, []);
  assert.equal(thThread.payload.isThread, true);
  assert.equal(thThread.payload.postCount, 3);
  assert.equal(thThread.payload.steps.length, 8);
  assert.equal(thThread.payload.steps[2].body.reply_to_id, '{{THREAD_PUBLISHED_1}}');
  assert.equal(thThread.payload.steps[4].body.reply_to_id, '{{THREAD_PUBLISHED_2}}');
  assert.equal(thThread.payload.steps[6].body.reply_to_id, '{{THREAD_PUBLISHED_3}}');
  assert.equal(thThread.payload.steps[6].body.text, 'Link to the docs in bio.');
  assert.equal(
    thThread.payload.steps[7].body.creation_id,
    '{{THREAD_FIRST_COMMENT_CONTAINER}}',
  );

  // --- Threads media: single image, single video, 3-item carousel ---
  const thImg = nativePreview(
    'native_threads',
    '',
    'Image post',
    {},
    [{ id: 'img-1', bytes: 20000, mime: 'image/jpeg' }],
  );
  assert.equal(thImg.payload.steps[0].body.media_type, 'IMAGE');
  assert.equal(thImg.payload.steps[0].body.image_url, '{{UPLOADED_MEDIA_img-1}}');

  const thVid = nativePreview(
    'native_threads',
    '',
    'Video post',
    {},
    [{ id: 'vid-1', bytes: 200000, mime: 'video/mp4' }],
  );
  assert.equal(thVid.payload.steps[0].body.media_type, 'VIDEO');
  assert.equal(thVid.payload.steps[0].body.video_url, '{{UPLOADED_MEDIA_vid-1}}');

  const thCarousel = nativePreview(
    'native_threads',
    '',
    'Carousel post',
    {},
    [
      { id: 'img-1', bytes: 20000, mime: 'image/jpeg' },
      { id: 'vid-1', bytes: 200000, mime: 'video/mp4' },
      { id: 'img-2', bytes: 30000, mime: 'image/png' },
    ],
  );
  assert.deepEqual(thCarousel.issues, ['media_upload_required']);
  assert.equal(thCarousel.payload.steps.length, 5);
  assert.equal(thCarousel.payload.steps[0].action, 'create_carousel_item');
  assert.equal(thCarousel.payload.steps[0].body.is_carousel_item, true);
  assert.equal(thCarousel.payload.steps[3].action, 'create_container');
  assert.equal(thCarousel.payload.steps[3].body.media_type, 'CAROUSEL');
  assert.equal(thCarousel.payload.steps[3].body.children.length, 3);
  assert.equal(thCarousel.payload.steps[4].action, 'publish_container');

  // --- Threads validation failures & caption validator multi-post check ---
  const thInvalid = nativePreview(
    'native_threads',
    '',
    'First\n\n\n\n\n\n\n\n' + 'x'.repeat(501),
    { threads_reply_control: 'nobody' },
    Array.from({ length: 21 }, (_, idx) => ({
      id: 'm-' + idx,
      bytes: 1000,
      mime: 'image/jpeg',
    })),
  );
  assert(thInvalid.issues.includes('empty_thread_post'));
  assert(thInvalid.issues.includes('threads_post_too_long'));
  assert(thInvalid.issues.includes('invalid_threads_media'));
  assert(thInvalid.issues.includes('invalid_reply_control'));

  assert.equal(
    validateChannelCaption('Threads', 'a'.repeat(450) + '\n\n\n\n' + 'b'.repeat(450), {
      connectorId: 'native_threads',
    }).valid,
    true,
    'Two 450-char Threads posts should be valid under native_threads',
  );
  assert.equal(
    validateChannelCaption('Threads', 'ok\n\n\n\n' + 'b'.repeat(501), {
      connectorId: 'native_threads',
    }).valid,
    false,
    'A 501-char Threads post inside a thread must fail validation',
  );

  // --- Per-channel preview extraction ---
  const liPreviewCard = extractPreviewFromQueueItem({
    channelId: 'LinkedIn',
    connectorId: 'native_linkedin',
    accountLabel: 'urn:li:person:member123',
    payloadPreview: liMember.payload,
  });
  assert.equal(
    liPreviewCard.body,
    'Shipping Open Publisher in local dry-run mode.',
  );
  assert.equal(
    liPreviewCard.settings.first_comment_LinkedIn,
    'Read the full changelog in the repo.',
  );
  assert.equal(liPreviewCard.settings.mastodon_visibility, undefined);

  const thPreviewCard = extractPreviewFromQueueItem({
    channelId: 'Threads',
    connectorId: 'native_threads',
    accountLabel: '17841400000000001',
    payloadPreview: thThread.payload,
  });
  assert.equal(thPreviewCard.body, thThreadText);
  assert.equal(
    thPreviewCard.settings.first_comment_Threads,
    'Link to the docs in bio.',
  );

  assert.equal(networkCalls, 0, 'Unit tests must make 0 network calls');
} finally {
  globalThis.fetch = originalFetch;
}

// 2. Local dry-run API integration tests (when run inside verification suite or with local server)
if (
  process.env.TEST_BASE_URL ||
  process.env.OPEN_PUBLISHER_TEST_URL ||
  process.env.PUBLISHER_TEST_BASE_URL
) {
  const { api, draftInput } = await import('./dispatch-fixture.mjs');

  const routing = await api('routing-rules');
  assert.equal(
    routing.defaults.Threads[0],
    'typefully',
    'Threads default connector must remain typefully first',
  );
  assert(
    routing.defaults.Threads.includes('native_threads'),
    'Threads routing options must include native_threads',
  );
  assert.equal(
    routing.defaults.LinkedIn[0],
    'composio_linkedin',
    'LinkedIn default connector must remain composio_linkedin first',
  );
  assert(
    routing.defaults.LinkedIn.includes('native_linkedin'),
    'LinkedIn routing options must include native_linkedin',
  );

  for (const [id, expectedEnv] of [
    ['native_linkedin', ['LINKEDIN_ACCESS_TOKEN', 'LINKEDIN_AUTHOR_URN']],
    ['native_threads', ['THREADS_ACCESS_TOKEN', 'THREADS_USER_ID']],
  ]) {
    const probe = await api('connectors/probe', 'POST', { connectorId: id });
    assert.equal(probe.liveGate, undefined);
    assert.equal(probe.liveAllowed, undefined);
    assert.equal(probe.externalMutationsPerformed, false);
    assert.equal(probe.items.length, 1);
    assert.deepEqual(probe.items[0].requiredEnvVars, expectedEnv);
  }

  const draft = await api(
    'drafts',
    'POST',
    {
      ...draftInput,
      title: 'Native LinkedIn & Threads Dry-Run',
      body: 'Default body',
      versions: {
        LinkedIn: 'Native LinkedIn Posts API dry-run check.',
        Threads: 'Part 1 of native Threads\n\n\n\nPart 2 with reply_to_id',
      },
      channelSettings: {
        linkedin_author_urn: 'urn:li:organization:555',
        threads_user_id: '17841400000000009',
      },
    },
    201,
  );
  const orchestrated = await api(
    'drafts/' + draft.id + '/orchestrate',
    'POST',
    {
      channels: ['LinkedIn', 'Threads'],
      preferredConnectors: {
        LinkedIn: 'native_linkedin',
        Threads: 'native_threads',
      },
    },
    201,
  );
  assert.equal(orchestrated.run.mode, 'dry_run');
  assert.equal(orchestrated.items.length, 2);
  const [liItem, thItem] = orchestrated.items;
  assert.equal(liItem.connectorId, 'native_linkedin');
  assert.equal(liItem.liveAllowed, undefined);
  assert.equal(liItem.externalRef, null);
  assert.equal(liItem.payloadPreview.endpoint, '/rest/posts');
  assert.equal(liItem.payloadPreview.author, 'urn:li:organization:555');
  assert.equal(thItem.connectorId, 'native_threads');
  assert.equal(thItem.liveAllowed, undefined);
  assert.equal(thItem.externalRef, null);
  assert.equal(
    thItem.payloadPreview.endpoint,
    '/v1.0/17841400000000009/threads',
  );
  assert.equal(thItem.payloadPreview.steps.length, 4);
  assert.equal(
    thItem.payloadPreview.steps[2].body.reply_to_id,
    '{{THREAD_PUBLISHED_1}}',
  );
  await api('queue/' + orchestrated.run.id, 'PATCH', { status: 'canceled' });
}

console.log(
  '[check-native-linkedin-threads] PASS - native_linkedin (Posts API) and native_threads (Graph API two-step + reply_to_id) fixtures, limits, readiness, preview extraction, and routing defaults verified (0 external network calls).',
);
