'use client';
import { channelCatalog } from '../lib/channels';
import {
  derivedFields,
  type DestinationSelection,
  type FieldKind,
} from '../lib/destination-formats';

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
