export function Pillars() {
  return (
      <section className="pillars" id="pillars">
        <header className="section-head">
          <p className="eyebrow">
            Four pillars
          </p>
          <h2>
            A studio that stays on your machine.
          </h2>
        </header>
        <ul className="pillar-grid">
          <li className="card pillar">
            <figure className="viz viz-local" aria-hidden="true">
              <span className="lock">
              </span>
              <span className="file">
                draft.md
              </span>
              <span className="file">
                keys.env
              </span>
              <span className="file muted">
                ~/Open Publisher
              </span>
            </figure>
            <p className="kicker">
              01
            </p>
            <h3>
              Private and local
            </h3>
            <p>
              Drafts, keys and strategy never leave your Mac. No server of ours sits in between.
            </p>
          </li>
          <li className="card pillar">
            <figure className="viz viz-term" aria-hidden="true">
              <span>
                <i>
                  $
                </i>
                {" claude"}
              </span>
              <span>
                <i>
                  $
                </i>
                {" codex"}
              </span>
              <span>
                <i>
                  $
                </i>
                {" gemini"}
              </span>
            </figure>
            <p className="kicker">
              02
            </p>
            <h3>
              AI on your subscription
            </h3>
            <p>
              Uses the Claude Code, Codex or Gemini CLI you already pay for. No extra AI bill. No API keys to paste.
            </p>
          </li>
          <li className="card pillar">
            <figure className="viz viz-stack" aria-hidden="true">
              <span>
                Typefully
              </span>
              <span>
                Buffer
              </span>
              <span>
                Zernio
              </span>
              <span>
                Postly
              </span>
            </figure>
            <p className="kicker">
              03
            </p>
            <h3>
              More channels than anyone
            </h3>
            <p>
              Orchestrates Typefully, Buffer, Zernio, Metricool, Postly and more. Many accounts per provider. Stack free tiers. Snapchat included via Zernio.
            </p>
          </li>
          <li className="card pillar">
            <figure className="viz viz-fan" aria-hidden="true">
              <span className="origin">
              </span>
              <span className="rays">
                <i></i>
                <i></i>
                <i></i>
                <i></i>
              </span>
            </figure>
            <p className="kicker">
              04
            </p>
            <h3>
              One piece, the whole cascade
            </h3>
            <p>
              Write for X, daily.dev or an Instagram reel. It is natively rewritten per channel with a real preview. daily.dev to Dev.to, Lemmy, subreddits, Hashnode. An IG reel to YouTube Shorts, Facebook Reels, TikTok, Snapchat Spotlight, Pinterest.
            </p>
          </li>
        </ul>
      </section>
  );
}
