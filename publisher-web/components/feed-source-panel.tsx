'use client';
import { useCallback, useEffect, useState } from 'react';
import {
  UNASSIGNED_BRAND,
  refreshBrandLibrary,
  useBrandLibrary,
} from '../lib/active-brand';

// Run 24: generic RSS/JSON feed source.
// Add a public feed URL, see its items, and turn an item into a draft.

type FeedItem = { id: string; title: string; url: string; summary: string; publishedAt: string | null };
type Feed = { id: string; url: string; title: string; format: string; itemCount: number; lastStatus: string };

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch('/api/v1/' + path, {
    ...init,
    headers: { 'Content-Type': 'application/json' },
  });
  const data = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(data.error?.message || 'Request failed.');
  return data;
}

export function FeedSourcePanel({ compact = false }: { compact?: boolean }) {
  const brandLibrary = useBrandLibrary();
  const activeBrandId =
    brandLibrary.active && brandLibrary.active !== UNASSIGNED_BRAND
      ? brandLibrary.active
      : undefined;
  const [feeds, setFeeds] = useState<Feed[]>([]);
  const [url, setUrl] = useState('');
  const [active, setActive] = useState<{ url: string; title: string; format: string; items: FeedItem[] } | null>(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [created, setCreated] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const data = await call<{ items: Feed[] }>('sources/feeds');
      setFeeds(data.items);
    } catch {
      // Signed out or offline: keep the panel usable for a new URL.
    }
  }, []);
  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/sources/feeds')
      .then((r) => (r.ok ? r.json() : null))
      .then((value: unknown) => {
        const data = value as { items?: Feed[] } | null;
        if (!cancelled && data?.items) setFeeds(data.items);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  async function add(event: { preventDefault(): void }) {
    event.preventDefault();
    if (!url.trim()) return;
    setBusy('add');
    setMessage('');
    try {
      const data = await call<{ feed: { format: string; title: string; items: FeedItem[] } }>('sources/feeds', {
        method: 'POST',
        body: JSON.stringify({ url: url.trim() }),
      });
      setActive({ url: url.trim(), ...data.feed });
      setMessage('Feed loaded · ' + data.feed.items.length + ' items · ' + data.feed.format);
      setUrl('');
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy('');
    }
  }

  async function open(feed: Feed) {
    setBusy(feed.id);
    setMessage('');
    try {
      const data = await call<{ format: string; title: string; items: FeedItem[] }>(
        'sources/feeds/preview?url=' + encodeURIComponent(feed.url),
      );
      setActive({ url: feed.url, ...data });
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy('');
    }
  }

  async function remove(feed: Feed) {
    await call('sources/feeds/' + feed.id, { method: 'DELETE' }).catch(() => undefined);
    if (active?.url === feed.url) setActive(null);
    await load();
  }

  async function makeDraft(item: FeedItem) {
    if (!active) return;
    setBusy(item.id);
    setMessage('');
    try {
      const data = await call<{ draft: { id: string } }>('sources/feeds/draft', {
        method: 'POST',
        body: JSON.stringify({
          url: active.url,
          itemId: item.id,
          ...(activeBrandId ? { brandId: activeBrandId } : {}),
        }),
      });
      setCreated((prev) => ({ ...prev, [item.id]: data.draft.id }));
      void refreshBrandLibrary();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy('');
    }
  }

  return (
    <div className={'feed-source' + (compact ? ' compact' : '')} data-feed-source="true">
      <div className="feed-source-head">
        <strong>RSS/JSON feed</strong>
        <small>Public RSS, Atom or JSON Feed URL. Items become local drafts. Nothing is published.</small>
      </div>
      <form className="feed-source-form" onSubmit={(e) => void add(e)}>
        <input
          type="url"
          data-feed-url="true"
          aria-label="Feed URL"
          placeholder="https://example.com/feed.xml"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button type="submit" data-feed-add="true" disabled={busy === 'add'}>
          {busy === 'add' ? 'Loading…' : 'Add feed'}
        </button>
      </form>
      {message && <output className="feed-source-message" data-feed-message="true">{message}</output>}
      {feeds.length > 0 && (
        <ul className="feed-source-list" data-feed-list="true">
          {feeds.map((feed) => (
            <li key={feed.id} data-feed-id={feed.id}>
              <span className="feed-source-name">{feed.title || feed.url}</span>
              <small>{feed.format} · {feed.itemCount} items</small>
              <button type="button" data-feed-open={feed.id} onClick={() => void open(feed)} disabled={busy === feed.id}>
                View items
              </button>
              <button type="button" className="feed-source-remove" onClick={() => void remove(feed)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {active && (
        <ol className="feed-source-items" data-feed-items="true">
          {active.items.map((item) => (
            <li key={item.id} data-feed-item={item.id}>
              <div>
                <strong>{item.title}</strong>
                <small>
                  {item.publishedAt ? item.publishedAt.slice(0, 10) : 'No date'}
                  {item.url ? ' · ' + item.url : ''}
                </small>
                {item.summary && <p>{item.summary.slice(0, 220)}</p>}
              </div>
              {created[item.id] ? (
                <a href={'/?draft=' + encodeURIComponent(created[item.id])} data-feed-draft-link={item.id}>
                  Open draft
                </a>
              ) : (
                <button type="button" data-feed-make-draft={item.id} onClick={() => void makeDraft(item)} disabled={busy === item.id}>
                  {busy === item.id ? 'Creating…' : 'Create draft'}
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
