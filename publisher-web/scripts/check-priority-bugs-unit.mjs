// Regression unit tests for Issue #159:
// 1) Instagram & visual channel uploaded image preview rendering (data/blob/saved URLs)
// 2) AbortError handling & audit of every .abort() call across components/ and app/
// 3) Truthful brand connection counts (optional vs required credentials, mapped vs connected)
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { abortWithReason, createAbortError, isAbortError } from '../lib/abort';
import { accountStatusLabel, isConnectedAccount } from '../lib/connect-status';
import { summarizeBrandConnections } from '../lib/brand-connections';
import { ChannelPreviewCard } from '../components/channel-preview-card';

const rootDir = fileURLToPath(new URL('..', import.meta.url));

// 1) Instagram uploaded image preview rendering
{
  const dataUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZcAAAAASUVORK5CYII=';
  const igDataHtml = renderToStaticMarkup(
    React.createElement(ChannelPreviewCard, {
      channelId: 'Instagram',
      connectorId: 'postly',
      body: 'Launching our new studio preview!',
      media: [
        {
          id: 'img-1',
          fileName: 'launch-square.png',
          bytes: 120_000,
          mime: 'image/png',
          previewUrl: dataUrl,
        },
      ],
    }),
  );
  assert.match(igDataHtml, /data-preview-channel="Instagram"/);
  assert.match(igDataHtml, /data-preview-visual-frame="Instagram"/);
  assert.match(igDataHtml, /data-preview-media-image="true"/);
  assert.ok(
    igDataHtml.includes(`src="${dataUrl}"`),
    'Instagram preview must render uploaded data URL in <img>',
  );

  const blobUrl = 'blob:http://127.0.0.1:3000/test-image-uuid';
  const igBlobHtml = renderToStaticMarkup(
    React.createElement(ChannelPreviewCard, {
      channelId: 'Instagram',
      connectorId: 'postly',
      body: 'Local blob upload preview',
      media: [
        {
          id: 'img-2',
          fileName: 'photo.jpg',
          bytes: 250_000,
          mime: 'image/jpeg',
          previewUrl: blobUrl,
        },
      ],
    }),
  );
  assert.ok(
    igBlobHtml.includes(`src="${blobUrl}"`),
    'Instagram preview must render local blob object URL in <img>',
  );

  // Even if an image exceeds Postly's 5 MB planning limit (preflight blocked),
  // the uploaded image should still visually render alongside the warning badge.
  const igOversizedHtml = renderToStaticMarkup(
    React.createElement(ChannelPreviewCard, {
      channelId: 'Instagram',
      connectorId: 'postly',
      body: 'High-res photo',
      media: [
        {
          id: 'img-big',
          fileName: 'huge.png',
          bytes: 9 * 1024 * 1024,
          mime: 'image/png',
          url: '/api/v1/media/img-big?download=1',
        },
      ],
    }),
  );
  assert.ok(
    igOversizedHtml.includes('src="/api/v1/media/img-big?download=1"'),
    'Oversized Instagram image should still render in the preview frame',
  );
  assert.match(igOversizedHtml, /File blocked during preflight/);

  // Other visual channels (X, LinkedIn) also render uploaded media thumbnails.
  const xHtml = renderToStaticMarkup(
    React.createElement(ChannelPreviewCard, {
      channelId: 'X',
      connectorId: 'typefully',
      body: 'Post with image on X',
      media: [
        {
          id: 'img-x',
          fileName: 'x-card.png',
          bytes: 80_000,
          mime: 'image/png',
          previewUrl: blobUrl,
        },
      ],
    }),
  );
  assert.match(xHtml, /data-preview-media-image="true"/);
  assert.ok(xHtml.includes(`src="${blobUrl}"`));
}

// 2) AbortError helper + static audit of all .abort() sites in components/ and app/
{
  const controller = new AbortController();
  abortWithReason(controller, 'Cancelled');
  assert.equal(controller.signal.aborted, true);
  assert.ok(controller.signal.reason instanceof DOMException);
  assert.equal(controller.signal.reason.name, 'AbortError');
  assert.equal(controller.signal.reason.message, 'Cancelled');
  assert.equal(isAbortError(controller.signal.reason), true);
  assert.equal(isAbortError(createAbortError('Unmounted')), true);
  assert.equal(isAbortError(new Error('network down')), false);
  // Second abort / null abort must be no-op.
  abortWithReason(controller, 'Again');
  abortWithReason(null);
  abortWithReason(undefined);

  async function walk(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) files.push(...(await walk(full)));
      else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
    }
    return files;
  }

  const clientFiles = [
    ...(await walk(join(rootDir, 'components'))),
    ...(await walk(join(rootDir, 'app'))),
  ];
  const bareAborts = [];
  for (const file of clientFiles) {
    const content = await readFile(file, 'utf8');
    const lines = content.split('\n');
    lines.forEach((line, idx) => {
      if (/\.abort\(\s*\)/.test(line)) {
        bareAborts.push(`${relative(rootDir, file)}:${idx + 1}: ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(
    bareAborts,
    [],
    `Found bare .abort() calls without a reason:\n${bareAborts.join('\n')}`,
  );
}

// 3) Truthful brand connection counts + optional vs required credential hints
{
  const typefullyConnected = {
    id: 'inst-tf-db',
    provider: 'typefully',
    providerLabel: 'Typefully',
    label: 'distilledbrew',
    envVarName: 'TYPEFULLY_API_KEY_DISTILLEDBREW',
    channels: ['X', 'Threads', 'Bluesky', 'Mastodon'],
    position: 1,
    health: 'configured',
    status: 'connected',
    brandId: 'brand-db',
    createdAt: '2026-12-31T00:00:00.000Z',
    updatedAt: '2026-12-31T00:00:00.000Z',
    credentialHints: [
      { envVarName: 'TYPEFULLY_API_KEY_DISTILLEDBREW', hint: 'env', source: 'env', required: true },
      { envVarName: 'TYPEFULLY_SOCIAL_SET_ID_DISTILLEDBREW', hint: '', source: 'missing', required: false },
    ],
  };
  assert.equal(
    isConnectedAccount(typefullyConnected),
    true,
    'Optional TYPEFULLY_SOCIAL_SET_ID missing must not mark Typefully disconnected',
  );
  assert.equal(accountStatusLabel(typefullyConnected), 'Connected');

  const postlyMissingWorkspace = {
    id: 'inst-postly-db',
    provider: 'postly',
    providerLabel: 'Postly',
    label: 'DistilledBrew',
    envVarName: 'POSTLY_API_KEY_DISTILLEDBREW',
    channels: ['LinkedIn', 'TikTok', 'YouTube', 'Instagram'],
    position: 1,
    health: 'missing_env',
    status: 'missing_env',
    brandId: 'brand-db',
    createdAt: '2026-12-31T00:00:00.000Z',
    updatedAt: '2026-12-31T00:00:00.000Z',
    credentialHints: [
      { envVarName: 'POSTLY_API_KEY_DISTILLEDBREW', hint: 'env', source: 'env', required: true },
      { envVarName: 'POSTLY_WORKSPACE_ID_DISTILLEDBREW', hint: '', source: 'missing', required: true },
    ],
  };
  assert.equal(
    isConnectedAccount(postlyMissingWorkspace),
    false,
    'Missing required POSTLY_WORKSPACE_ID must keep Postly disconnected',
  );
  assert.equal(accountStatusLabel(postlyMissingWorkspace), 'Missing key');

  const distilledSummary = summarizeBrandConnections(
    'brand-db',
    'DistilledBrew',
    [
      { channel: 'X', instanceId: 'inst-tf-db', note: '' },
      { channel: 'Threads', instanceId: 'inst-tf-db', note: '' },
      { channel: 'Bluesky', instanceId: 'inst-tf-db', note: '' },
      { channel: 'Mastodon', instanceId: 'inst-tf-db', note: '' },
      { channel: 'LinkedIn', instanceId: 'inst-postly-db', note: '' },
      { channel: 'Instagram', instanceId: 'inst-postly-db', note: '' },
    ],
    [typefullyConnected, postlyMissingWorkspace],
  );
  assert.equal(distilledSummary.connectedCount, 4);
  assert.equal(distilledSummary.mappedCount, 6);
  assert.equal(distilledSummary.connectedAccounts, 1);
  assert.equal(distilledSummary.totalAccounts, 2);
  assert.equal(
    distilledSummary.routes.find((r) => r.channel === 'X')?.connected,
    true,
  );
  assert.equal(
    distilledSummary.routes.find((r) => r.channel === 'Instagram')?.connected,
    false,
  );

  const emptySummary = summarizeBrandConnections(
    'brand-cs',
    'Crafter Station',
    [],
    [typefullyConnected, postlyMissingWorkspace],
  );
  assert.equal(emptySummary.connectedCount, 0);
  assert.equal(emptySummary.mappedCount, 0);
  assert.equal(emptySummary.connectedAccounts, 0);
  assert.equal(emptySummary.totalAccounts, 0);
}

console.log(
  'PASS check-priority-bugs-unit: Instagram image preview, abortWithReason audit, and truthful brand connection counts.',
);
