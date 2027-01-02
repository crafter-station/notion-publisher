import type { CSSProperties } from 'react';

export function Hero() {
  return (
      <section className="hero" id="top">
        <p className="eyebrow reveal">
          Local publishing studio for agents
        </p>
        <h1 className="display reveal">
          Write once.
          <br />
          Publish everywhere.
          <br />
          Locally.
        </h1>
        <p className="lede reveal">
          Open Publisher is the local publishing studio for the age of agents. You write one piece, your own AI agent adapts it to every channel, and it publishes through every provider and account you connect, from your computer, with your keys.
        </p>
        <div className="cta-row reveal">
          <a className="btn accent lg" href="#waitlist">
            Join the waitlist
          </a>
          <a className="btn inverse lg" href="https://github.com/crafter-station/openpublisher">
            Star on GitHub
          </a>
        </div>
        <div className="theater reveal" id="cascade" aria-label="Cascade from one primary draft to native channel previews">
          <article className="source" id="cascade-source">
            <header className="compose-bar">
              <span className="compose-dot" aria-hidden="true">
              </span>
              <span>
                Draft
              </span>
              <span className="compose-channel">
                Primary · X
              </span>
            </header>
            <p className="source-title">
              Shipping the local studio
            </p>
            <p className="source-body">
              Write once. Native copies for every channel you actually use. Synced tabs stay in lockstep until you unsync them.
            </p>
            <ul className="compose-tabs" aria-hidden="true">
              <li className="on">
                X
              </li>
              <li>
                LinkedIn
              </li>
              <li>
                Threads
              </li>
              <li>
                Bluesky
              </li>
              <li>
                Shorts
              </li>
              <li>
                TikTok
              </li>
            </ul>
            <footer className="compose-foot">
              <span>
                X selected
              </span>
              <span className="tabular">
                113
              </span>
            </footer>
          </article>
          <article className="preview native-x" style={{ ["--d" as string]: 1 } as CSSProperties}>
            <header className="preview-head">
              <svg className="mark" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z">
                </path>
              </svg>
              <span>
                X
              </span>
            </header>
            <p className="handle">
              Open Publisher · @studio
            </p>
            <p>
              Write once. Native copies for every channel you actually use.
            </p>
            <p className="preview-tools">
              Reply · Repost · Like
            </p>
          </article>
          <article className="preview native-li" style={{ ["--d" as string]: 2 } as CSSProperties}>
            <header className="preview-head">
              <svg className="mark" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z">
                </path>
              </svg>
              <span>
                LinkedIn
              </span>
            </header>
            <p className="handle">
              Open Publisher · 1st
            </p>
            <p>
              One draft. Native line length for a professional feed, no thread split.
            </p>
            <p className="preview-tools">
              Like · Comment · Repost
            </p>
          </article>
          <article className="preview native-threads" style={{ ["--d" as string]: 3 } as CSSProperties}>
            <header className="preview-head">
              <svg className="mark" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M18.263 11.097c-.03-3.486-1.92-5.586-5.111-5.586-2.13 0-3.922.963-4.863 2.499l2.062 1.438c.535-.843 1.272-1.543 2.628-1.543 1.528 0 2.318.85 2.544 2.431a15 15 0 0 0-2.236-.173c-4.125 0-6.068 1.867-6.068 4.336s1.943 3.99 4.804 3.99c3.139 0 5.013-2.115 5.781-4.735.798.361 1.348 1.204 1.348 2.47 0 3.387-3.907 5.232-7.22 5.232-4.885 0-8.077-3.207-8.077-8.424 0-6.392 4.223-10.487 9.9-10.487 3.808 0 5.69 1.671 6.97 3.914l2.108-1.475C21.44 2.078 18.331 0 13.663 0 6.227 0 1.168 5.277 1.168 12.934c0 7 4.953 11.066 10.856 11.066 4.878 0 9.809-2.846 9.809-7.716 0-2.545-1.46-4.231-3.569-5.187m-6.33 4.855c-1.077 0-2.026-.512-2.026-1.453 0-1.483 1.822-1.934 3.606-1.934.678 0 1.34.045 1.927.173-.422 1.927-1.671 3.215-3.508 3.214Z">
                </path>
              </svg>
              <span>
                Threads
              </span>
            </header>
            <p className="handle">
              @studio
            </p>
            <p>
              Same idea, shorter, conversational.
            </p>
          </article>
          <article className="preview native-bsky" style={{ ["--d" as string]: 4 } as CSSProperties}>
            <header className="preview-head">
              <svg className="mark" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5.202 2.857C7.954 4.922 10.913 9.11 12 11.358c1.087-2.247 4.046-6.436 6.798-8.501C20.783 1.366 24 .213 24 3.883c0 .732-.42 6.156-.667 7.037-.856 3.061-3.978 3.842-6.755 3.37 4.854.826 6.089 3.562 3.422 6.299-5.065 5.196-7.28-1.304-7.847-2.97-.104-.305-.152-.448-.153-.327 0-.121-.05.022-.153.327-.568 1.666-2.782 8.166-7.847 2.97-2.667-2.737-1.432-5.473 3.422-6.3-2.777.473-5.899-.308-6.755-3.369C.42 10.04 0 4.615 0 3.883c0-3.67 3.217-2.517 5.202-1.026">
                </path>
              </svg>
              <span>
                Bluesky
              </span>
            </header>
            <p className="handle">
              @studio.bsky.social
            </p>
            <p>
              The skeet, with a link back to the long form.
            </p>
          </article>
          <article className="preview native-shorts reel" style={{ ["--d" as string]: 5 } as CSSProperties}>
            <header className="preview-head">
              <svg className="mark" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z">
                </path>
              </svg>
              <span>
                YouTube Shorts
              </span>
            </header>
            <div className="reel-frame" aria-hidden="true">
              <span className="play">
              </span>
              <span className="reel-cap">
                Write once
              </span>
            </div>
          </article>
          <article className="preview native-tiktok reel" style={{ ["--d" as string]: 6 } as CSSProperties}>
            <header className="preview-head">
              <svg className="mark" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z">
                </path>
              </svg>
              <span>
                TikTok
              </span>
            </header>
            <div className="reel-frame tiktok" aria-hidden="true">
              <span className="play">
              </span>
              <span className="reel-cap">
                @studio · Write once. Publish everywhere.
              </span>
            </div>
          </article>
        </div>
      </section>
  );
}
