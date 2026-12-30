'use client';
import Link from 'next/link';
import { coverageSummary } from '../lib/coverage';
import { useMcpMappedChannels } from '../lib/use-mcp-mapped';

export function CoverageMeter({ compact = false }: { compact?: boolean }) {
  const mapped = useMcpMappedChannels();
  const summary = coverageSummary(mapped);
  const pct = summary.total ? Math.round((summary.covered / summary.total) * 100) : 0;
  return (
    <Link
      href="/onboarding"
      className={'coverage-meter' + (compact ? ' is-compact' : '')}
      data-coverage-meter="true"
      aria-label={`Channel coverage: ${summary.covered}/${summary.total}`}
      data-coverage-covered={summary.covered}
      data-coverage-total={summary.total}
      title={
        summary.credentialsPending +
        ' route ready, credentials pending · ' +
        summary.nativeComingNext +
        ' native, coming next · ' +
        summary.copyReadyHandoff +
        ' copy-ready handoff'
      }
    >
      <span className="coverage-meter-label">
         {!compact && <span className="coverage-meter-prefix">Channel coverage:</span>}{' '}
        <strong>
          {summary.covered}/{summary.total}
        </strong>
      </span>
      <span className="coverage-meter-track" aria-hidden="true">
        <span className="coverage-meter-fill" style={{ width: pct + '%' }} />
      </span>
    </Link>
  );
}
