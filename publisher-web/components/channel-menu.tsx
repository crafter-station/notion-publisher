'use client';

import { useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { ChannelLogo } from './brand-logo';
import { CHANNEL_MENU_GROUPS, channelMenuGroup } from '../lib/channel-groups';
import { sortChannelsByPopularity } from '../lib/channel-order';

export type ChannelMenuItem = {
  id: string;
  name: string;
  custom?: boolean;
  otherType?: boolean;
};

export function ChannelMenu({
  items,
  value,
  onSelect,
}: {
  items: ChannelMenuItem[];
  value: string;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CHANNEL_MENU_GROUPS.map((group) => ({
      group,
      items: sortChannelsByPopularity(
        items.filter(
          (item) => channelMenuGroup(item.id) === group && (!q || item.name.toLowerCase().includes(q)),
        ),
        (item) => item.id,
        (item) => item.name,
      ),
    })).filter((entry) => entry.items.length > 0);
  }, [items, query]);

  return (
    <div className="channel-menu" data-channel-menu="true">
      <label className="channel-menu-search">
        <Search size={14} aria-hidden="true" />
        <input
          type="search"
          placeholder="Search channels"
          aria-label="Search channels"
          data-channel-menu-search="true"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div className="channel-menu-scroll" aria-label="Destination channels">
        {groups.map(({ group, items: groupItems }) => (
          <div key={group} className="channel-menu-group" data-channel-menu-group={group} aria-label={group}>
            <div className="channel-menu-group-label">{group}</div>
            {groupItems.map((item) => (
              <button
                key={item.id}
                type="button"
               
                data-selected={item.id === value}
                className="channel-menu-item"
                data-channel-menu-item={item.id}
                onClick={() => onSelect(item.id)}
              >
                <ChannelLogo id={item.id} size={16} />
                <span className="channel-menu-name">{item.name}</span>
                {item.custom && <small className="channel-menu-tag">Custom copy</small>}
                {item.otherType && <small className="channel-menu-tag">Other type</small>}
                {item.id === value && <Check size={14} className="channel-menu-check" aria-hidden="true" />}
              </button>
            ))}
          </div>
        ))}
        {groups.length === 0 && (
          <p className="channel-menu-empty" data-channel-menu-empty="true">
            No channels match &quot;{query.trim()}&quot;.
          </p>
        )}
      </div>
    </div>
  );
}
