'use client';
import { useEffect, useState } from 'react';
import type { ConnectionInventory } from '../lib/server/connections';
const channels = ['X', 'LinkedIn', 'Threads', 'Bluesky', 'Mastodon'];
type Receipt = {
  social_set_id: number;
  revision: number;
  state: string;
  receipt: { private_url: string } | null;
};
export function TypefullyExport({
  draftId,
  revision,
  dirty,
  allowedAccounts,
}: {
  draftId: string;
  revision: number;
  dirty: boolean;
  allowedAccounts?: string[];
}) {
  const [connection, setConnection] = useState<ConnectionInventory | null>(
    null,
  );
  const [group, setGroup] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const path = '/api/v1/drafts/' + encodeURIComponent(draftId) + '/typefully';
  useEffect(() => {
    let active = true;
    fetch(path)
      .then(async (response) => {
        if (!response.ok)
          throw new Error('Could not check Typefully status.');
        const result = (await response.json()) as { items: Receipt[] };
        if (active) setReceipts(result.items);
      })
      .catch((error) => {
        if (active) setMessage(error.message);
      });
    return () => {
      active = false;
    };
  }, [path]);
  async function loadAccounts() {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/v1/connections?provider=typefully', {
        signal: AbortSignal.timeout(45000),
      });
      const result = (await response.json()) as {
        items: ConnectionInventory[];
      };
      if (!response.ok)
        throw new Error('Could not check accounts.');
      const found = result.items.find(
        (item: ConnectionInventory) => item.provider === 'typefully',
      );
      if (found?.state !== 'read_verified')
        throw new Error(found?.message || 'Typefully is unavailable.');
      const filtered = {...found, groups: found.groups.filter(group => allowedAccounts === undefined || group.channelIds.some(id => allowedAccounts.includes(id)))};
      setConnection(filtered);
      setGroup(filtered.groups[0]?.id || '');
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function send() {
    if (dirty || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          revision,
          socialSetId: Number(group),
          channels: selected,
        }),
      });
      const result = (await response.json()) as {
        revision: number;
        receipt: { private_url: string };
        message?: string;
        error?: { message: string };
      };
      if (!response.ok)
        throw new Error(
          result.error?.message || 'Could not confirm the export.',
        );
      setReceipts((previous) => [
        ...previous.filter((item) => item.social_set_id !== Number(group)),
        {
          social_set_id: Number(group),
          revision: result.revision,
          state: 'created',
          receipt: result.receipt,
        },
      ]);
      setMessage(
        result.message ||
          'Private draft created. It is neither scheduled nor published.',
      );
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const existing = receipts.find(
    (item) => String(item.social_set_id) === group,
  );
  const platform: Record<string, string> = {
    X: 'x',
    LinkedIn: 'linkedin',
    Threads: 'threads',
    Bluesky: 'bluesky',
    Mastodon: 'mastodon',
  };
  return (
    <section
      className="typefully-export"
      aria-label="Private Typefully draft"
    >
      <h3>Continue in Typefully</h3>
      <p>
        Create a private copy. Later edits stay here until you update the Typefully draft.
      </p>
      {receipts.map((item) => (
        <p key={item.social_set_id}>
          {item.receipt ? (
            <a href={item.receipt.private_url} target="_blank" rel="noreferrer">
              Open draft · version {item.revision}
            </a>
          ) : (
            'Draft creation is pending or unconfirmed. Check Typefully before trying again.'
          )}
        </p>
      ))}
      {!connection ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void loadAccounts()}
        >
          Check Typefully accounts
        </button>
      ) : (
        <>
          <label>
            Account group
            <select
              value={group}
              disabled={busy}
              onChange={(event) => {
                setGroup(event.target.value);
                setSelected([]);
              }}
            >
              {connection.groups.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <fieldset disabled={busy || !!existing}>
            <legend>Channels for this copy</legend>
            {channels.map((channel) => {
              const connected = connection.accounts.some(
                (account) => account.id === group + ':' + platform[channel] && account.connected && !account.hidden && (allowedAccounts === undefined || allowedAccounts.includes(account.id)),
              );
              return (
                <label key={channel}>
                  <input
                    type="checkbox"
                    checked={selected.includes(channel)}
                    disabled={!connected}
                    onChange={(event) =>
                      setSelected(
                        event.target.checked
                          ? [...selected, channel]
                          : selected.filter((value) => value !== channel),
                      )
                    }
                  />
                  {channel}
                  {!connected && ' · Unavailable in this set'}
                </label>
              );
            })}
          </fieldset>
          <button
            type="button"
            disabled={busy || dirty || !group || !selected.length || !!existing}
            onClick={() => void send()}
          >
            {busy ? 'Processing…' : 'Create private draft'}
          </button>
          {dirty && <p>Save changes before creating a copy.</p>}
        </>
      )}
      {message && <output>{message}</output>}
    </section>
  );
}
