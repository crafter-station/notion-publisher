'use client';
import Link from 'next/link';
import { channelCatalog } from '../lib/channels';
import type { DestinationSelection } from '../lib/destination-formats';
import { checkTotals, validateDraftText, type DestinationChecks, type LimitCheck, type TextDraft } from '../lib/draft-limit-validation';
import { validateDraftMedia } from '../lib/draft-media-validation';
import { useDraftMedia } from './use-draft-media';
import './draft-limit-checks.css';

function CheckRow({ check }: { check: LimitCheck }) {
  return (
    <li className="draft-limit-check" data-limit-check={check.id} data-limit-status={check.status}>
      <span className="draft-limit-status">{check.status === 'warning' ? 'Warning' : check.status === 'unknown' ? 'Unknown' : check.status === 'na' ? 'Not applicable' : 'Within limit'}</span>
      <span className="draft-limit-content">
        <strong>{check.label}</strong>{' '}<span>{check.message}</span>
        {check.kind && (
          <span className="op-tag" data-limit-kind={check.kind}>{check.kind === 'consensus' ? 'Consensus' : 'Official'}</span>
        )}
        {check.sources.length > 0 && (
          <span className="draft-limit-sources">
            {check.sources.map((url, i) => (
              <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                {check.archived ? 'Archived official source' : 'Source: ' + new URL(url).hostname}{check.sources.length > 1 ? ' (' + (i + 1) + ')' : ''}
              </a>
            ))}
            {check.checked && <span>Checked {check.checked}</span>}
          </span>
        )}
      </span>
    </li>
  );
}

export function LimitChecksView({ results }: { results: DestinationChecks[] }) {
  if (!results.length) return null;
  const totals = checkTotals(results);
  return (
    <section className="draft-limit-checks" data-draft-limit-checks="true" aria-label="Draft limit checks">
      <header>
        <strong>Draft limit checks</strong>
        <output data-draft-limit-summary="true">
          {totals.warnings} {totals.warnings === 1 ? 'warning' : 'warnings'} · {totals.unknown} unknown
        </output>
        <Link href="/formats" className="op-inline-link">Formats and limits</Link>
      </header>
        <p className="draft-limit-intro">Official limits can block Schedule and Publish in the composer. Consensus limits (three or more independent 2025–2026 sources) warn and do not block. Unknown limits are not checked.</p>
      {results.map((r) => {
        const visible = r.checks.filter((c) => c.status === 'warning' || c.status === 'ok');
        const other = r.checks.filter((c) => c.status === 'unknown' || c.status === 'na');
        return (
          <div className="draft-limit-destination" key={r.channel} data-draft-limit-channel={r.channel}>
            <h3>{channelCatalog.find((c) => c.id === r.channel)?.name ?? r.channel} <small>{r.formatLabel}</small></h3>
            {visible.length > 0 && <ul>{visible.map((c) => <CheckRow key={c.id} check={c} />)}</ul>}
            {other.length > 0 && (
              <details className="draft-limit-other">
                <summary>
          {other.filter((c) => c.status === 'unknown').length} unknown {other.filter((c) => c.status === 'unknown').length === 1 ? 'check' : 'checks'}
          {other.some((c) => c.status === 'na') ? ', ' + other.filter((c) => c.status === 'na').length + ' not applicable' : ''}: {other.map((c) => c.label).join(', ')}
        </summary>
                <ul>{other.map((c) => <CheckRow key={c.id} check={c} />)}</ul>
              </details>
            )}
          </div>
        );
      })}
    </section>
  );
}

export function DraftLimitChecks({ destinations, mediaIds, ...draft }: TextDraft & { destinations: DestinationSelection[]; mediaIds?: string[] }) {
  const media = useDraftMedia(mediaIds, destinations.length > 0);
  const mediaState = media.map((m) => m.mime);
  const results = validateDraftText(destinations, mediaIds ? { ...draft, hasMedia: mediaIds.length > 0, mediaTypes: mediaState } : draft);
  if (mediaIds) {
    results.forEach((result, index) => {
      result.checks.push(...validateDraftMedia(destinations[index], media));
    });
  }
  return <LimitChecksView results={results} />;
}
