'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../../components/local-sign-in';
import { ProviderLogo, ChannelLogo } from '../../../components/brand-logo';
import { accountStatusLabel, accountStatusTone, isConnectedAccount, quotaLine, unlocksLine, type AdapterDoc } from '../../../lib/connect-status';
import { channel } from '../../../lib/channel-labels';
import { sortChannelIdsByPopularity } from '../../../lib/channel-order';
import type { ProviderInstance } from '../../../lib/provider-instances';

type FieldDoc = {
  envBase: string;
  label: string;
  input: 'secret' | 'text';
  required: boolean;
  help?: string;
};

type DetailAdapter = AdapterDoc & {
  keyUrl?: string;
  keyUrlLabel?: string;
  oauthNote?: string;
  fields?: FieldDoc[];
  authMode?: string;
};

type Payload = {
  instances: ProviderInstance[];
  adapters?: DetailAdapter[];
  error?: { message: string };
};

type Brand = { id: string; name: string };

async function call(method: string, path: string, body?: unknown): Promise<Payload> {
  const res = await fetch('/api/v1/provider-instances' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json()) as Payload;
  if (!res.ok) throw new Error(data.error?.message ?? SIGN_IN_REQUIRED);
  return data;
}

export default function ProviderDetailPage() {
  const params = useParams<{ id: string }>();
  const providerId = params.id;
  const [data, setData] = useState<Payload>({ instances: [] });
  const [brands, setBrands] = useState<Brand[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [connectFor, setConnectFor] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [brandId, setBrandId] = useState('');
  const [label, setLabel] = useState('');
  const [oauthWait, setOauthWait] = useState<string | null>(null);

  const adapter = data.adapters?.find((a) => a.id === providerId);
  const accounts = useMemo(
    () => data.instances.filter((i) => i.provider === providerId),
    [data.instances, providerId],
  );

  const refresh = async () => {
    const next = await call('GET', '');
    setData(next);
    window.dispatchEvent(new Event('op-provider-accounts'));
    return next;
  };

  useEffect(() => {
    let cancelled = false;
    call('GET', '')
      .then((next) => {
        if (!cancelled) setData(next);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load provider');
      });
    fetch('/api/v1/brands')
      .then((r) => (r.ok ? (r.json() as Promise<{ brands?: Brand[] }>) : { brands: [] }))
      .then((d) => {
        if (!cancelled) setBrands(d.brands ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [providerId]);

  useEffect(() => {
    if (!oauthWait) return;
    let cancelled = false;
    const tick = window.setInterval(() => {
      void refresh()
        .then((next) => {
          if (cancelled) return;
          const inst = next.instances.find((i) => i.id === oauthWait);
          if (inst && (inst.status === 'connected' || inst.status === 'invalid_key' || inst.status === 'error')) {
            setOauthWait(null);
            setConnectFor(null);
          }
        })
        .catch(() => undefined);
    }, 1200);
    return () => {
      cancelled = true;
      window.clearInterval(tick);
    };
  }, [oauthWait]);

  const run = async (fn: () => Promise<Payload>) => {
    setBusy(true);
    setError('');
    try {
      setData(await fn());
      window.dispatchEvent(new Event('op-provider-accounts'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  };

  if (error === SIGN_IN_REQUIRED && !data.instances.length) {
    return (
      <div className="providers-page connect-apps-page">
        <LocalSignIn />
      </div>
    );
  }

  if (!adapter) {
    return (
      <div className="providers-page connect-apps-page">
        <p>Unknown provider.</p>
        <Link href="/connectors">Back to Connect apps</Link>
      </div>
    );
  }

  const oauth = adapter.authMode === 'oauth';
  const formFields = adapter.fields ?? [{ envBase: adapter.envBase, label: 'API key', input: 'secret' as const, required: true }];

  const startConnect = async (existingId?: string) => {
    if (oauth) {
      let instanceId = existingId;
      if (!instanceId) {
        const created = await call('POST', '', {
          provider: providerId,
          label: label.trim() || undefined,
          brandId: brandId || undefined,
        });
        setData(created);
        instanceId = (created as Payload & { createdId?: string }).createdId;
        if (!instanceId) throw new Error('Could not add the account.');
      }
      window.open('/api/connect/' + providerId + '/start?instanceId=' + encodeURIComponent(instanceId), '_blank', 'noopener');
      setOauthWait(instanceId);
      setConnectFor(instanceId);
      return;
    }
    setConnectFor(existingId ?? 'new');
    setFields({});
  };

  const submitKey = async () => {
    await run(async () => {
      let instanceId = connectFor && connectFor !== 'new' ? connectFor : '';
      if (!instanceId) {
        const created = await call('POST', '', {
          provider: providerId,
          label: label.trim() || undefined,
          brandId: brandId || undefined,
        });
        instanceId = (created as Payload & { createdId?: string }).createdId || '';
        if (!instanceId) throw new Error('Could not add the account.');
      } else if (label.trim()) {
        await call('PATCH', '/' + instanceId, { label: label.trim(), brandId: brandId || undefined });
      }
      const connected = await call('POST', '/' + instanceId + '/connect', { fields });
      setConnectFor(null);
      setFields({});
      setLabel('');
      return connected;
    });
  };

  const brandName = (id?: string | null) => brands.find((b) => b.id === id)?.name ?? 'Unassigned';

  return (
    <div className="providers-page connect-detail-page" data-provider-detail-page={providerId}>
      <p className="providers-kicker">
        <Link href="/connectors">Connect apps</Link>
      </p>
      <header className="connect-detail-hero">
        <ProviderLogo id={adapter.id} size={40} />
        <div>
          <h1>{adapter.label}</h1>
          <p>{adapter.blurb}</p>
          <div className="connect-app-meta">
            <span className="connect-app-chip">{adapter.category ?? 'Other'}</span>
            <span className="connect-app-chip" data-auth-badge={adapter.authBadge}>{adapter.authBadge ?? 'API key'}</span>
            <span>{unlocksLine(adapter.supportedChannels.length)}</span>
          </div>
        </div>
      </header>

      <section className="connect-detail-channels" aria-label="Channels this app unlocks">
        {sortChannelIdsByPopularity(adapter.supportedChannels, channel).map((id) => (
          <span key={id}>
            <ChannelLogo id={id} size={14} />
            {channel(id)}
          </span>
        ))}
      </section>
      <p className="connect-app-quota">
        {quotaLine(adapter.quota, adapter.supportedChannels.length)}
      </p>

      {error && error !== SIGN_IN_REQUIRED && <p role="alert">{error}</p>}
      {oauthWait && <p data-oauth-waiting="true">Waiting for the provider tab. This page updates when the account connects.</p>}

      <div className="connect-detail-actions">
        <button
          type="button"
          className="op-button"
          disabled={busy}
          data-provider-connect="true"
          onClick={() => void startConnect().catch((e) => setError(e instanceof Error ? e.message : 'Connect failed'))}
        >
          {accounts.some(isConnectedAccount) ? 'Add another account' : 'Connect'}
        </button>
      </div>

      {connectFor && !oauth && (
        <form
          className="connect-key-form"
          data-connect-key-form="true"
          onSubmit={(e) => {
            e.preventDefault();
            void submitKey();
          }}
        >
          <p>Paste the key here. The app waits on this field and tests the connection when you save.</p>
          {adapter.keyUrl && (
            <a href={adapter.keyUrl} target="_blank" rel="noreferrer" data-find-key-link="true">
              Where do I find my key?
            </a>
          )}
          {formFields.map((field) => (
            <label key={field.envBase}>
              {field.label}
              <input
                type={field.input === 'secret' ? 'password' : 'text'}
                autoComplete="off"
                required={field.required}
                value={fields[field.envBase] ?? ''}
                data-connect-field={field.envBase}
                onChange={(e) => setFields((prev) => ({ ...prev, [field.envBase]: e.target.value }))}
              />
              {field.help && <small>{field.help}</small>}
            </label>
          ))}
          <label>
            Account label
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={'Account ' + (accounts.length + 1)} />
          </label>
          <label>
            Brand
            <select value={brandId} onChange={(e) => setBrandId(e.target.value)} data-provider-account-brand="true">
              <option value="">Unassigned</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={busy} data-connect-submit="true">Save and test</button>
        </form>
      )}

      <ul className="provider-account-list connect-detail-accounts">
        {accounts.map((inst) => (
          <li key={inst.id} data-provider-account={inst.id} data-provider-instance={inst.id} data-provider-instance-provider-id={inst.provider}>
            <div className="provider-account-row">
              <input
                aria-label="Account label"
                defaultValue={inst.label}
                data-provider-instance-name="true"
                disabled={busy}
                onBlur={(e) => {
                  const next = e.target.value.trim();
                  if (next && next !== inst.label) void run(() => call('PATCH', '/' + inst.id, { label: next }));
                }}
              />
              <span className={'provider-status is-' + accountStatusTone(inst.status ?? inst.health)} data-account-status={inst.status ?? inst.health} data-provider-instance-health={inst.health}>
                {accountStatusLabel(inst)}
              </span>
              {inst.lastTestedAt && <small data-last-tested={inst.lastTestedAt}>Last tested {new Date(inst.lastTestedAt).toLocaleString()}</small>}
              <small>{brandName(inst.brandId)}</small>
              {inst.credentialHints?.some((h) => h.hint) && (
                <code data-credential-hint="true">••••{inst.credentialHints.find((h) => h.hint && h.hint !== 'env')?.hint || ''}</code>
              )}
              {(inst.status === 'invalid_key' || inst.status === 'disconnected' || inst.status === 'missing_env') && (
                <button type="button" disabled={busy} data-provider-reconnect={inst.id} onClick={() => void startConnect(inst.id)}>
                  Reconnect
                </button>
              )}
              {isConnectedAccount(inst) && (
                <button type="button" disabled={busy} data-provider-test={inst.id} onClick={() => void run(() => call('POST', '/' + inst.id + '/test'))}>
                  Test connection
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                data-provider-disconnect={inst.id}
                onClick={() => {
                  if (window.confirm('Disconnect ' + inst.label + '? The saved key is removed from this device.')) {
                    void run(() => call('POST', '/' + inst.id + '/disconnect'));
                  }
                }}
              >
                Disconnect
              </button>
              <button type="button" disabled={busy} data-provider-instance-remove="true" onClick={() => void run(() => call('DELETE', '/' + inst.id))}>
                Remove
              </button>
            </div>
            <div className="provider-account-channels" data-provider-instance-channels="true">
              {sortChannelIdsByPopularity(
                inst.discoveredChannels?.length ? inst.discoveredChannels.map((c) => c.id) : inst.channels,
                channel,
              ).map((id) => (
                <span key={id} data-discovered-channel={id}>
                  <ChannelLogo id={id} size={12} />
                  {channel(id)}
                </span>
              ))}
              {!(inst.discoveredChannels?.length || inst.channels.length) && <small>No channels discovered yet.</small>}
            </div>
          </li>
        ))}
        {!accounts.length && <li className="providers-empty">No accounts yet. Connect to unlock channels.</li>}
      </ul>
    </div>
  );
}
