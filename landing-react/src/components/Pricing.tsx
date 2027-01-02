export function Pricing() {
  return (
      <section className="pricing" id="pricing">
        <header className="section-head">
          <p className="eyebrow">
            Open core
          </p>
          <h2>
            Free to run. Pro when you want the orchestrator.
          </h2>
        </header>
        <div className="price-grid">
          <article className="card price-free">
            <p className="kicker">
              Free
            </p>
            <h3>
              Open source
            </h3>
            <ul className="ticks">
              <li>
                Local app and editor
              </li>
              <li>
                Basic cascade
              </li>
              <li>
                One provider per type
              </li>
              <li>
                Your keys, on your machine
              </li>
            </ul>
            <a className="btn inverse" href="https://github.com/crafter-station/openpublisher">
              Star on GitHub
            </a>
          </article>
          <article className="card featured">
            <p className="kicker">
              Pro
            </p>
            <h3>
              License, one-time or yearly
            </h3>
            <ul className="ticks">
              <li>
                Signed Mac app with auto-updates
              </li>
              <li>
                Multi-account orchestrator with quota routing
              </li>
              <li>
                Saved cascades, planning and analytics
              </li>
              <li>
                MCP and CLI agent access
              </li>
              <li>
                Priority support
              </li>
            </ul>
            <p className="price-soon">
              Pricing soon
            </p>
            <a className="btn accent" href="#waitlist">
              Join the waitlist
            </a>
          </article>
        </div>
      </section>
  );
}
