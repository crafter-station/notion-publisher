'use client';

// Multi-instance provider accounts: add another account, rename, edit channels, remove, health per instance.
// Shows env var NAMES only, never values.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { sortChannelIdsByPopularity } from '../lib/channel-order';
import {
  defaultEnvVarName,
  providerDefinitions,
  routeText,
  type ChannelMapEntry,
  type ProviderInstance,
} from '../lib/provider-instances';
import { PROVIDER_INSTANCES_CHANGED_EVENT } from '../lib/use-onboarding';

type Payload = { instances: ProviderInstance[]; channelMap: ChannelMapEntry[] };

async function call(method: string, path: string, body?: unknown): Promise<Payload> {
  const res = await fetch('/api/v1/provider-instances' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json()) as Payload & { error?: { message: string } };
  if (!res.ok) throw new Error(data.error?.message ?? 'Request failed');
  return data;
}

export function ProviderInstancesPanel({ compact = false }: { compact?: boolean }) {
  const [data, setData] = useState<Payload>({ instances: [], channelMap: [] });
  const [provider, setProvider] = useState('zernio');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [channelEdit, setChannelEdit] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await call('GET', ''));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load provider accounts');
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/provider-instances')
      .then((res) => res.json() as Promise<Payload>)
      .then((next) => {
        if (!cancelled && Array.isArray(next.instances)) setData(next);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load provider accounts');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const run = async (fn: () => Promise<Payload>) => {
    setBusy(true);
    setError('');
    try {
      setData(await fn());
      window.dispatchEvent(new Event(PROVIDER_INSTANCES_CHANGED_EVENT));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  };

  const countFor = (id: string) => data.instances.filter((i) => i.provider === id).length;
  const nextEnv = defaultEnvVarName(provider, countFor(provider) + 1);

  return (
    <section className="provider-instances" data-provider-instances="true" aria-label="Provider accounts">
      <header className="provider-instances-head">
        <div>
          <h2>Provider accounts</h2>
          <p>Connect several accounts of the same provider from Connect apps. Keys stay on this device. This list is a shortcut.</p>
        </div>
        <div className="provider-instances-actions">
          <Link href="/connectors">Connect apps</Link>
          <button type="button" onClick={() => void load()} disabled={busy}>Refresh health</button>
        </div>
      </header>

      <form
        className="provider-instances-add"
        data-provider-instance-add="true"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => call('POST', '', { provider, label: label.trim() || undefined })).then(() => setLabel(''));
        }}
      >
        <label>
          Provider
          <select value={provider} onChange={(e) => setProvider(e.target.value)} data-provider-instance-provider="true">
            {providerDefinitions.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
        </label>
        <label>
          Account label
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={'Account ' + (countFor(provider) + 1)} data-provider-instance-label="true" />
        </label>
        <small data-provider-instance-next-env="true">Env var name: {nextEnv}</small>
        <button type="submit" disabled={busy} data-provider-instance-submit="true">
          {countFor(provider) ? 'Add another account' : 'Add account'}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}

      <ul className="provider-instances-list">
        {data.instances.map((inst) => (
          <li key={inst.id} data-provider-instance={inst.id} data-provider-instance-provider-id={inst.provider}>
            <div className="provider-instances-row">
              {editing === inst.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(() => call('PATCH', '/' + inst.id, { label: editLabel })).then(() => setEditing(null));
                  }}
                >
                  <input aria-label="New account label" value={editLabel} onChange={(e) => setEditLabel(e.target.value)} data-provider-instance-rename-input="true" />
                  <button type="submit" disabled={busy}>Save label</button>
                </form>
              ) : (
                <strong data-provider-instance-name="true">{inst.providerLabel} · {inst.label}</strong>
              )}
              <code data-provider-instance-env="true">{inst.envVarName}</code>
              <span className={'provider-instance-health is-' + inst.health} data-provider-instance-health={inst.health}>
                {inst.health === 'configured' ? 'Configured' : inst.health === 'missing_env' ? 'Missing key: ' + inst.envVarName : 'Unchecked'}
              </span>
              <span className="provider-instances-actions">
                <button type="button" onClick={() => { setEditing(inst.id); setEditLabel(inst.label); }} data-provider-instance-rename="true">Rename</button>
                <button type="button" onClick={() => setChannelEdit(channelEdit === inst.id ? null : inst.id)} data-provider-instance-channels-toggle="true">Channels ({inst.channels.length})</button>
                <button type="button" onClick={() => void run(() => call('DELETE', '/' + inst.id))} disabled={busy} data-provider-instance-remove="true">Remove</button>
              </span>
            </div>
            {channelEdit === inst.id && (
              <div className="provider-instances-channels" data-provider-instance-channels="true">
                {sortChannelIdsByPopularity(
                  (providerDefinitions.find((p) => p.id === inst.provider)?.channels ?? []).concat(
                    inst.channels.filter((c) => !(providerDefinitions.find((p) => p.id === inst.provider)?.channels ?? []).includes(c)),
                  ),
                ).map((c) => (
                  <label key={c}>
                    <input
                      type="checkbox"
                      checked={inst.channels.includes(c)}
                      onChange={(e) => {
                        const next = e.target.checked ? [...inst.channels, c] : inst.channels.filter((x) => x !== c);
                        void run(() => call('PATCH', '/' + inst.id, { channels: next }));
                      }}
                    />
                    {c}
                  </label>
                ))}
              </div>
            )}
          </li>
        ))}
        {!data.instances.length && <li className="provider-instances-empty">No provider accounts yet. Add the first account of a provider above.</li>}
      </ul>

      {!compact && (
        <div className="provider-instances-map" data-provider-channel-map="true">
          <h3>Aggregated channel map</h3>
          <ul>
            {data.channelMap.map((entry) => (
              <li key={entry.channel} data-channel-map-entry={entry.channel}>
                <strong>{entry.channel}</strong>
                <span>{entry.routes.map((r) => routeText(r.providerLabel, r.accountLabel)).join(', ')}</span>
              </li>
            ))}
            {!data.channelMap.length && <li>No channels routed through provider accounts yet.</li>}
          </ul>
        </div>
      )}
    </section>
  );
}
