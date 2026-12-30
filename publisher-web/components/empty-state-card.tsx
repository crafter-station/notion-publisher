'use client';
import { useTranslations } from '../lib/i18n';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  PenLine,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { request } from './dispatch-ui';

export type DemoSeedResult = {
  seeded: boolean;
  alreadySeeded: boolean;
  created: boolean;
  dryRunOnly: boolean;
  liveAllowed: boolean;
  externalCallsMade: number;
  demoTag: string;
  ids: {
    draftId: string;
    runId: string;
    approvalId: string;
    presetId: string;
    snippetId: string;
  };
  summary?: {
    draftTitle: string;
    channels: string[];
    snippetName: string;
    presetName: string;
    approvalStatus: string;
  };
};

export type DemoClearResult = {
  deleted: boolean;
  dryRunOnly: boolean;
  liveAllowed: boolean;
  externalCallsMade: number;
  demoTag: string;
};

export const DEMO_SEEDED_EVENT = 'op:demo-seeded';
export const DEMO_CLEARED_EVENT = 'op:demo-cleared';

export async function triggerDemoSeed(): Promise<DemoSeedResult> {
  const result = await request<DemoSeedResult>('demo-seed', 'POST', {});
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DEMO_SEEDED_EVENT, { detail: result }));
  }
  return result;
}

export async function triggerDemoClear(): Promise<DemoClearResult> {
  const result = await request<DemoClearResult>('demo-seed', 'DELETE');
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(DEMO_CLEARED_EVENT, { detail: result }),
    );
  }
  return result;
}

type EmptyStateCardProps = {
  title: string;
  description: string;
  icon?: ReactNode;
  onSeeded?: (result: DemoSeedResult) => void;
  composerHref?: string;
  composerLabel?: string;
  showComposerLink?: boolean;
  hideDemoSeed?: boolean;
  primaryAction?: ReactNode;
  secondaryAction?: ReactNode;
  compact?: boolean;
  testId?: string;
};

export function EmptyStateCard({
  title,
  description,
  icon,
  onSeeded,
  composerHref = '/',
  composerLabel = 'Open Composer',
  showComposerLink = true,
  hideDemoSeed = false,
  primaryAction,
  secondaryAction,
  compact = false,
  testId,
}: EmptyStateCardProps) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [seededId, setSeededId] = useState<string | null>(null);

  async function handleSeed() {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await triggerDemoSeed();
      setSeededId(data.ids.draftId);
      setNotice(
        data.alreadySeeded
          ? `${data.demoTag} Demo campaign already loaded.`
          : `${data.demoTag} Demo loaded with six channels, Lima schedules, and one pending A3 review.`,
      );
      onSeeded?.(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load the demo campaign.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleClear() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await triggerDemoClear();
      setSeededId(null);
      setNotice('[DRY-RUN DEMO] Demo data cleared.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not clear demo data.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className={`op-empty-card${compact ? ' compact' : ''}`}
      data-empty-state={testId ?? 'default'}
      aria-label={title}
    >
      <div className="op-empty-card-head">
        <span className="op-empty-card-icon" aria-hidden="true">
          {icon ?? <Sparkles size={compact ? 18 : 22} />}
        </span>
        <div className="op-empty-card-copy">
          <span className="op-empty-pill">
            <ShieldCheck size={12} aria-hidden="true" />
            Local Dry-Run
          </span>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
      </div>

      <div className="op-empty-card-actions">
        {primaryAction}

        {!hideDemoSeed && (
          <button
            type="button"
            className="op-button op-primary"
            data-load-demo-btn="true"
            disabled={busy}
            onClick={() => void handleSeed()}
          >
            <Sparkles size={14} aria-hidden="true" />
            {busy ? 'Loading demo…' : t('Load demo campaign')}
          </button>
        )}

        {showComposerLink && (
          <Link
            href={seededId ? `/?draft=${encodeURIComponent(seededId)}` : composerHref}
            className="op-button"
          >
            <PenLine size={14} aria-hidden="true" />
            {seededId ? 'Open demo in Composer' : composerLabel}
          </Link>
        )}

        {seededId && (
          <button
            type="button"
            className="op-button"
            disabled={busy}
            onClick={() => void handleClear()}
          >
            <Trash2 size={14} aria-hidden="true" />
            Clear demo
          </button>
        )}

        {secondaryAction}
      </div>

      {notice && (
        <output className="op-empty-notice" data-demo-seed-notice="true">
          <CheckCircle2 size={14} aria-hidden="true" />
          <span>{notice}</span>
        </output>
      )}
      {error && (
        <p role="alert" className="op-empty-error">
          {error}
        </p>
      )}
    </section>
  );
}
