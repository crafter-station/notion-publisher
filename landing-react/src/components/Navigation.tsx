import type { RefObject } from 'react';

type Props = {
  navRef: RefObject<HTMLElement>;
}

export function Navigation({ navRef }: Props) {
  return (
      <header className="nav" ref={navRef}>
        <div className="nav-inner">
          <a className="wordmark" href="#top" aria-label="Open Publisher">
            <svg className="mark" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 19c4.2-1.2 6.8-4.4 7.8-8.6C13.8 6.2 16.4 3 21 2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              </path>
              <path d="M5 19c5.5-.4 9.2-3.2 11.4-7.8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.55">
              </path>
              <path d="M5 19c6.2 1.1 11.4-.4 16-4.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.3">
              </path>
              <circle cx="5" cy="19" r="1.4" fill="currentColor">
              </circle>
            </svg>
            <span>
              Open Publisher
            </span>
          </a>
          <p className="chip-amber">
            Mac app coming
          </p>
          <nav className="nav-links" aria-label="Page">
            <a href="#pillars">
              Pillars
            </a>
            <a href="#coverage">
              Coverage
            </a>
            <a href="#pricing">
              Pricing
            </a>
          </nav>
          <div className="nav-cta">
            <a className="btn inverse" href="https://github.com/crafter-station/openpublisher">
              Star on GitHub
            </a>
            <a className="btn accent" href="#waitlist">
              Join waitlist
            </a>
          </div>
        </div>
      </header>
  );
}
