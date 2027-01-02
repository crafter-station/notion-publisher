import type { Catalog } from '../catalog-types';
import { ProviderList, ChannelGroups } from './Catalog';
import type { Selection } from './Catalog';

type Props = {
  catalog: Catalog;
  selection: Selection;
  select: (selection: Selection) => void;
  active: boolean;
  hits: Catalog["channels"];
  mapStatus: string;
}

export function Coverage({ catalog, selection, select, active, hits, mapStatus }: Props) {
  return (
      <section className="coverage" id="coverage">
        <header className="section-head">
          <p className="eyebrow">
            Coverage map
          </p>
          <p className="count-display">
            <span className="tabular">
              {catalog.channels.length}
            </span>
            {" channels. "}
            <span className="tabular">
              {catalog.providers.length}
            </span>
            {" providers."}
          </p>
          <h2>
            Every provider. Every channel.
          </h2>
          <p className="lede">
            Generated at build from the Open Publisher catalog. Select a provider to see the channels it reaches. Select a channel to see who can send it. Nothing here is hand-copied.
          </p>
        </header>
        <div className="map">
          <div className="map-col">
            <div className="map-head">
              <h3>
                Providers
              </h3>
            </div>
            <ul className="chip-list" id="provider-list">
              <ProviderList catalog={catalog} selection={selection} select={select} />
            </ul>
          </div>
          <div className="map-col">
            <div className="map-head">
              <h3>
                Channels
              </h3>
              <p className="count-line">
                <span className="tabular" id="channel-visible">
                  {active ? hits.length : catalog.channels.length}
                </span>
                {" of "}{catalog.channels.length}
              </p>
            </div>
            <div className="channel-groups" id="channel-groups">
              <ChannelGroups catalog={catalog} selection={selection} select={select} />
            </div>
          </div>
        </div>
        <p className="map-status" id="map-status" aria-live="polite">
          {mapStatus}
        </p>
      </section>
  );
}
