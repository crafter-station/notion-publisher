'use client';
import { useCallback, useEffect, useState } from 'react';
import { ChannelLogo } from './brand-logo';
import { request } from './dispatch-ui';
import { channelCatalog } from '../lib/channels';

type McpItem = {
  id: string;
  name: string;
  url: string;
  authHeaderName: string;
  authEnvName: string;
  authValuePresent: boolean | null;
  tools: { name: string; description?: string }[];
  mapping: Record<string, string>;
  lastStatus: string;
  lastListedAt: string | null;
};

const statusText: Record<string, string> = {
  not_listed: 'Not checked yet',
  listed: 'Tools listed',
  auth_env_missing: 'Auth env var missing',
  unreachable: 'Unreachable',
};

export function ByoMcpPanel() {
  const [items, setItems] = useState<McpItem[]>([]);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [header, setHeader] = useState('');
  const [envName, setEnvName] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [health, setHealth] = useState<Record<string, string>>({});
  const [pick, setPick] = useState<Record<string, { channelId: string; toolName: string }>>({});

  const load = useCallback(async () => {
    try {
      const data = await request<{ items: McpItem[] }>('byo-mcp');
      setItems(data.items);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const changed = () => window.dispatchEvent(new Event('byo-mcp-changed'));

  async function add(event: { preventDefault(): void }) {
    event.preventDefault();
    setBusy('add');
    try {
      await request('byo-mcp', 'POST', { name, url, authHeaderName: header, authEnvName: envName });
      setName('');
      setUrl('');
      setHeader('');
      setEnvName('');
      setMessage('MCP server added. Use List tools to check it (read-only).');
      await load();
      changed();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function listTools(id: string) {
    setBusy(id);
    try {
      const data = await request<{ item: McpItem; health: { status: string; toolCount: number; error: string | null } }>(
        'byo-mcp/' + id + '/tools',
        'POST',
        {},
      );
      const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      setHealth((prev) => ({
        ...prev,
        [id]:
          'Tested ' +
          time +
          ' · ' +
          (statusText[data.health.status] ?? data.health.status) +
          ' · ' +
          data.health.toolCount +
          ' tools · read-only, no write tools called',
      }));
      await load();
    } catch (e) {
      setHealth((prev) => ({ ...prev, [id]: 'Test failed: ' + (e instanceof Error ? e.message : String(e)) }));
    } finally {
      setBusy(null);
    }
  }

  async function map(id: string, channelId: string, toolName: string) {
    if (!channelId) return;
    setBusy(id);
    try {
      await request('byo-mcp/' + id + '/mapping', 'POST', { channelId, toolName });
      await load();
      changed();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: string) {
    setBusy(id);
    try {
      await request('byo-mcp/' + id, 'DELETE');
      await load();
      changed();
    } finally {
      setBusy(null);
    }
  }

  const channels = channelCatalog as readonly { id: string; name: string }[];

  return (
    <div className="byo-mcp" data-byo-mcp="true">
      <form className="byo-mcp-form" onSubmit={add}>
        <label>
          <span>Name</span>
          <input data-byo-name="true" value={name} onChange={(e) => setName(e.target.value)} placeholder="Product Hunt MCP" />
        </label>
        <label>
          <span>Server URL</span>
          <input data-byo-url="true" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://mcp.example.com/mcp" />
        </label>
        <label>
          <span>Auth header name</span>
          <input data-byo-header="true" value={header} onChange={(e) => setHeader(e.target.value)} placeholder="Authorization" />
        </label>
        <label>
          <span>Env var name for its value</span>
          <input data-byo-env="true" value={envName} onChange={(e) => setEnvName(e.target.value)} placeholder="PRODUCT_HUNT_MCP_AUTH" />
        </label>
        <button type="submit" className="onboarding-test" data-byo-add="true" disabled={busy === 'add'}>
          Add MCP
        </button>
      </form>
      <small className="byo-mcp-note">
        Only names are stored. The header value is read from the local env on the server and never shown or logged. Checks only list tools.
      </small>
      {message && <output className="byo-mcp-message">{message}</output>}
      <ul className="onboarding-list" data-byo-list="true">
        {items.map((item) => {
          const choice = pick[item.id] ?? { channelId: 'ProductHunt', toolName: '' };
          return (
            <li key={item.id} data-byo-server={item.id} className="byo-mcp-server">
              <div className="onboarding-row-main">
                <strong>{item.name}</strong>
                <small>
                  {item.url}
                  {item.authHeaderName ? ' · header ' + item.authHeaderName : ''}
                  {item.authEnvName ? ' · env ' + item.authEnvName + (item.authValuePresent ? ' (set)' : ' (missing)') : ''}
                  {' · ' + (statusText[item.lastStatus] ?? item.lastStatus)}
                </small>
                {health[item.id] && <small data-byo-health={item.id}>{health[item.id]}</small>}
                {item.tools.length > 0 && (
                  <small data-byo-tools={item.id}>Tools: {item.tools.map((t) => t.name).join(', ')}</small>
                )}
                {Object.keys(item.mapping).length > 0 && (
                  <ul className="byo-mcp-mapping" data-byo-mapping={item.id}>
                    {Object.entries(item.mapping).map(([channelId, tool]) => (
                      <li key={channelId}>
                        <ChannelLogo id={channelId} size={14} />
                        <span>
                          {channels.find((c) => c.id === channelId)?.name ?? channelId} → {tool}
                        </span>
                        <button type="button" onClick={() => void map(item.id, channelId, '')} aria-label={'Unmap ' + channelId}>
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {item.tools.length > 0 && (
                  <div className="byo-mcp-map-row">
                    <select
                      aria-label="Channel to map"
                      data-byo-map-channel={item.id}
                      value={choice.channelId}
                      onChange={(e) => setPick((p) => ({ ...p, [item.id]: { ...choice, channelId: e.target.value } }))}
                    >
                      {channels.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Publish tool"
                      data-byo-map-tool={item.id}
                      value={choice.toolName}
                      onChange={(e) => setPick((p) => ({ ...p, [item.id]: { ...choice, toolName: e.target.value } }))}
                    >
                      <option value="">Pick a publish tool</option>
                      {item.tools.map((t) => (
                        <option key={t.name} value={t.name}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="onboarding-test"
                      data-byo-map={item.id}
                      disabled={!choice.toolName || busy === item.id}
                      onClick={() => void map(item.id, choice.channelId, choice.toolName)}
                    >
                      Map tool
                    </button>
                  </div>
                )}
              </div>
              <div className="byo-mcp-actions">
                <button type="button" className="onboarding-test" data-byo-test={item.id} disabled={busy === item.id} onClick={() => void listTools(item.id)}>
                  List tools
                </button>
                <button type="button" className="byo-mcp-remove" onClick={() => void remove(item.id)}>
                  Delete
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
