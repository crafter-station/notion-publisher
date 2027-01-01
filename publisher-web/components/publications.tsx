'use client';

import { useEffect, useRef, useState, type Ref } from 'react';
import { matchesBrand, useBrandLibrary } from '../lib/active-brand';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import type { EventDraft } from '../lib/event-fanout';
import { useTranslations } from '../lib/i18n';
import { formatLimaStamp } from '../lib/schedule-stagger';
import { channel, provider, request, useList } from './dispatch-ui';

type Plan = {
  draftId?: string;
  revision?: number;
  event?: EventDraft;
  targets: { channel: string; provider?: string }[];
  scheduledAt?: string | null;
};

type Publication = {
  id: string;
  brandId?: string;
  draftId?: string | null;
  channel: string;
  provider: string;
  account: string;
  brand: string;
  title: string;
  status:
    | 'ready'
    | 'scheduled'
    | 'sending'
    | 'sent'
    | 'failed'
    | 'unknown'
    | 'manual'
    | 'canceled';
  scheduledAt: string | null;
  receipt?: string;
  error?: string;
};

type Result = { items: Publication[] };
type Confirmation = Result & { body: Record<string, unknown>; label: string };
const changed = 'open-publisher:publications-changed';

function Destination({ item }: { item: Publication }) {
  return (
    <div className="publication-target" data-publication-status={item.status}>
      <strong>
        {channel(item.channel)} · {provider(item.provider)}
      </strong>
      <span>
        Account: {item.account || 'Unassigned'} · Brand: {item.brand || 'None'}
      </span>
      <span>
        {item.title || 'Untitled'} ·{' '}
        {item.scheduledAt
          ? formatLimaStamp(item.scheduledAt) + ' Lima'
          : 'Immediate'}
      </span>
      <b>{item.status === 'manual' ? 'Manual handoff' : item.status}</b>
      {item.receipt && <span>Receipt: {item.receipt}</span>}
      {item.error && <span role="alert">{item.error}</span>}
      {item.status === 'unknown' && (
        <span>
          Check the provider before taking further action. Delivery could not be
          verified.
        </span>
      )}
    </div>
  );
}

function Review({
  review,
  dismiss,
  complete,
}: {
  review: Confirmation;
  dismiss: () => void;
  complete: (items: Publication[]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const t = useTranslations();
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  async function confirm() {
    if (sending || error) return;
    setSending(true);
    try {
      const result = await request<Result>('publications', 'POST', review.body);
      complete(result.items);
      window.dispatchEvent(new Event(changed));
    } catch (e) {
      setError((e as Error).message + ' Check the queue before trying again.');
    } finally {
      setSending(false);
    }
  }
  return createPortal(
    <dialog
      className="op publication-dialog"
      ref={dialog}
      aria-labelledby="publication-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!sending) dismiss();
      }}
    >
      <h2 id="publication-title">Confirm {review.label.toLowerCase()}</h2>
      {review.items.map((item) => (
        <Destination key={item.channel} item={item} />
      ))}
      {error && <p role="alert">{error}</p>}
      <div className="op-row">
        <button type="button" disabled={sending} onClick={dismiss}>
          {review.body.action === 'cancel' ? 'Keep scheduled' : t('Cancel')}
        </button>
        <button
          type="button"
          className="op-primary"
          data-publication-confirm="true"
          disabled={
            sending ||
            Boolean(error) ||
            review.items.every((item) => item.status === 'manual')
          }
          onClick={() => void confirm()}
        >
          {sending ? 'Processing…' : review.label}
        </button>
      </div>
    </dialog>,
    document.body,
  );
}

export function PublishAction({
  plan,
  disabled,
  scheduled,
  buttonRef,
  onError,
}: {
  plan: () => Plan;
  disabled?: boolean;
  scheduled?: boolean;
  buttonRef?: Ref<HTMLButtonElement>;
  onError?: (message: string) => void;
}) {
  const t = useTranslations();
  const [review, setReview] = useState<Confirmation | null>(null);
  const [items, setItems] = useState<Publication[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const label = scheduled ? t('Schedule') : t('Publish');
  async function prepare() {
    setBusy(true);
    setError('');
    onError?.('');
    setItems([]);
    try {
      const body = plan();
      if (
        scheduled &&
        (!body.scheduledAt || !(Date.parse(body.scheduledAt) > Date.now()))
      ) {
        throw new Error('Choose a future time in America/Lima.');
      }
      const { items, confirmation } = await request<
        Result & { confirmation: string }
      >('publications', 'POST', { ...body, action: 'prepare' });
      setReview({
        label,
        items,
        body: { ...body, confirmation, action: 'confirm' },
      });
    } catch (e) {
      setError((e as Error).message);
      onError?.((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="op-primary"
        data-publication-prepare="true"
        ref={buttonRef}
        disabled={disabled || busy || !!review}
        onClick={() => void prepare()}
      >
        {busy ? 'Checking targets…' : label}
      </button>
      {error && <p role="alert">{error}</p>}
      {review && (
        <Review
          review={review}
          dismiss={() => setReview(null)}
          complete={(rows) => {
            setReview(null);
            setItems(rows);
          }}
        />
      )}
      {items.length > 0 && (
        <output>
          {items.map((item) => (
            <Destination key={item.id} item={item} />
          ))}
          <Link href="/queue">View publications in queue</Link>
        </output>
      )}
    </>
  );
}

export function Publications({
  scheduledOnly = false,
}: {
  scheduledOnly?: boolean;
}) {
  const { data, error, reload } = useList<Publication>('publications');
  const library = useBrandLibrary();
  const [review, setReview] = useState<Confirmation | null>(null);
  useEffect(() => {
    window.addEventListener(changed, reload);
    const interval = window.setInterval(reload, 15000);
    return () => {
      window.removeEventListener(changed, reload);
      window.clearInterval(interval);
    };
  }, [reload]);
  const visible = data.filter((i) => {
    if (!library.active) return true;
    if (i.brandId) return i.brandId === library.active;
    return matchesBrand(library.active, i.draftId, library.assignments);
  });
  const rows = scheduledOnly
    ? visible
        .filter((i) => i.status === 'scheduled')
        .sort((a, b) =>
          (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''),
        )
    : visible;
  return (
    <section className="op-card publications" data-publications="true">
      <h2>
        {scheduledOnly ? 'Scheduled publications' : 'Publications'} (
        {rows.length})
      </h2>
      {error && <p role="alert">{error}</p>}
      {rows.length > 0 && (
        <div className="publication-list">
          {rows.map((item) => (
            <div className="op-between" key={item.id}>
              <Destination item={item} />
              {(item.status === 'scheduled' || item.status === 'failed') && (
                <button
                  type="button"
                  onClick={() =>
                    setReview({
                      items: [item],
                      label:
                        item.status === 'scheduled'
                          ? 'Cancel publication'
                          : 'Retry channel',
                      body: {
                        id: item.id,
                        confirmed: true,
                        action:
                          item.status === 'scheduled' ? 'cancel' : 'retry',
                      },
                    })
                  }
                >
                  {item.status === 'scheduled'
                    ? 'Cancel publication'
                    : 'Retry channel'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {review && (
        <Review
          review={review}
          dismiss={() => setReview(null)}
          complete={() => setReview(null)}
        />
      )}
    </section>
  );
}
