'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslations, type Label } from '../lib/i18n';
import { envVarHumanLabel } from '../lib/env-labels';
import { isContentSource } from '../lib/layers';
import { channelLabel, distinctAccountName } from '../lib/local-connector-channels';
import {
  detectionSourceNames,
  type LocalBridgeState,
  type LocalChannelsResponse,
  type LocalDetection,
  type LocalDetectionsResponse,
  type LocalImportResponse,
} from '../lib/local-connector-detect';
import { ChannelLogo, ProviderLogo } from './brand-logo';

const BRIDGE_MESSAGES: Record<Exclude<LocalBridgeState, 'ready'>, Label> = {
  offline: 'The local bridge is not running. Start it with npm run agents:bridge.',
  outdated: 'The local bridge is an older version. Restart it to detect connectors.',
  remote: 'Detection only works when Open Publisher runs on this machine.',
  error: 'The local bridge could not check this machine. Restart it and try again.',
};

const ERROR_MESSAGES: Record<string, Label> = {
  bridge_offline: BRIDGE_MESSAGES.offline,
  bridge_outdated: BRIDGE_MESSAGES.outdated,
  bridge_remote: BRIDGE_MESSAGES.remote,
  bridge_error: BRIDGE_MESSAGES.error,
  bridge_key_mismatch: 'The local bridge uses a different encryption key. Restart it.',
  credential_master_missing: 'The local vault has no encryption key, so nothing was saved.',
  no_credential: 'No importable key was found.',
  detection_not_found: 'This connector is no longer on this machine.',
  editor_required: 'Your role does not allow this action.',
};

const LOOKUP_MESSAGES: Record<Exclude<LocalChannelsResponse['state'], 'verified'>, Label> = {
  failed: 'The provider did not accept this key or did not respond.',
  missing_configuration: 'More account details are needed to read channels.',
  subscription_required: 'The provider requires an active subscription to read channels.',
};

class RequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch('/api/v1/local-connectors' + path, {
    method,
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const failure = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
    throw new RequestError(response.status, failure?.error?.code ?? '');
  }
  return (await response.json()) as T;
}

const errorLabel = (error: unknown): Label =>
  (error instanceof RequestError && ERROR_MESSAGES[error.code]) || 'Could not finish. Try again.';

type Notice = { text: string; failed?: boolean };

/**
 * Connectors configured on this Mac. "import" manages accounts on /connectors;
 * "sources" is the read-only view on /sources, limited to content inputs such as Notion.
 */
export function DetectedConnectors({
  variant = 'import',
  onAccountsChanged,
}: {
  variant?: 'import' | 'sources';
  onAccountsChanged?: () => void;
}) {
  const t = useTranslations();
  const [data, setData] = useState<LocalDetectionsResponse | null>(null);
  const [failure, setFailure] = useState<'' | 'sign-in' | 'failed'>('');
  const [busy, setBusy] = useState('');
  const [notices, setNotices] = useState<Record<string, Notice>>({});
  const [lookups, setLookups] = useState<Record<string, LocalChannelsResponse>>({});

  const load = useCallback(
    () =>
      call<LocalDetectionsResponse>('')
        .then((next) => {
          setData(next);
          setFailure('');
        })
        .catch((error) => {
          setFailure(error instanceof RequestError && error.status === 401 ? 'sign-in' : 'failed');
        }),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function act(item: LocalDetection, kind: string, operation: () => Promise<Notice | null>) {
    if (busy) return;
    setBusy(item.detectionId + kind);
    let notice: Notice | null;
    try {
      notice = await operation();
    } catch (error) {
      notice = { text: t(errorLabel(error)), failed: true };
    }
    setNotices((previous) => {
      const next = { ...previous };
      if (notice) next[item.detectionId] = notice;
      else delete next[item.detectionId];
      return next;
    });
    setBusy('');
  }

  const importItem = (item: LocalDetection) =>
    act(item, 'import', async () => {
      const result = await call<LocalImportResponse>('/import', 'POST', { detectionId: item.detectionId });
      await load();
      onAccountsChanged?.();
      if (result.outcome === 'already_connected')
        return { text: t('This key is already connected as') + ' ' + result.label + '.' };
      return { text: t('Key saved in the local vault. It has not been tested.') };
    });

  const undoItem = (item: LocalDetection) =>
    act(item, 'undo', async () => {
      if (!item.imported) return null;
      await call('/import/' + encodeURIComponent(item.imported.instanceId), 'DELETE');
      setLookups((previous) => {
        const next = { ...previous };
        delete next[item.detectionId];
        return next;
      });
      await load();
      onAccountsChanged?.();
      return { text: t('Import removed. The original key on this machine was not changed.') };
    });

  const lookUpItem = (item: LocalDetection) =>
    act(item, 'channels', async () => {
      const result = await call<LocalChannelsResponse>('/channels', 'POST', { detectionId: item.detectionId });
      setLookups((previous) => ({ ...previous, [item.detectionId]: result }));
      return result.state === 'verified' ? null : { text: t(LOOKUP_MESSAGES[result.state]), failed: true };
    });

  // The page already shows a sign-in prompt.
  if (failure === 'sign-in') return null;

  const items = (data?.items ?? []).filter((item) => variant === 'import' || isContentSource(item.providerId));
  // The rest of /sources works without detection, so say nothing when no source was found.
  if (variant === 'sources' && !items.length) return null;
  const main =
    variant === 'sources'
      ? items
      : items.filter((item) => item.importState === 'available' || item.importState === 'imported');
  const rest = items.filter((item) => !main.includes(item));

  function renderChannels(item: LocalDetection) {
    const lookup = lookups[item.detectionId];
    const verified = lookup?.state === 'verified' ? lookup : null;
    const found = verified?.channels ?? item.discoveredChannels;
    if (!found.length && !verified && !item.supportedChannels.length)
      return isContentSource(item.providerId) ? (
        <small data-content-only="true">{t('Provides content only. It has no publishing channels.')}</small>
      ) : null;
    return (
      <div className="op-detected-channels">
        {found.length > 0 ? (
          <div className="op-detected-line" data-discovered-channels={found.length}>
            <span>{t('Channels in this account')}</span>
            {found.map((entry) => {
              const account = distinctAccountName(entry, item.displayName);
              return (
                <span key={entry.id} className="op-detected-chip" data-channel={entry.id}>
                  <ChannelLogo id={entry.id} size={12} />
                  {channelLabel(entry.id) + (account ? ' · ' + account : '')}
                </span>
              );
            })}
          </div>
        ) : (
          verified && <small>{t('This account has no connected channels.')}</small>
        )}
        {item.supportedChannels.length > 0 && (
          <details className="op-detected-supported" data-supported-channels={item.supportedChannels.length}>
            <summary>
              {t('Supported by the provider')} · {item.supportedChannels.length}
            </summary>
            <small>{item.supportedChannels.map((id) => channelLabel(id)).join(', ')}</small>
          </details>
        )}
      </div>
    );
  }

  function renderItem(item: LocalDetection) {
    const notice = notices[item.detectionId];
    const reason: Label | null =
      item.importState === 'no_credential'
        ? 'Configured without a readable key, for example through browser sign-in.'
        : item.importState === 'not_supported' && variant === 'import'
          ? 'Open Publisher has no account type for this provider yet.'
          : null;
    const reasonId = 'detected-reason-' + item.detectionId.replace('::', '-');
    return (
      <li
        key={item.detectionId}
        className="op-detected-row"
        data-detection={item.detectionId}
        data-import-state={item.importState}
      >
        <ProviderLogo id={item.providerId} size={22} />
        <div className="op-detected-copy">
          <div className="op-detected-title">
            <strong>{item.displayName}</strong>
            <small>{detectionSourceNames[item.sourceKind]}</small>
            {item.imported && <span className="op-probe-pill configured-gated">{t('Imported')}</span>}
          </div>
          {reason && <small id={reasonId}>{t(reason)}</small>}
          {item.imported && item.imported.missingEnvVars.length > 0 && (
            <small>
              {t('Still needed:')} {item.imported.missingEnvVars.map((name) => envVarHumanLabel(name)).join(', ')}
            </small>
          )}
          {renderChannels(item)}
          {notice && (
            <small role={notice.failed ? 'alert' : 'status'} data-detection-notice="true">
              {notice.text}
            </small>
          )}
        </div>
        <div className="op-detected-actions">
          {item.channelLookup && (
            <button
              type="button"
              data-check-channels="true"
              disabled={Boolean(busy)}
              aria-label={t('Check channels') + ': ' + item.displayName + ', ' + detectionSourceNames[item.sourceKind]}
              onClick={() => void lookUpItem(item)}
            >
              {busy === item.detectionId + 'channels' ? t('Checking…') : t('Check channels')}
            </button>
          )}
          {variant === 'import' &&
            (item.imported ? (
              <button
                type="button"
                data-undo-import="true"
                disabled={Boolean(busy)}
                aria-label={t('Remove import') + ': ' + item.displayName + ', ' + detectionSourceNames[item.sourceKind]}
                onClick={() => void undoItem(item)}
              >
                {busy === item.detectionId + 'undo' ? t('Removing…') : t('Remove import')}
              </button>
            ) : (
              <button
                type="button"
                data-import-detection="true"
                disabled={Boolean(busy) || item.importState !== 'available'}
                aria-label={t('Import') + ': ' + item.displayName + ', ' + detectionSourceNames[item.sourceKind]}
                aria-describedby={reason ? reasonId : undefined}
                onClick={() => void importItem(item)}
              >
                {busy === item.detectionId + 'import' ? t('Importing…') : t('Import')}
              </button>
            ))}
        </div>
      </li>
    );
  }

  return (
    <section
      className="op-card op-detected"
      data-detected-connectors={variant}
      data-bridge-state={data?.bridge ?? 'loading'}
      aria-labelledby="detected-connectors-title"
    >
      <header>
        <h2 id="detected-connectors-title">
          {t(variant === 'sources' ? 'Content sources on this machine' : 'Detected on this machine')}
        </h2>
        <p>
          {variant === 'sources' ? (
            <>
              {t('Read-only.')} <Link href="/connectors">{t('See all detected connectors')}</Link>
            </>
          ) : (
            t('Keys stay where they are until you click Import, which saves an encrypted copy here.')
          )}
        </p>
      </header>
      {failure === 'failed' && <p role="alert">{t('Could not check this machine. Reload the page.')}</p>}
      {!data && !failure && <output>{t('Checking this machine…')}</output>}
      {data && data.bridge !== 'ready' && <output>{t(BRIDGE_MESSAGES[data.bridge])}</output>}
      {data?.bridge === 'ready' && !items.length && <p>{t('No connectors found on this machine.')}</p>}
      {main.length > 0 && <ul className="op-detected-list">{main.map(renderItem)}</ul>}
      {rest.length > 0 && (
        <details className="op-detected-rest" open={main.length === 0}>
          <summary>
            {t('Found, but nothing to import')} · {rest.length}
          </summary>
          <ul className="op-detected-list">{rest.map(renderItem)}</ul>
        </details>
      )}
    </section>
  );
}
