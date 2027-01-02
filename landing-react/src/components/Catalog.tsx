import type { Catalog, CatalogIcon } from '../catalog-types';

export type Selection = { provider: string | null; channel: string | null };
type Props = {
  catalog: Catalog;
  selection: Selection;
  select: (selection: Selection) => void;
};

function Icon({ icon }: { icon: CatalogIcon }) {
  if (icon.kind === 'svg') {
    return (
      <svg className="mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d={icon.path}></path>
      </svg>
    );
  }
  return <span className="mark glyph" aria-hidden="true">{icon.letter.replace(/</g, '').slice(0, 2)}</span>;
}

export function ProviderList({ catalog, selection, select }: Props) {
  return catalog.providers.map((p) => {
    const selected = selection.provider === p.label;
    return (
      <li key={p.id}>
        <button
          type="button"
          className="chip"
          data-provider={p.id}
          data-label={p.label}
          aria-pressed={selected}
          onClick={() => select({ provider: selected ? null : p.label, channel: null })}
        >
          <Icon icon={p.icon} />
          <span>{p.label}</span>
          <span className="count">{p.status.includes('planned') ? 'soon' : p.channels.length}</span>
        </button>
      </li>
    );
  });
}

export function ChannelGroups({ catalog, selection, select }: Props) {
  const groups = new Map<string, Catalog['channels']>();
  for (const channel of catalog.channels) {
    const list = groups.get(channel.group) ?? [];
    list.push(channel);
    groups.set(channel.group, list);
  }
  const active = Boolean(selection.provider || selection.channel);
  return [...groups.entries()].map(([group, list]) => (
    <section className="channel-group" data-group={group} key={group}>
      <h3>{group} <span className="count">{list.length}</span></h3>
      <ul className="channel-list">
        {list.map((c) => {
          const hit =
            (!selection.provider || c.providers.includes(selection.provider)) &&
            (!selection.channel || c.id === selection.channel);
          const selected = selection.channel === c.id;
          return (
            <li key={c.id}>
              <button
                type="button"
                className={'channel' + (active ? (hit ? ' is-hit' : ' is-dim') : '')}
                data-channel={c.id}
                data-providers={c.providers.join(',')}
                aria-pressed={selected}
                onClick={() => select({ provider: null, channel: selected ? null : c.id })}
              >
                <Icon icon={c.icon} />
                <span className="channel-name">{c.name}</span>
                <span className="channel-via">{c.providers.length ? c.providers.join(' · ') : 'Manual handoff'}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  ));
}
