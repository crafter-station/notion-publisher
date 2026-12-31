'use client';
import { useState, useSyncExternalStore } from 'react';
import { getLatestBrandContext, getServerBrandContext, subscribeBrandContext } from './draft-brand-bar';
import Link from 'next/link';
import type { RestreamSource } from '../lib/restream-preview';
import { channelCatalog } from '../lib/channels';
import type { DestinationSelection } from '../lib/destination-formats';
import { capabilityVerified, providerCapabilities } from '../lib/provider-capabilities';
import { brandPreviewRoute, buildProviderDryRun, providersForDestination } from '../lib/provider-dry-run';
import type { TextDraft } from '../lib/draft-limit-validation';
import { defaultConnectorFromCatalog, previewProviderForConnector, type DefaultConnector } from '../lib/default-provider-route';
import { useDraftMedia } from './use-draft-media';
import './provider-dry-run.css';

type Props = TextDraft & { unsavedComposer?: boolean; defaultConnectors?: DefaultConnector[]; draftId?: string | null; mediaIds?: string[]; onRestreamFileIdChange?: (value: string) => void };

function ProviderPreview({ unsavedComposer, destination, defaultConnectors, draftId, mediaIds, onRestreamFileIdChange, ...draft }: Props & { destination: DestinationSelection }) {
  const options = providersForDestination(destination);
  const storedBrand = useSyncExternalStore(subscribeBrandContext, getLatestBrandContext, getServerBrandContext);
  const brand = storedBrand && (draftId ? storedBrand.draftId === draftId : unsavedComposer && storedBrand.draftId === null) ? storedBrand : null;
  const route = brandPreviewRoute(destination, brand);
  const resolution = brand?.resolutions[destination.channel];
  const useDefault = !brand && defaultConnectors !== undefined && defaultConnectors.length > 0;
  const defaultConnector = useDefault ? defaultConnectorFromCatalog(defaultConnectors, destination.channel, destination.format) : undefined;
  const defaultProvider = defaultConnector ? previewProviderForConnector(defaultConnector) : '';
  const defaultSelection = defaultProvider === 'Manual handoff' ? '' : defaultProvider;
  const key = JSON.stringify([useDefault, defaultConnector ?? null, draftId ?? null, destination.channel, destination.format, brand?.brand ?? null, resolution?.resolved ?? null, resolution?.blocked ?? null, route?.provider ?? null, route ? resolution?.routeText ?? null : null]);
  const [choice, setChoice] = useState({ key: '', value: '' });
  const initial = route ? route.provider : useDefault ? defaultSelection : (options[0]?.provider ?? '');
  const wanted = choice.key === key ? choice.value : initial;
  const extraDefault = useDefault && defaultSelection && !options.some((c) => c.provider === defaultSelection) ? defaultSelection : '';
  const selected = wanted === '' || wanted === extraDefault || options.some((c) => c.provider === wanted) ? wanted : initial;
  const [chosenRestreamSource, setRestreamSource] = useState<RestreamSource | null>(null);
  const [localRestreamFileId, setLocalRestreamFileId] = useState('');
  const restreamStorageFileId = onRestreamFileIdChange ? (draft.settings.restream_file_id ?? '') : localRestreamFileId;
  const restreamSource: RestreamSource = chosenRestreamSource ?? (draft.settings.restream_file_id?.trim() ? 'file' : 'encoder');
  const media = useDraftMedia(mediaIds, true);
  const [notice, setNotice] = useState({ text: '', json: '' });
  const preview = buildProviderDryRun(destination, selected || null, draft, media, restreamSource, restreamStorageFileId);
  const json = JSON.stringify(preview, null, 2);
  const message = notice.json === json ? notice.text : '';
  const setMessage = (text: string) => setNotice({ text, json });
  const name = channelCatalog.find((c) => c.id === destination.channel)?.name ?? destination.channel;
  const alternatives = providerCapabilities.filter((c) => c.channel === destination.channel && !options.includes(c));

  async function copy() {
    try {
      await navigator.clipboard.writeText(json);
      setMessage('Copied preview.');
    } catch {
      setMessage('Clipboard unavailable. Select the preview text and copy it manually.');
    }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'preview-' + destination.channel + '-' + destination.format + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage('Downloaded preview.');
  }

  return (
    <div className="provider-dry-run-item" data-provider-dry-run={destination.channel}>
      <strong>{name} <small>{destination.format}</small></strong>
      <label>
        <span>Provider to preview</span>
        <select aria-label={'Provider preview for ' + name} value={selected} onChange={(e) => { setChoice({ key, value: e.target.value }); setMessage(''); }}>
          {options.map((c) => (
            <option key={c.provider} value={c.provider}>{c.provider}{capabilityVerified(c, destination.format) ? ' (documented)' : ' (unverified)'}</option>
          ))}
          {extraDefault && <option value={extraDefault}>{extraDefault} (unverified for this format)</option>}
          <option value="">Manual handoff</option>
        </select>
      </label>
      {useDefault && <p data-provider-default-route={defaultConnector ?? ''}>{defaultConnector
        ? 'Default dispatch route for drafts without a brand: ' + defaultProvider + '.' +
          (extraDefault ? ' No capability is recorded for this provider and format.' : '') +
          (choice.key === key && selected !== defaultSelection ? ' Previewing another option; the dispatch default is unchanged.' : '')
        : 'No default dispatch route is recorded for this channel.'}</p>}
      {route && <p data-provider-brand-route="true">{route.note}{choice.key === key && selected !== route.provider ? ' Previewing another option; the saved route is unchanged.' : ''}</p>}
      <p>{preview.implementation}</p>
      {preview.request && (
        <>
          <label>
            <span>Restream stream source</span>
            <select aria-label={'Restream stream source for ' + name} value={restreamSource} onChange={(e) => { setRestreamSource(e.target.value === 'studio' ? 'studio' : e.target.value === 'file' ? 'file' : 'encoder'); setMessage(''); }}>
              <option value="encoder">Third-party encoder</option>
              <option value="studio">Restream Studio</option>
              <option value="file">Pre-recorded video</option>
            </select>
          </label>
          {preview.request.body.streamType === 'file' && (
            <label>
              <span>Restream Video Storage file ID</span>
              <input
                aria-label={'Restream Video Storage file ID for ' + name}
                value={restreamStorageFileId}
                onChange={(e) => { setRestreamSource('file'); if (onRestreamFileIdChange) onRestreamFileIdChange(e.target.value); else setLocalRestreamFileId(e.target.value); setMessage(''); }}
                placeholder="UUID from Restream Video Storage"
                autoComplete="off"
                maxLength={100}
              />
              {onRestreamFileIdChange && <small>Saved with this draft and also used by Restream previews.</small>}
            </label>
          )}
          {onRestreamFileIdChange && restreamStorageFileId.trim() && restreamSource !== 'file' && (
            <p className="provider-dry-run-warning">This draft has a saved Restream file ID, so Restream previews use Pre-recorded video. Clear that ID in the Stream fields to preview a live stream in dispatch.</p>
          )}
          <p data-provider-request="true">
            {preview.request.method} {preview.request.url}. {' '}
            {preview.request.body.scheduledFor ? 'Scheduled for ' + preview.request.body.scheduledFor + '. ' : 'No valid scheduled start included. '}
            Set the stream title and start time in the Stream fields. Destinations must be attached separately in Restream.{' '}
            <a href={preview.request.source} target="_blank" rel="noopener noreferrer">Restream API documentation</a>
          </p>
        </>
      )}
      {preview.request?.mediaSteps && (
        <div data-restream-media="true">
          <strong>Restream media steps</strong>
          <ul>
            {preview.request.mediaSteps.map((mapped) => (
              <li key={mapped.mediaId} data-restream-media-role={mapped.role}>
                <strong>{mapped.fileName || mapped.mediaId}</strong>
                {': '}
                {mapped.role === 'video' ? 'Pre-recorded video' : mapped.role === 'thumbnail' ? 'Event cover' : 'Not used'}
                {mapped.steps.map((step, index) => (
                  <div key={index}>{String(step.method)} {String(step.url)}</div>
                ))}
                {mapped.note && <div>{mapped.note}</div>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {preview.capability === 'unverified' && <p className="provider-dry-run-warning">Support for this format is unverified (no official confirmation recorded).</p>}
      {preview.sources.length > 0 && (
        <p>Official documentation:{' '}
          {preview.sources.map((url, i) => <a key={url} href={url} target="_blank" rel="noopener noreferrer">{i ? 'Additional source' : new URL(url).hostname}{i < preview.sources.length - 1 ? ', ' : ''}</a>)}
          {' '}· Checked {preview.checked}
        </p>
      )}
      {alternatives.length > 0 && (
        <p>Other recorded formats:{' '}{alternatives.map((c) => c.provider + ' (' + (c.formats.join(', ') || 'none confirmed') + ')').join('; ')}.</p>
      )}
      {preview.missing.length > 0 && <ul className="provider-dry-run-warning">{preview.missing.map((m) => <li key={m}>{m}</li>)}</ul>}
      <output data-provider-dry-run-status={preview.status}>
        {preview.status === 'needs review' ? 'Needs review' : 'Preview prepared'} · {preview.warnings.length} {preview.warnings.length === 1 ? 'warning' : 'warnings'} · {preview.unknownChecks.length} unknown {preview.unknownChecks.length === 1 ? 'check' : 'checks'}
      </output>
      <details>
        <summary>View preview</summary>
        <pre data-provider-dry-run-json="true">{json}</pre>
      </details>
      <div className="provider-dry-run-actions">
        <button type="button" className="op-button" onClick={() => void copy()}>Copy preview</button>
        <button type="button" className="op-button" onClick={download}>Download JSON</button>
        {(destination.channel === 'LumaEventPage' || destination.channel === 'Eventbrite') && <Link href="/events" className="op-inline-link">Prepare event details</Link>}
      </div>
      {message && <output>{message}</output>}
    </div>
  );
}

export function ProviderDryRuns({ destinations, ...props }: Props & { destinations: DestinationSelection[] }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="provider-dry-runs" data-provider-dry-runs="true" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Provider previews ({destinations.length})</summary>
      {open && destinations.length === 0 && <p className="provider-dry-run-empty">Select a destination to prepare a provider preview.</p>}
      {open && (
        <div className="provider-dry-runs-list">
          <p>Generate local previews without credentials. Drafts with a brand start with the routes of that brand. Other drafts start with the default dispatch route. Choosing a provider here does not change the saved route. Nothing is sent.</p>
          {destinations.map((d) => <ProviderPreview key={d.channel} destination={d} {...props} />)}
        </div>
      )}
    </details>
  );
}
