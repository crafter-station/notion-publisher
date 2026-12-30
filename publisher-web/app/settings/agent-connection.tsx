'use client';
import { useTranslations } from '../../lib/i18n';

import { useState, useSyncExternalStore } from 'react';

const subscribe = () => () => {};
const getOrigin = () => window.location.origin;
const getServerOrigin = () => '';

export function AgentConnection() {
  const t = useTranslations();
  const origin = useSyncExternalStore(subscribe, getOrigin, getServerOrigin);
  const [mode, setMode] = useState('stdio');
  const [copied, setCopied] = useState('');
  const environment = `OPEN_PUBLISHER_URL=${origin}\nOPEN_PUBLISHER_TOKEN=<personal token>\nOPEN_PUBLISHER_SITES_TOKEN=<Sites access token>`;
  const instructions =
    mode === 'http'
      ? `Transport: Streamable HTTP\nURL: ${origin}/api/v1/mcp\nAuthorization: Bearer <personal token>\nOAI-Sites-Authorization: Bearer <Sites access token>`
      : mode === 'stdio'
        ? `Command: node\nArgument: /absolute/path/to/publisher-web/scripts/open-publisher-mcp.mjs\n\nEnvironment variables:\n${environment}`
        : `Environment variables:\n${environment}\n\nFrom publisher-web:\nnode scripts/open-publisher.mjs session\nnode scripts/open-publisher.mjs channels\nnode scripts/open-publisher.mjs --help`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(instructions);
      setCopied('Instructions copied. Replace the values in angle brackets.');
    } catch {
      setCopied('Could not copy. Select the instructions and copy them manually.');
    }
  }

  return (
    <section className="settings-card op-agent-connection">
      <h2>Connect your agent</h2>
      <p>
        Choose a connection your client supports. The MCP server uses editor permissions.
      </p>
      <label>
        Connection type
        <select
          value={mode}
          onChange={(event) => {
            setMode(event.target.value);
            setCopied('');
          }}
        >
          <option value="stdio">Local MCP process · stdio</option>
          <option value="http">Remote MCP · Streamable HTTP</option>
          <option value="cli">Terminal · CLI</option>
        </select>
      </label>
      {mode === 'stdio' && (
        <p>
          Install the publisher-web dependencies and Node.js 22.13 or later.
          Set the command, absolute path and environment variables in your MCP
          client. The local process connects to the web server without ngrok.
        </p>
      )}
      {mode === 'http' && (
        <p>
          Your client must support Streamable HTTP and both authentication
          headers. Clients that require OAuth need an additional integration.
        </p>
      )}
      {mode === 'cli' && (
        <p>
          Set the variables in your private shell environment. Run session to
          check your identity and permissions, then channels to list capabilities.
          Commands return JSON.
        </p>
      )}
      <pre aria-label="Connection instructions">{instructions}</pre>
      <button className="op-button" type="button" disabled={!origin} onClick={() => void copy()}>
        {t('Copy instructions')}
      </button>
      <output aria-live="polite">{copied}</output>
      <p className="settings-footnote">
        Create a personal token above. Private sites also require a Sites
        access token from your administrator. Omit OPEN_PUBLISHER_SITES_TOKEN
        in local development. Keep both tokens out of the repository. Copied
        instructions contain placeholders only.
      </p>
      <p className="settings-footnote">
        The stdio bridge and HTTP server have been verified. Setup in ChatGPT,
        Claude, Codex, Cursor and Hermes still needs testing. Connecting an
        agent does not connect your social accounts.
      </p>
    </section>
  );
}
