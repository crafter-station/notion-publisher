'use client';
import { useTranslations } from '../lib/i18n';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronUp, Eye, Plus, ShieldCheck } from 'lucide-react';
import { channelCopy } from '../lib/postiz-versions';
import { threadChannels, threadPosts } from '../lib/thread-content';
import {
  useList,
  request,
  Badge,
  channel,
  provider,
  Logo,
  type Connector,
  type Draft,
  type Run,
} from './dispatch-ui';
import {
  DEMO_CLEARED_EVENT,
  DEMO_SEEDED_EVENT,
  EmptyStateCard,
} from './empty-state-card';

type Approval = {
  id: string;
  draftId: string;
  draftRevision: number;
  currentRevision: number;
  campaignLabel: string;
  channelId: string;
  accountLabel: string | null;
  status: string;
  stale: boolean;
  expired: boolean;
  note: string;
};
type Decision = 'approved_once' | 'revoked';
type FilterId = 'all' | 'pending' | 'approved' | 'history';
type PendingAction = { id: string; status: Decision; note: string };
type PendingRunApproval = {
  key: string;
  runId: string;
  draftId: string;
  draftRevision: number;
  campaignLabel: string;
  channelId: string;
  connectorId: string;
  accountLabel: string | null;
};
type PendingRunDecision = {
  key: string;
  item: PendingRunApproval;
  note: string;
};
type DraftPreviewSnapshot = {
  title: string;
  body: string;
  versions: Record<string, string>;
  channelSettings?: Record<string, string>;
  error?: string;
};

const FILTERS: { id: FilterId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'history', label: 'History' },
];

function freshPending(approval: Approval) {
  return approval.status === 'pending' && !approval.stale && !approval.expired;
}
function freshApproved(approval: Approval) {
  return (
    approval.status === 'approved_once' && !approval.stale && !approval.expired
  );
}
function matchesFilter(approval: Approval, filter: FilterId) {
  if (filter === 'pending') return freshPending(approval);
  if (filter === 'approved') return freshApproved(approval);
  if (filter === 'history')
    return approval.status === 'revoked' || approval.status === 'consumed';
  return true;
}

export function Approvals() {
  const t = useTranslations();
  const ledger = useList<Approval>('approvals'),
    drafts = useList<Draft>('drafts'),
    catalog = useList<Connector>('connectors'),
    queue = useList<Run>('queue');
  const { reload: reloadLedger } = ledger;
  const { reload: reloadDrafts } = drafts;
  const { reload: reloadQueue } = queue;
  const [draftId, setDraftId] = useState('');
  const [destination, setDestination] = useState('X');
  const [account, setAccount] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState('');
  const [filter, setFilter] = useState<FilterId>('all');
  const [query, setQuery] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [pendingRunDecision, setPendingRunDecision] =
    useState<PendingRunDecision | null>(null);
  const [openPreviews, setOpenPreviews] = useState<Record<string, boolean>>({});
  const [draftPreviews, setDraftPreviews] = useState<
    Record<string, DraftPreviewSnapshot>
  >({});
  const [loadingPreviewIds, setLoadingPreviewIds] = useState<
    Record<string, boolean>
  >({});

  async function toggleCopyPreview(rowKey: string, targetDraftId: string) {
    const nextOpen = !openPreviews[rowKey];
    setOpenPreviews((prev) => ({ ...prev, [rowKey]: nextOpen }));
    if (
      !nextOpen ||
      draftPreviews[targetDraftId] ||
      loadingPreviewIds[targetDraftId]
    ) {
      return;
    }
    setLoadingPreviewIds((prev) => ({ ...prev, [targetDraftId]: true }));
    try {
      const data = await request<{
        title?: string;
        body?: string;
        versions?: Record<string, string>;
        channelSettings?: Record<string, string>;
      }>('drafts/' + encodeURIComponent(targetDraftId));
      setDraftPreviews((prev) => ({
        ...prev,
        [targetDraftId]: {
          title: data.title ?? '',
          body: data.body ?? '',
          versions: data.versions ?? {},
          channelSettings: data.channelSettings ?? {},
        },
      }));
    } catch (reason: unknown) {
      setDraftPreviews((prev) => ({
        ...prev,
        [targetDraftId]: {
          title: '',
          body: '',
          versions: {},
          error:
            reason instanceof Error
              ? reason.message
              : 'Could not load draft copy.',
        },
      }));
    } finally {
      setLoadingPreviewIds((prev) => ({ ...prev, [targetDraftId]: false }));
    }
  }

  function renderInlineCopyPreview(
    rowKey: string,
    targetDraftId: string,
    channelId: string,
  ) {
    if (!openPreviews[rowKey]) return null;
    const isLoading = Boolean(loadingPreviewIds[targetDraftId]);
    const snapshot = draftPreviews[targetDraftId];
    if (isLoading || !snapshot) {
      return (
        <div
          className="op-review-copy-preview"
          data-review-copy-preview={rowKey}
        >
          <small>Loading channel copy…</small>
        </div>
      );
    }
    if (snapshot.error) {
      return (
        <div
          className="op-review-copy-preview"
          data-review-copy-preview={rowKey}
        >
          <p role="alert">{snapshot.error}</p>
        </div>
      );
    }
    const isCustom = snapshot.versions[channelId] !== undefined;
    const resolvedCopy = channelCopy(
      snapshot.versions,
      snapshot.body,
      channelId,
      false,
    );
    const isThread = threadChannels.includes(channelId);
    const posts = isThread ? threadPosts(resolvedCopy) : [resolvedCopy];
    const totalChars = Array.from(resolvedCopy).length;
    const redditSub = snapshot.channelSettings?.reddit_subreddit?.trim();
    const redditTitle = snapshot.channelSettings?.reddit_title?.trim();
    return (
      <div
        className="op-review-copy-preview"
        data-review-copy-preview={rowKey}
      >
        <div className="op-review-copy-head">
          <span className="op-tag route">
            {channel(channelId)} · {isCustom ? 'Custom copy' : 'Shared copy'}
          </span>
          <small>
            {isThread && posts.length > 1
              ? `${posts.length} posts · `
              : ''}
            {totalChars} chars
          </small>
        </div>
        {channelId === 'Reddit' && (redditSub || redditTitle) && (
          <small className="op-review-copy-meta">
            {redditSub ? `r/${redditSub.replace(/^\/?r\//i, '')}` : ''}
            {redditSub && redditTitle ? ' · ' : ''}
            {redditTitle ?? ''}
          </small>
        )}
        {posts.length > 1 ? (
          <ol className="op-review-copy-thread">
            {posts.map((post, idx) => (
              <li key={idx}>
                <small>Post {idx + 1}</small>
                <p>{post.trim() || '(Empty post)'}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="op-review-copy-body">
            {resolvedCopy.trim() || '(No copy written yet)'}
          </p>
        )}
      </div>
    );
  }

  useEffect(() => {
    request<{ role: string }>('session')
      .then((session) => setRole(session.role))
      .catch((reason: unknown) =>
        setError(
          reason instanceof Error
            ? reason.message
            : 'Could not load the session.',
        ),
      );
  }, []);
  useEffect(() => {
    const onDemoChanged = () => {
      reloadLedger();
      reloadDrafts();
      reloadQueue();
    };
    window.addEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
    window.addEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    return () => {
      window.removeEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
      window.removeEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    };
  }, [reloadLedger, reloadDrafts, reloadQueue]);

  const selected = drafts.data.find((draft) => draft.id === draftId);
  const canDecide = role === 'approver' || role === 'administrator';
  const counts = {
    pending: ledger.data.filter(freshPending).length,
    approved: ledger.data.filter(freshApproved).length,
    stale: ledger.data.filter((approval) => approval.stale || approval.expired)
      .length,
    total: ledger.data.length,
  };
  const activeLedgerScopes = new Set(
    ledger.data
      .filter((approval) => freshPending(approval) || freshApproved(approval))
      .map((approval) =>
        JSON.stringify([
          approval.draftId,
          approval.channelId,
          approval.accountLabel ?? '',
        ]),
      ),
  );
  const pendingRunItemsMap = new Map<string, PendingRunApproval>();
  for (const run of queue.data) {
    if (run.status === 'canceled') continue;
    for (const item of run.items) {
      if (item.a3Status !== 'pending') continue;
      const scope = JSON.stringify([
        run.draftId,
        item.channelId,
        item.accountLabel ?? '',
      ]);
      if (activeLedgerScopes.has(scope) || pendingRunItemsMap.has(scope)) {
        continue;
      }
      pendingRunItemsMap.set(scope, {
        key: `${run.id}:${item.channelId}:${item.accountLabel ?? ''}`,
        runId: run.id,
        draftId: run.draftId,
        draftRevision: run.draftRevision,
        campaignLabel: run.draftTitle || 'Untitled',
        channelId: item.channelId,
        connectorId: item.connectorId,
        accountLabel: item.accountLabel ?? null,
      });
    }
  }
  const allPendingRunItems = [...pendingRunItemsMap.values()];
  const channels = [
    ...new Set([
      ...ledger.data.map((approval) => approval.channelId),
      ...allPendingRunItems.map((item) => item.channelId),
    ]),
  ].sort();
  const needle = query.trim().toLowerCase();
  const visibleRunItems =
    filter === 'all' || filter === 'pending'
      ? allPendingRunItems.filter((item) => {
          if (channelFilter && item.channelId !== channelFilter) return false;
          if (!needle) return true;
          return [
            item.campaignLabel,
            item.accountLabel ?? '',
            item.channelId,
            channel(item.channelId),
            provider(item.connectorId),
          ]
            .join(' ')
            .toLowerCase()
            .includes(needle);
        })
      : [];
  const visible = ledger.data.filter((approval) => {
    if (!matchesFilter(approval, filter)) return false;
    if (channelFilter && approval.channelId !== channelFilter) return false;
    if (!needle) return true;
    return [
      approval.campaignLabel,
      approval.accountLabel ?? '',
      approval.note,
      approval.channelId,
      channel(approval.channelId),
    ]
      .join(' ')
      .toLowerCase()
      .includes(needle);
  });

  const reviewKey = JSON.stringify([filter, channelFilter, query]);
  const [reviewDisplay, setReviewDisplay] = useState({
    key: '',
    runs: 50,
    approvals: 50,
  });
  const runLimit = reviewDisplay.key === reviewKey ? reviewDisplay.runs : 50;
  const approvalLimit =
    reviewDisplay.key === reviewKey ? reviewDisplay.approvals : 50;
  function showMore(kind: 'runs' | 'approvals') {
    setReviewDisplay({
      key: reviewKey,
      runs: runLimit + (kind === 'runs' ? 50 : 0),
      approvals: approvalLimit + (kind === 'approvals' ? 50 : 0),
    });
  }

  async function save(id?: string, status?: Decision, note?: string) {
    if (!id && !selected) return;
    setBusy(true);
    setError('');
    const trimmed = note?.trim();
    try {
      await request(
        'approvals' + (id ? '/' + id : ''),
        id ? 'PATCH' : 'POST',
        id
          ? trimmed
            ? { status, note: trimmed }
            : { status }
          : {
              draftId,
              draftRevision: selected?.revision,
              channelId: destination,
              campaignLabel: selected?.title || 'Untitled',
              accountLabel: account.trim() || null,
            },
      );
      setPendingAction(null);
      ledger.reload();
      queue.reload();
      if (!id) {
        setDraftId('');
        setAccount('');
      }
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'Could not save approval.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function decideRunItem(
    item: PendingRunApproval,
    status: 'pending' | 'approved_once',
    note = '',
  ) {
    setBusy(true);
    setError('');
    try {
      const trimmed = note.trim();
      await request('approvals', 'POST', {
        draftId: item.draftId,
        channelId: item.channelId,
        campaignLabel: item.campaignLabel,
        accountLabel: item.accountLabel,
        status,
        ...(trimmed ? { note: trimmed } : {}),
      });
      setPendingRunDecision(null);
      ledger.reload();
      queue.reload();
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'Could not save approval.',
      );
    } finally {
      setBusy(false);
    }
  }

  function openDecision(id: string, status: Decision) {
    setPendingAction({ id, status, note: '' });
  }

  return (
    <section className="op op-a3 op-card">
      <div className="op-between">
        <h2>
          <ShieldCheck size={20} />
          A3 approvals
        </h2>
      </div>
      <p>
        Each approval applies to one version, channel and account. Approval does not enable publishing.
      </p>
      <dl className="op-kpi op-a3-kpi" data-a3-summary="true">
        <div className="op-card" data-a3-kpi="pending">
          <dt>Pending</dt>
          <dd>{counts.pending}</dd>
        </div>
        <div className="op-card" data-a3-kpi="approved_once">
          <dt>Approved once</dt>
          <dd>{counts.approved}</dd>
        </div>
        <div className="op-card" data-a3-kpi="stale">
          <dt>Expired or outdated</dt>
          <dd>{counts.stale}</dd>
        </div>
        <div className="op-card" data-a3-kpi="total">
          <dt>Total</dt>
          <dd>{counts.total}</dd>
        </div>
      </dl>
      <div className="op-a3-tools">
        <fieldset className="op-a3-filters" aria-label="Filter by status">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              data-a3-filter={item.id}
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </fieldset>
        <input
          aria-label="Search approvals"
          placeholder="Search campaigns, accounts or notes"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select
          aria-label="Filter by channel"
          value={channelFilter}
          onChange={(event) => setChannelFilter(event.target.value)}
        >
          <option value="">All channels</option>
          {channels.map((id) => (
            <option key={id} value={id}>
              {channel(id)}
            </option>
          ))}
        </select>
      </div>
      <form
        className="op-row"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <select
          aria-label="Draft for A3"
          required
          value={draftId}
          onChange={(event) => setDraftId(event.target.value)}
        >
          <option value="">Select a draft</option>
          {drafts.data.map((draft) => (
            <option value={draft.id} key={draft.id}>
              {draft.title || 'Untitled'} · v{draft.revision}
            </option>
          ))}
        </select>
        <select
          aria-label="Channel for A3"
          value={destination}
          onChange={(event) => setDestination(event.target.value)}
        >
          {[...new Set(catalog.data.flatMap((connector) => connector.channels))]
            .sort()
            .map((id) => (
              <option key={id} value={id}>
                {channel(id)}
              </option>
            ))}
        </select>
        <input
          placeholder="Optional account"
          aria-label="Account for A3"
          value={account}
          onChange={(event) => setAccount(event.target.value)}
        />
        <button className="op-primary" disabled={!selected || busy}>
          <Plus size={15} />
          {t('Request A3')}
        </button>
      </form>
      {(error || ledger.error || catalog.error || drafts.error) && (
        <p role="alert">
          {error || ledger.error || catalog.error || drafts.error}
        </p>
      )}
      {visibleRunItems.length > 0 && (
        <div className="op-pending-runs-a3" data-pending-runs-a3="true">
          <h3>Simulated runs awaiting A3</h3>
          {visibleRunItems.slice(0, runLimit).map((item) => {
            const deciding =
              pendingRunDecision?.key === item.key ? pendingRunDecision : null;
            const previewOpen = Boolean(openPreviews[item.key]);
            return (
              <div
                className="op-run-a3-item"
                key={item.key}
                data-run-a3-item={item.draftId}
                data-run-a3-channel={item.channelId}
              >
                <Logo id={item.channelId} />
                <div className="op-decision-copy">
                  <b>{item.campaignLabel}</b>
                  <small>
                    {channel(item.channelId)} · {provider(item.connectorId)} ·{' '}
                    {item.accountLabel || 'No account assigned'}
                  </small>
                </div>
                <div className="op-decision-actions">
                  <span className="op-tag" data-revision-badge="true">
                    v{item.draftRevision}
                  </span>
                  <Badge value="pending" />
                  <button
                    type="button"
                    className="op-review-preview-btn"
                    data-review-preview-toggle={item.key}
                    aria-expanded={previewOpen}
                    onClick={() => void toggleCopyPreview(item.key, item.draftId)}
                  >
                    <Eye size={13} aria-hidden="true" />
                    Preview copy
                    {previewOpen ? (
                      <ChevronUp size={13} aria-hidden="true" />
                    ) : (
                      <ChevronDown size={13} aria-hidden="true" />
                    )}
                  </button>
                  <Link
                    className="op-button"
                    href={'/?draft=' + encodeURIComponent(item.draftId)}
                  >
                    {t('Open in Composer')}
                  </Link>
                  {canDecide && deciding ? (
                    <fieldset
                      className="op-confirm"
                      aria-label="Confirm approval"
                    >
                      <input
                        aria-label="Reviewer note"
                        maxLength={2000}
                        placeholder="Reviewer note (optional)"
                        value={deciding.note}
                        onChange={(event) =>
                          setPendingRunDecision({
                            ...deciding,
                            note: event.target.value,
                          })
                        }
                      />
                      <button
                        type="button"
                        className="op-primary"
                        disabled={busy}
                        onClick={() =>
                          void decideRunItem(
                            item,
                            'approved_once',
                            deciding.note,
                          )
                        }
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setPendingRunDecision(null)}
                      >
                        {t('Cancel')}
                      </button>
                    </fieldset>
                  ) : (
                    <>
                      {canDecide ? (
                        <button
                          type="button"
                          className="op-approve-btn"
                          disabled={busy}
                          onClick={() =>
                            setPendingRunDecision({
                              key: item.key,
                              item,
                              note: '',
                            })
                          }
                        >
                          {t('Approve once')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void decideRunItem(item, 'pending')}
                        >
                          {t('Request A3')}
                        </button>
                      )}
                    </>
                  )}
                </div>
                {renderInlineCopyPreview(item.key, item.draftId, item.channelId)}
              </div>
            );
          })}
          {visibleRunItems.length > 50 && (
            <div className="op-row" data-review-display="runs" style={{ marginTop: 12 }}>
              <small>
                {'Showing ' + Math.min(runLimit, visibleRunItems.length) + ' of ' + visibleRunItems.length + ' simulated items. Search and filters include all items.'}
              </small>
              {runLimit < visibleRunItems.length && (
                <button type="button" onClick={() => showMore('runs')}>
                  Show more simulated items
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {ledger.busy ? (
        <p>Loading approvals…</p>
      ) : !ledger.data.length && !allPendingRunItems.length ? (
        <EmptyStateCard
          compact
          testId="reviews-a3"
          title="No active A3 approvals"
          description="Load a sample campaign to review an A3 request or create a draft."
          onSeeded={() => {
            ledger.reload();
            drafts.reload();
            queue.reload();
          }}
        />
      ) : !visible.length && !visibleRunItems.length ? (
        <p>No approvals match this filter.</p>
      ) : (
        visible.slice(0, approvalLimit).map((approval) => {
          const deciding =
            pendingAction?.id === approval.id ? pendingAction : null;
          const open = approval.status === 'pending' || approval.status === 'approved_once';
          const canPreview = freshPending(approval);
          const previewKey = `approval:${approval.id}`;
          const previewOpen = Boolean(openPreviews[previewKey]);
          return (
            <div className="op-decision" key={approval.id}>
              <Logo id={approval.channelId} />
              <div className="op-decision-copy">
                <b>{approval.campaignLabel}</b>
                <small>
                  {channel(approval.channelId)} ·{' '}
                  {approval.accountLabel || 'No account assigned'}
                </small>
                {approval.note.trim() ? (
                  <p className="op-reviewer-note">
                    Reviewer note: {approval.note}
                  </p>
                ) : null}
                {approval.stale ? (
                  <p className="op-a3-explain">
                    This approval applies to v{approval.draftRevision}. The current draft is v
                    {approval.currentRevision}.
                  </p>
                ) : null}
                {approval.expired ? (
                  <p className="op-a3-explain">
                    This approval has expired and can no longer be used.
                  </p>
                ) : null}
              </div>
              <div className="op-decision-actions">
                <span className="op-tag" data-revision-badge="true">
                  v{approval.draftRevision}
                </span>
                <Badge
                  value={
                    approval.stale
                      ? 'stale'
                      : approval.expired
                        ? 'expired'
                        : approval.status
                  }
                />
                {canPreview && (
                  <button
                    type="button"
                    className="op-review-preview-btn"
                    data-review-preview-toggle={previewKey}
                    aria-expanded={previewOpen}
                    onClick={() =>
                      void toggleCopyPreview(previewKey, approval.draftId)
                    }
                  >
                    <Eye size={13} aria-hidden="true" />
                    Preview copy
                    {previewOpen ? (
                      <ChevronUp size={13} aria-hidden="true" />
                    ) : (
                      <ChevronDown size={13} aria-hidden="true" />
                    )}
                  </button>
                )}
                <Link
                  className="op-button"
                  href={'/?draft=' + encodeURIComponent(approval.draftId)}
                >
                  {t('Open in Composer')}
                </Link>
                {canDecide && open && deciding ? (
                  <fieldset
                    className="op-confirm"
                    aria-label={
                      deciding.status === 'approved_once'
                        ? 'Confirm approval'
                        : 'Confirm revocation'
                    }
                  >
                    <input
                      aria-label="Reviewer note"
                      maxLength={2000}
                      placeholder="Reviewer note (optional)"
                      value={deciding.note}
                      onChange={(event) =>
                        setPendingAction({
                          ...deciding,
                          note: event.target.value,
                        })
                      }
                    />
                    <button
                      type="button"
                      className="op-primary"
                      disabled={busy}
                      onClick={() =>
                        void save(approval.id, deciding.status, deciding.note)
                      }
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setPendingAction(null)}
                    >
                      {t('Cancel')}
                    </button>
                  </fieldset>
                ) : null}
                {canDecide && open && !deciding ? (
                  <>
                    {freshPending(approval) ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openDecision(approval.id, 'approved_once')}
                      >
                        {t('Approve once')}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="op-danger"
                      disabled={busy}
                      onClick={() => openDecision(approval.id, 'revoked')}
                    >
                      Revoke
                    </button>
                  </>
                ) : null}
              </div>
              {canPreview &&
                renderInlineCopyPreview(
                  previewKey,
                  approval.draftId,
                  approval.channelId,
                )}
            </div>
          );
        })
      )}
      {!ledger.busy && visible.length > 50 && (
        <div className="op-row" data-review-display="approvals" style={{ marginTop: 12 }}>
          <small>
            {'Showing ' + Math.min(approvalLimit, visible.length) + ' of ' + visible.length + ' approvals. Search and filters include all approvals.'}
          </small>
          {approvalLimit < visible.length && (
            <button type="button" onClick={() => showMore('approvals')}>
              Show more approvals
            </button>
          )}
        </div>
      )}
    </section>
  );
}
