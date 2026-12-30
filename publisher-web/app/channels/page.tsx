import { GAME_PROPOSALS } from '../../lib/game-proposals';

export const metadata = { title: 'Game publishing proposals | Open Publisher' };

export default function ChannelsPage() {
  return (
    <main className="op op-page game-proposals" data-game-proposals="true">
      <div className="op-heading">
        <div>
          <span className="op-kicker">Channels</span>
          <h1>Game publishing proposals</h1>
          <p>
            Proposed destinations for the Game content type. None of them has a route yet, so nothing is sent and they do not count toward channel coverage.
          </p>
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
    </main>
  );
}
