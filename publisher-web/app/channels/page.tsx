import { GAME_PROPOSALS, GAME_PROVIDER_STUBS, gameRoutesFor } from '../../lib/game-proposals';
import Link from 'next/link';
import { ProviderLogo } from '../../components/brand-logo';
import { ChannelsIntegrationsStudio } from '../../components/channels-integrations';

export const metadata = { title: 'Channels and integrations | Open Publisher' };

export default function ChannelsPage() {
  return (
    <main className="op op-page game-proposals" data-game-proposals="true">
      <ChannelsIntegrationsStudio mode="full" />
      <div className="op-heading">
        <div>
          <span className="op-kicker">Game publishing</span>
          <h2>Game publishing proposals</h2>
          <p>
            Proposed destinations for the Game content type. None of them has a route yet, so nothing is sent and they do not count toward channel coverage.
          </p>
          <Link href="/formats" className="op-inline-link">View channel formats and limits</Link>
        </div>
      </div>
      <ul className="game-proposal-list">
        {GAME_PROPOSALS.map((entry) => (
          <li key={entry.id} data-game-proposal={entry.id} data-proposal="true">
            <span className="game-proposal-name">{entry.name}</span>
            <small className="game-proposal-kind">{entry.kind}</small>
            <small className="game-proposal-note">{entry.note}</small>
            <span className="onboarding-status is-gap" data-proposal-label="true">Proposal</span>
          </li>
        ))}
      </ul>
      <section data-game-providers="true" className="game-providers">
        <h2>Games provider stubs</h2>
        <p>Provider routes for games. Stubs only: no delivery available.</p>
        <ul className="game-proposal-list">
          {GAME_PROVIDER_STUBS.map((p) => (
            <li key={p.id} data-game-provider={p.id}>
              <ProviderLogo id={p.id} size={20} />
              <span className="game-proposal-name">{p.name}</span>
              <small className="game-proposal-note">{p.role} Env {p.envVarName}</small>
              <small data-game-provider-channels={p.id}>{p.channels.map((c) => c.label + (gameRoutesFor(c.id).length > 1 ? ' [' + gameRoutesFor(c.id).join(' / ') + ']' : '')).join(', ')}</small>
              <span className="onboarding-status is-gap">Stub</span>
            </li>
          ))}
        </ul>
        <ul className="game-proposal-list" data-game-channel-routes="true">
          {[{ id: 'Steam', label: 'Steam' }, { id: 'itchio', label: 'itch.io' }, { id: 'GitHubReleases', label: 'GitHub Releases' }].map((c) => (
            <li key={c.id} data-game-channel-route={c.id}>
              <span className="game-proposal-name">{c.label}</span>
              <small>Route: {gameRoutesFor(c.id).join(' / ') || 'Manual handoff'}</small>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
