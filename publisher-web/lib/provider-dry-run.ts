import { restreamPreview, RESTREAM_EVENT_SOURCE, type RestreamSource } from './restream-preview';
import { mapRestreamMedia } from './restream-media';
import { capabilityVerified, providerCapabilities, type ProviderCapability } from './provider-capabilities';
import { checkTotals, validateDraftText, type LimitCheck, type TextDraft } from './draft-limit-validation';
import type { DestinationSelection } from './destination-formats';
import type { BrandRouteContext } from './destination-route';
import { formatFor } from './destination-formats';
import { findMatrixFormat } from './draft-limit-validation';
import { mediaKind, validateDraftMedia, type DraftMedia } from './draft-media-validation';

export function providersForDestination(d: DestinationSelection) {
  return providerCapabilities
    .filter((c) => c.channel === d.channel && (c.formats.includes(d.format) || c.unconfirmedFormats?.includes(d.format) || c.formats.length === 0))
    .sort((a, b) => Number(capabilityVerified(b, d.format)) - Number(capabilityVerified(a, d.format)) || a.provider.localeCompare(b.provider));
}

export type PreviewBrandRoute = { provider: string; note: string };

export function brandPreviewRoute(
  d: DestinationSelection,
  context: BrandRouteContext | null,
): PreviewBrandRoute | null {
  if (!context) return null;
  const resolution = context.resolutions[d.channel];
  if (!resolution) return { provider: '', note: 'Waiting for ' + context.brand + ' route for ' + d.channel + '.' };
  if (!resolution.resolved || resolution.blocked || !resolution.routeText) {
    return {
      provider: '',
      note: resolution.reason || (context.brand + ' has no account mapped for ' + d.channel + '. Manual handoff.'),
    };
  }
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
  const ids = new Set([resolution.provider, resolution.providerLabel].filter((v): v is string => Boolean(v)).map(normalize));
  const capability = providersForDestination(d).find((c) => ids.has(normalize(c.provider)));
  const label = resolution.providerLabel || resolution.provider || 'unknown provider';
  if (!capability) {
    return { provider: '', note: context.brand + ' routes ' + d.channel + ' through ' + label + ', but no preview capability is recorded for this format. Choose a provider manually to compare.' };
  }
  return { provider: capability.provider, note: 'Default preview from the ' + context.brand + ' route: ' + resolution.routeText + '.' };
}

export function providerImplementation(provider: string): string {
  if (['ONCE', 'Gameshipper', 'GamePush', 'Deskifier'].includes(provider)) return 'Stub: Open Publisher does not implement delivery through this provider.';
  if (['Livepush', 'Transistor', 'Buzzsprout'].includes(provider)) return 'Documentation only: no delivery adapter is implemented.';
  if (provider === 'Manual handoff') return 'Copy the content and submit it yourself.';
  return 'Local preview only. This does not connect an account or send content.';
}

export function buildProviderDryRun(d: DestinationSelection, provider: string | null, draft: TextDraft, media: DraftMedia[] = [], restreamSource: RestreamSource = 'encoder', restreamStorageFileId = '') {
  const capability: ProviderCapability | undefined = provider
    ? providersForDestination(d).find((c) => c.provider === provider)
    : undefined;
  const format = findMatrixFormat(d);
  const body = draft.bodyFor(d.channel);
  const checks: LimitCheck[] = [
    ...validateDraftText([d], { ...draft, hasMedia: media.length > 0, mediaTypes: media.map((m) => m.mime) })[0].checks,
    ...validateDraftMedia(d, media),
  ];
  const documented = capabilityVerified(capability, d.format);
  const missing: string[] = [];
  const required = format?.required ?? [];
  const title = draft.settings.shared_title && formatFor(d.channel, d.format).uses.includes('title')
    ? draft.settings.shared_title
    : draft.title;
  for (const need of required) {
    if (need === 'title' && !title.trim()) missing.push('Title is required.');
    if (['body', 'body_markdown', 'text'].includes(need) && !body.trim()) missing.push('Text is required.');
    if (['video', 'vertical or square video'].includes(need) && !media.some((m) => mediaKind(m.mime) === 'video')) missing.push('A video is required.');
    if (need === '1 or more images' && !media.some((m) => ['image', 'gif'].includes(mediaKind(m.mime)))) missing.push('At least one image is required.');
    if (need === 'image or video' && !media.some((m) => ['image', 'gif', 'video'].includes(mediaKind(m.mime)))) missing.push('An image or video is required.');
  }
  if (!title.trim() && !body.trim() && !media.length && !missing.length) missing.push('Add a title, text or media before preparing a handoff.');
  const restream = capability?.provider === 'Restream'
    ? restreamPreview({ title, description: body, settings: draft.settings, source: restreamSource, fileId: mapRestreamMedia(media, restreamSource, { storageFileId: restreamStorageFileId }).fileId })
    : null;
  if (restream) {
    if (restream.issues.includes('title_required') && !missing.includes('Title is required.')) missing.push('Title is required.');
    if (restream.issues.includes('valid_stream_start_required')) missing.push('Enter the stream start as a date and time with a timezone, for example 2027-01-14T19:00:00-05:00.');
  }
  const restreamMedia = capability?.provider === 'Restream'
    ? mapRestreamMedia(media, restreamSource, { storageFileId: restreamStorageFileId })
    : null;
  if (restreamMedia) missing.push(...restreamMedia.issues);
  const totals = checkTotals([{ channel: d.channel, format: d.format, formatLabel: format?.label ?? d.format, checks }]);
  return {
    kind: 'open-publisher-provider-preview',
    dryRunOnly: true as const,
    liveAllowed: false as const,
    sent: false as const,
    provider,
    channel: d.channel,
    format: d.format,
    capability: !provider ? 'manual handoff' : documented ? 'documented' : 'unverified',
    implementation: provider ? providerImplementation(provider) : providerImplementation('Manual handoff'),
    sources: documented && capability?.sourceUrl ? [capability.sourceUrl, ...(capability.additionalSourceUrls ?? [])] : [],
    checked: capability?.checked ?? null,
    content: {
      title,
      draftTitle: draft.title,
      body,
      description: draft.settings.shared_description ?? '',
      media: media.map((m) => ({
        id: m.id,
        fileName: m.fileName ?? null,
        type: m.mime || null,
        bytes: m.bytes || null,
        durationSec: m.durationSec ?? null,
      })),
    },
    missing,
    ...(restream ? {
      request: {
        method: restream.method,
        url: restream.url,
        body: restream.body,
        source: RESTREAM_EVENT_SOURCE,
        checked: '2026-12-31',
        notes: ['Restream creates the event without destinations. Attach the broadcast destinations separately.', 'This preview does not create an event or start a stream.'],
        ...(restreamMedia && (restreamMedia.mapped.length > 0) ? { mediaSteps: restreamMedia.mapped } : {}),
      },
    } : {}),
    warnings: checks.filter((c) => c.status === 'warning').map((c) => ({ check: c.label, message: c.message, sources: c.sources })),
    unknownChecks: checks.filter((c) => c.status === 'unknown').map((c) => c.label),
    status: missing.length || totals.warnings ? 'needs review' : 'prepared',
  };
}
