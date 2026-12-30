'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  Check,
  Copy,
  Database,
  Lock,
  Plug,
  Server,
  ShieldCheck,
  Webhook,
} from 'lucide-react';
import type { SafetyAuditReport } from '../../lib/server/safety-audit';

const subscribe = () => () => {};
const getOrigin = () => window.location.origin;
const getServerOrigin = () => 'http://localhost:3000';

const LAYER_LABELS: Record<string, string> = {
  social: 'Social',
  products: 'Products',
  events: 'Events',
  video: 'Video',
  community: 'Community',
  music_podcast: 'Music & podcasts',
};

export function SafetyAuditPanel() {
  const origin = useSyncExternalStore(subscribe, getOrigin, getServerOrigin);
  const [audit, setAudit] = useState<SafetyAuditReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    void fetch('/api/v1/safety-audit', { signal: controller.signal })
      .then(async (response) => {
        const data = (await response.json()) as SafetyAuditReport & {
          error?: { message: string };
        };
        if (!response.ok) {
          throw new Error(
            data.error?.message ||
              'Could not load the safety audit.',
          );
        }
        if (active) {
          setAudit(data);
          setError('');
        }
      })
      .catch((e) => {
        if (!active || (e instanceof Error && e.name === 'AbortError')) return;
        setError(
          e instanceof Error
            ? e.message
            : 'Could not load the safety audit.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const mcpClientSnippet = JSON.stringify(
    {
      mcpServers: {
        'open-publisher': {
          url: `${origin || 'http://localhost:3000'}/api/v1/mcp`,
          transport: 'streamable-http',
          headers: {
            Authorization: 'Bearer <OPEN_PUBLISHER_TOKEN>',
          },
        },
      },
    },
    null,
    2,
  );

  async function copyMcpJson() {
    try {
      await navigator.clipboard.writeText(mcpClientSnippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section
      className="settings-card op-safety-panel"
      id="safety-audit"
      data-safety-audit="true"
    >
      <div className="op-safety-head">
        <h2>
          <ShieldCheck size={17} aria-hidden="true" />
          Safety audit
        </h2>
        <div className="op-safety-pills">
          <span
            className="op-safety-pill locked"
            data-live-gate-pill={audit?.globalLiveGate ?? 'off'}
          >
            <Lock size={13} aria-hidden="true" />
            Live publishing is off
          </span>
          <span className="op-safety-pill info">
            Local dry-run
          </span>
        </div>
      </div>

      {loading && (
        <output className="op-safety-status">
          Loading safety audit…
        </output>
      )}
      {error && <output className="settings-error">{error}</output>}

      {audit && (
        <div className="op-safety-body">
          <dl className="op-safety-kpis">
            <div>
              <dt>
                <Plug size={13} aria-hidden="true" /> Connectors
              </dt>
              <dd>
                {audit.connectors.configured} / {audit.connectors.total}
              </dd>
              <small>
                {audit.connectors.configured} configured ·{' '}
                {audit.connectors.unconfigured} pending
              </small>
            </div>
            <div>
              <dt>
                <Database size={13} aria-hidden="true" /> D1 migrations
              </dt>
              <dd>{audit.migrations.count}</dd>
              <small>
                Latest: {audit.migrations.latest ?? 'none'}
              </small>
            </div>
            <div>
              <dt>
                <Server size={13} aria-hidden="true" /> MCP server
              </dt>
              <dd>{audit.mcp.toolCount}</dd>
              <small>
                Tools · {audit.mcp.endpoint}
              </small>
            </div>
            <div>
              <dt>
                <Webhook size={13} aria-hidden="true" /> Webhooks
              </dt>
              <dd>{audit.webhookDryRunGuarantee.length}</dd>
              <small>Dry-run routes</small>
            </div>
          </dl>

          <div
            className="op-safety-invariants"
            data-safety-notion-invariants="true"
          >
            <div className="op-safety-subhead">
              <h3>Notion Publisher DB safeguards</h3>
              <code className="op-safety-code">
                {audit.notionInvariants.collection}
              </code>
            </div>
            <div className="op-safety-chips">
              <span className="op-safety-chip">
                <Lock size={12} aria-hidden="true" />
                Read-only
              </span>
              <span className="op-safety-chip">
                <Lock size={12} aria-hidden="true" />
                Schema changes blocked
              </span>
              <span className="op-safety-chip">
                <Lock size={12} aria-hidden="true" />
                X Post and Twitter Post kept separate
              </span>
              <span className="op-safety-chip">
                <Lock size={12} aria-hidden="true" />
                Preserved fields:{' '}
                {audit.notionInvariants.untouchedFields.join(', ')}
              </span>
            </div>
          </div>

          <details
            className="op-safety-details"
            data-safety-connectors="true"
          >
            <summary>
              Connectors and credentials · {audit.connectors.configured} ready ·{' '}
              {audit.connectors.unconfigured} pending
            </summary>
            <p className="op-safety-note">
              Only variable names and their presence are shown. Secret values stay in the environment.
            </p>
            <ul className="op-safety-connector-list">
              {audit.connectors.items.map((connector) => (
                <li
                  key={connector.id}
                  className="op-safety-connector-row"
                  data-connector-audit={connector.id}
                >
                  <div className="op-safety-connector-main">
                    <strong>{connector.id}</strong>
                    <span className="op-safety-layer">
                      {LAYER_LABELS[connector.layer] ?? connector.layer}
                    </span>
                    <span
                      className={
                        connector.configured
                          ? 'op-safety-state ok'
                          : 'op-safety-state pending'
                      }
                    >
                      {connector.configured ? 'Configured' : 'Pending'}
                    </span>
                  </div>
                  <div className="op-safety-env-keys">
                    {connector.requiredEnvKeys.map((envKey) => {
                      const missing =
                        connector.missingEnvKeys.includes(envKey);
                      return (
                        <code
                          key={envKey}
                          className={
                            missing
                              ? 'op-safety-env missing'
                              : 'op-safety-env present'
                          }
                        >
                          {envKey}
                        </code>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ul>
          </details>

          <details className="op-safety-details" data-safety-webhooks="true">
            <summary>
              Webhooks · {audit.webhookDryRunGuarantee.length} protected routes
            </summary>
            <ul className="op-safety-webhook-list">
              {audit.webhookDryRunGuarantee.map((route) => (
                <li key={route}>
                  <code>POST {route}</code>
                  <span className="op-safety-state ok">Dry-run by default</span>
                </li>
              ))}
            </ul>
          </details>

          <div className="op-safety-mcp-box" data-mcp-snippet="true">
            <div className="op-safety-subhead">
              <div>
                <h3>MCP client JSON configuration</h3>
                <p className="op-safety-note">
                  Streamable HTTP configuration with placeholder credentials.
                </p>
              </div>
              <button
                type="button"
                className="op-safety-copy-btn"
                onClick={() => void copyMcpJson()}
              >
                {copied ? (
                  <>
                    <Check size={14} aria-hidden="true" />
                    JSON copied
                  </>
                ) : (
                  <>
                    <Copy size={14} aria-hidden="true" />
                    Copy MCP JSON
                  </>
                )}
              </button>
            </div>
            <pre aria-label="MCP client JSON configuration">
              {mcpClientSnippet}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
