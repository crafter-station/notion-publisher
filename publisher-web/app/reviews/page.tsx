'use client';
import { useTranslations } from '../../lib/i18n';
import { abortWithReason, isAbortError } from '../../lib/abort';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';
import { useEffect, useState } from 'react';
import { Approvals } from '../../components/approvals';
import { TeamRolesPanel } from '../../components/team-roles-panel';
import {
  DEMO_CLEARED_EVENT,
  DEMO_SEEDED_EVENT,
  EmptyStateCard,
} from '../../components/empty-state-card';
import Link from 'next/link';
type ReviewStatus = 'in_review' | 'approved' | 'draft';
type Draft = { id: string; title: string; revision: number; status: string; updated_at: string };
const labels: Record<ReviewStatus, string> = {in_review: 'Pending', approved: 'Approved', draft: 'Drafts'};
export default function Reviews() {
  const t = useTranslations();
  const [status, setStatus] = useState<ReviewStatus>('in_review');
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{status: ReviewStatus; attempt: number; items: Draft[]; error?: string} | null>(null);
  const current = result?.status === status && result.attempt === attempt ? result : null;
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/drafts?status=' + status, {signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)])})
      .then(async response => {
        const data = await response.json() as {items: Draft[]; error?: {message: string}};
        if (!response.ok) throw new Error(data.error?.message || 'Could not load drafts.');
        if (!controller.signal.aborted) setResult({status, attempt, items: data.items});
      })
      .catch(error => {
        if (!isAbortError(error, controller.signal)) setResult({status, attempt, items: [], error: error instanceof Error ? error.message : 'Could not load drafts.'});
      });
    return () => abortWithReason(controller, 'Cancelled');
  }, [status, attempt]);
  useEffect(() => {
    const onDemoChanged = () => setAttempt((value) => value + 1);
    window.addEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
    window.addEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    return () => {
      window.removeEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
      window.removeEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    };
  }, []);
  if (current?.error === SIGN_IN_REQUIRED) return <div className="op op-page op-studio"><LocalSignIn /></div>;
  return <div className="op op-page op-studio review-page">
    <header className="op-between op-heading">
      <div>
        <span className="op-kicker">Team</span>
        <h1>{t('Reviews')}</h1>
        <p>Review each channel separately. Editing a version invalidates its approval.</p>
      </div>
      <Link className="op-button" href="/">{t('Back to Composer')}</Link>
    </header>
    <Approvals/>
    <TeamRolesPanel/>
    <nav className="review-filters" aria-label="Review status">
      {(Object.keys(labels) as ReviewStatus[]).map(value => <button key={value} aria-pressed={status === value} onClick={() => setStatus(value)}>{labels[value]}</button>)}
      <button onClick={() => setAttempt(value => value + 1)} disabled={!current}>{t('Refresh')}</button>
    </nav>
    {!current && <output>Loading {labels[status].toLowerCase()}…</output>}
    {current?.error && <output className="settings-error">{current.error}</output>}
    {current && !current.error && <>
      <p>{current.items.length} records · Up to 100 recent results per status.</p>
      {current.items.length === 0 ? (
        <EmptyStateCard
          testId="reviews"
          title={
            status === 'in_review'
              ? 'No drafts awaiting review'
              : 'No drafts with this status'
          }
          description="Load a local campaign with a pending A3 request or create a draft in Composer."
          onSeeded={() => setAttempt((value) => value + 1)}
        />
      ) : (
        <ul className="review-list">{current.items.map(item => <li className="op-card" key={item.id}>
          <div><h2><Link href={'/?draft=' + encodeURIComponent(item.id)}>{item.title || 'Untitled'}</Link></h2>
          <p>Version {item.revision} · {labels[status]}</p>
          <p>Updated: <time dateTime={item.updated_at}>{new Date(item.updated_at).toLocaleString('en', {timeZone: 'America/Lima'})} (Lima)</time></p></div>
          <Link className="review-open" href={'/?draft=' + encodeURIComponent(item.id)}>Open draft →</Link>
        </li>)}</ul>
      )}
    </>}
  </div>;
}
