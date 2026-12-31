import { useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowUp, ArrowDown, MessageCircle, Share2, Link2 } from 'lucide-react';
import { abortWithReason, isAbortError } from '../lib/abort';
import { redditPreview } from '../lib/reddit-preview';
import type { ConnectionInventory } from '../lib/server/connections';

export function RedditPreview({
  title,
  body,
  settings,
  linked,
  inherited,
  signedIn = false,
}: {
  title: string;
  body: string;
  settings: Record<string, string>;
  linked: boolean;
  inherited: boolean;
  signedIn?: boolean;
}) {
  const post = redditPreview(title, body, settings);
  const [result, setResult] = useState<{
    attempt: number;
    identity?: ConnectionInventory;
    error?: string;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const checking = signedIn && result?.attempt !== attempt;
  const identity = signedIn && !checking ? result?.identity : undefined;
  const identityError = signedIn && !checking ? result?.error : undefined;
  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    fetch('/api/v1/connections/reddit', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Could not check the account.');
        return (await response.json()) as ConnectionInventory;
      })
      .then((identity) => {
        if (!controller.signal.aborted) setResult({ attempt, identity });
      })
      .catch((error) => {
        if (!isAbortError(error, controller.signal))
          setResult({
            attempt,
            error: 'Could not check the Reddit account.',
          });
      });
    return () => abortWithReason(controller, 'Cancelled');
  }, [signedIn, attempt]);
  const account =
    identity?.state === 'read_verified'
      ? identity.accounts.find(
          (item) => item.connected && item.channel === 'reddit',
        )
      : undefined;
  return (
    <div className="reddit-preview" aria-label="Reddit preview">
      <p className="reddit-preview-label">
        Reddit · {post.kind === 'link' ? 'Link' : 'Text'} · Preview
      </p>
      <article className="reddit-post">
        <header className="reddit-post-author">
          <span className="reddit-community-icon" aria-hidden="true">
            r/
          </span>
          <div>
            <strong>r/{post.community || 'community'}</strong>
            <small>{account?.name || 'Unverified account'} · Draft</small>
          </div>
        </header>
        <h3>{post.title || 'Post title'}</h3>
        {post.kind === 'link' ? (
          post.url ? (
            <a
              className="reddit-link"
              href={post.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Link2 size={22} aria-hidden="true" />
              <span>
                <strong>{post.domain}</strong>
                <small>{post.url}</small>
              </span>
            </a>
          ) : (
            <p className="reddit-empty">Add a link to preview it here.</p>
          )
        ) : (
          <div className="reddit-post-body">
            <Markdown
              remarkPlugins={[remarkGfm]}
              skipHtml
              components={{
                a: ({ href, children }) => (
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    {children}
                  </a>
                ),
                img: ({ alt }) => (
                  <span className="reddit-empty">
                    [Image: {alt || 'no description'}]
                  </span>
                ),
                table: ({ children }) => (
                  <div className="reddit-table">
                    <table>{children}</table>
                  </div>
                ),
              }}
            >
              {post.body || 'Your post will appear here.'}
            </Markdown>
          </div>
        )}
        <div className="reddit-post-actions" aria-hidden="true">
          <span>
            <ArrowUp size={17} /> Vote <ArrowDown size={17} />
          </span>
          <span>
            <MessageCircle size={17} /> Comment
          </span>
          <span>
            <Share2 size={17} /> Share
          </span>
        </div>
      </article>
      <div className="reddit-identity">
        <output>
          {checking
            ? 'Checking Reddit account…'
            : identityError ||
              (account
                ? `Verified account: ${account.name} · Composio`
                : identity?.message ||
                  'Sign in to verify your Reddit account.')}
        </output>
        {signedIn && (
          <button
            type="button"
            disabled={checking}
            onClick={() => setAttempt((value) => value + 1)}
          >
            Refresh account
          </button>
        )}
      </div>
      {post.issues.length > 0 && (
        <div className="reddit-preview-checks">
          <strong>Missing fields</strong>
          <ul>
            {post.issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="thread-help">
        The community icon is illustrative. Check the flair, media, link thumbnail and community rules on Reddit.
      </p>
      {linked && !settings.reddit_kind && (
        <p className="thread-help">
          Auto mode may turn this post into a link if Notion has media. Choose Text or Link to set the post type.
        </p>
      )}
      {linked && inherited && post.kind === 'self' && (
        <p className="thread-help">
          This preview uses the shared copy. To send from Notion, enable Customize copy and save the Reddit version to Notion.
        </p>
      )}
      {post.kind === 'link' && body && (
        <p className="thread-help">
          The draft keeps your text. Composio uses only the title and URL for link posts.
        </p>
      )}
    </div>
  );
}
