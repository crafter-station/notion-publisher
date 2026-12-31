'use client';
import { useBrandLibrary, matchesBrand } from '../lib/active-brand';
import { abortWithReason, isAbortError } from '../lib/abort';
import { useTranslations } from '../lib/i18n';
import { useEffect, useState } from 'react';
export function PlanningView({ onOpen }: { onOpen: (id: string) => void }) {
  const t = useTranslations();
  const brandLibrary = useBrandLibrary();
  const [items, setItems] = useState<
    { id: string; title: string; body: string; status: string }[]
  >([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/drafts', { signal: controller.signal })
      .then(async (response) => {
        const data = (await response.json()) as {
          items: { id: string; title: string; body: string; status: string }[];
          error?: { message: string };
        };
        if (!response.ok)
          throw new Error(
            data.error?.message || 'Could not load drafts.',
          );
        setItems(data.items);
      })
      .catch((error) => {
        if (!isAbortError(error, controller.signal)) setError(error instanceof Error ? error.message : 'Could not load drafts.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => abortWithReason(controller, 'Cancelled');
  }, [refresh]);
  return (
    <section className="mode-view" aria-labelledby="plan-heading">
      <div className="mode-view-heading">
        <div>
          <h1 id="plan-heading">{t('Plan')}</h1>
          <p>Prepare drafts and track reviews.</p>
        </div>
        <button
          onClick={() => { setLoading(true); setError(''); setRefresh((value) => value + 1); }}
          disabled={loading}
        >
          {t('Refresh')}
        </button>
      </div>
      <p className="mode-caption">
        Up to 100 recent drafts. Scheduling and delivery are unavailable in this view.
      </p>
      {loading ? (
        <output>Loading drafts…</output>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : (
        <div className="planning-columns">
          {(
            [
              ['draft', t('Drafts')],
              ['in_review', 'In review'],
              ['approved', 'Approved'],
            ] as const
          ).map(([status, label]) => (
            <section key={status}>
              <h2>
                {label}
                <span>
                  {items.filter((item) => item.status === status && matchesBrand(brandLibrary.active, item.id, brandLibrary.assignments)).length}
                </span>
              </h2>
              {items
                .filter((item) => item.status === status)
                .map((item) => (
                  <button
                    className="planning-draft"
                    key={item.id}
                    onClick={() => onOpen(item.id)}
                  >
                    <strong>{item.title || 'Untitled'}</strong>
                    <p>{item.body || 'No copy'}</p>
                    <small>{t('Open in Composer')}</small>
                  </button>
                ))}
              {!items.some((item) => item.status === status) && (
                <p className="mode-caption">
                  No drafts at this stage.
                </p>
              )}
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
