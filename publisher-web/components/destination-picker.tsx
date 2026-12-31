'use client';
import { ChannelLogo } from './brand-logo';
import { routeForFormat } from '../lib/provider-capabilities';
import { pickInstanceRoute, routeText } from '../lib/provider-instances';
import { useProviderInstances } from '../lib/use-provider-instances';
import { BRAND_CHANGED_EVENT } from './draft-brand-bar';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { channelCatalog } from '../lib/channels';
import {
  derivedFields,
  familyLabel,
  formatFor,
  formatsFor,
  inferFamilies,
  type DestinationSelection,
  type FieldKind,
} from '../lib/destination-formats';

const quick = ['X', 'Threads', 'LinkedIn', 'Bluesky', 'Instagram', 'YouTube', 'TikTok', 'Reddit', 'ProductHunt', 'Twitch'];

export const destinationBundles: { id: string; label: string; items: DestinationSelection[] }[] = [
  {
    id: 'stream',
    label: 'Go live everywhere',
    items: [
      { channel: 'YouTube', format: 'live' },
      { channel: 'Twitch', format: 'live' },
      { channel: 'Kick', format: 'live' },
      { channel: 'TikTok', format: 'live' },
      { channel: 'Instagram', format: 'live' },
      { channel: 'LinkedIn', format: 'live' },
      { channel: 'X', format: 'standard' },
      { channel: 'Facebook', format: 'post' },
    ],
  },
  {
    id: 'launch',
    label: 'Product launch bundle',
    items: [
      { channel: 'ProductHunt', format: 'launch' },
      { channel: 'GumroadStorefront', format: 'product' },
      { channel: 'Whop', format: 'product' },
      { channel: 'HackerNews', format: 'submission' },
      { channel: 'X', format: 'standard' },
      { channel: 'LinkedIn', format: 'post' },
    ],
  },
  {
    id: 'music',
    label: 'Music release bundle',
    items: [
      { channel: 'Spotify', format: 'post' },
      { channel: 'AppleMusic', format: 'post' },
      { channel: 'YouTubeMusic', format: 'post' },
      { channel: 'YouTube', format: 'video' },
      { channel: 'Instagram', format: 'reel' },
      { channel: 'TikTok', format: 'video' },
    ],
  },
];

function nameOf(id: string) {
  return channelCatalog.find((c) => c.id === id)?.name ?? id;
}

export function DestinationPicker({
  value,
  onChange,
  disabled,
}: {
  value: DestinationSelection[];
  onChange: (next: DestinationSelection[]) => void;
  disabled?: boolean;
}) {
  const instances = useProviderInstances();
  const [brandRoutes, setBrandRoutes] = useState<Record<string, string>>({});
  const [brandName, setBrandName] = useState('');
  useEffect(() => {
    const onBrand = (event: Event) => {
      const detail = (event as CustomEvent<{ resolutions?: { channel: string; resolved: boolean; routeText?: string; brand?: string }[] }>).detail;
      const next: Record<string, string> = {};
      for (const r of detail?.resolutions ?? []) if (r.resolved && r.routeText) next[r.channel] = r.routeText;
      setBrandRoutes(next);
      setBrandName(detail?.resolutions?.find((r) => r.resolved)?.brand ?? '');
    };
    window.addEventListener(BRAND_CHANGED_EVENT, onBrand);
    return () => window.removeEventListener(BRAND_CHANGED_EVENT, onBrand);
  }, []);
  const selected = new Set(value.map((d) => d.channel));
  const families = inferFamilies(value);
  const toggle = (channel: string) => {
    if (selected.has(channel)) onChange(value.filter((d) => d.channel !== channel));
    else onChange([...value, { channel, format: formatsFor(channel)[0].id }]);
  };
  const others = channelCatalog.filter((c) => !quick.includes(c.id));
  return (
    <section className="destination-picker" data-destination-picker="true" aria-label="Destinations">
      <header className="destination-picker-head">
        <strong>Destinations</strong>
        <small data-destination-count={value.length}>
          {value.length ? value.length + ' selected' : 'Pick where this goes'}
        </small>
        <span className="destination-inferred" data-inferred-panels={families.join(',')}>
          {value.length ? 'Panel: ' + families.map(familyLabel).join(' + ') : ''}
        </span>
        <Link href="/formats" className="op-inline-link" data-formats-link="true">Formats and limits</Link>
      </header>
      <fieldset className="destination-bundles" aria-label="Destination bundles">
        {destinationBundles.map((b) => (
          <button
            key={b.id}
            type="button"
            data-destination-bundle={b.id}
            disabled={disabled}
            onClick={() => {
              const next = [...value];
              for (const item of b.items) {
                const at = next.findIndex((d) => d.channel === item.channel);
                if (at >= 0) next[at] = item;
                else next.push(item);
              }
              onChange(next);
            }}
          >
            {b.label}
          </button>
        ))}
      </fieldset>
      <fieldset className="destination-chips" aria-label="Channels">
        {quick.map((id) => (
          <button
            key={id}
            type="button"
            className={'destination-chip' + (selected.has(id) ? ' is-selected' : '')}
            data-destination-chip={id}
            aria-pressed={selected.has(id)}
            disabled={disabled}
            onClick={() => toggle(id)}
          >
            <ChannelLogo id={id} size={14} />
            <span>{nameOf(id)}</span>
          </button>
        ))}
        <label className="destination-more">
          <span className="sr-only">Add another destination</span>
          <select
            data-destination-more="true"
            disabled={disabled}
            value=""
            onChange={(e) => {
              if (e.target.value) toggle(e.target.value);
            }}
          >
            <option value="">+ More channels ({others.length})</option>
            {others.map((c) => (
              <option key={c.id} value={c.id}>
                {(selected.has(c.id) ? '✓ ' : '') + c.name}
              </option>
            ))}
          </select>
        </label>
      </fieldset>
      {value.length > 0 && (
        <ul className="destination-selected" data-destination-selected="true">
          {value.map((d) => {
            const formats = formatsFor(d.channel);
            const format = formatFor(d.channel, d.format);
            return (
              <li key={d.channel} data-destination-row={d.channel} data-destination-format={format.id}>
                <ChannelLogo id={d.channel} size={14} />
                <span className="destination-name">{nameOf(d.channel)}</span>
                {formats.length > 1 ? (
                  <select
                    aria-label={'Format for ' + nameOf(d.channel)}
                    data-destination-format-select={d.channel}
                    disabled={disabled}
                    value={format.id}
                    onChange={(e) =>
                      onChange(value.map((x) => (x.channel === d.channel ? { ...x, format: e.target.value } : x)))
                    }
                  >
                    {formats.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="destination-format-static">{format.label}</span>
                )}
                {format.limit !== undefined && (
                  <small className="destination-limit" data-destination-limit={d.channel}>
                    {format.limit.toLocaleString('en-US')} chars
                  </small>
                )}
                {format.note && <small className="destination-note">{format.note}</small>}
                {(() => { const route = routeForFormat(d.channel, format.id); return (<small className="destination-route" data-destination-route={d.channel} data-route-provider={route.provider ?? 'manual'} title={route.reason}>{route.label} · {route.reason}</small>); })()}
                {(() => { if (brandRoutes[d.channel]) return (<small className="destination-instance-route" data-destination-instance-route={d.channel} data-route-brand={brandName} title={brandRoutes[d.channel]}>{brandRoutes[d.channel]}</small>); const picked = pickInstanceRoute(d.channel, instances); return picked ? (<small className="destination-instance-route" data-destination-instance-route={d.channel} data-route-instance={picked.instanceId} title={routeText(picked.providerLabel, picked.accountLabel)}>{routeText(picked.providerLabel, picked.accountLabel)}</small>) : null; })()}
                <button
                  type="button"
                  aria-label={'Remove ' + nameOf(d.channel)}
                  data-destination-remove={d.channel}
                  disabled={disabled}
                  onClick={() => toggle(d.channel)}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const placeholders: Record<FieldKind, string> = {
  title: 'Title used by the destinations listed',
  description: 'Short description',
  tags: 'tag1, tag2',
  thumbnail: 'https://.../thumbnail.png',
};

export function DerivedFields({
  destinations,
  settings,
  onChange,
  disabled,
}: {
  destinations: DestinationSelection[];
  settings: Record<string, string>;
  onChange: (key: string, value: string) => void;
  disabled?: boolean;
}) {
  const fields = derivedFields(destinations);
  if (!fields.length) return null;
  return (
    <div className="derived-fields" data-derived-fields={fields.map((f) => f.kind).join(',')}>
      {fields.map((f) => (
        <label key={f.kind} className="derived-field">
          <span>
            {f.label}
            <small data-derived-used-by={f.kind}> · used by {f.usedBy.map(nameOf).join(', ')}</small>
          </span>
          <input
            type="text"
            data-derived-field={f.kind}
            placeholder={placeholders[f.kind]}
            disabled={disabled}
            value={settings['shared_' + f.kind] ?? ''}
            onChange={(e) => onChange('shared_' + f.kind, e.target.value)}
          />
        </label>
      ))}
    </div>
  );
}
