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
  products: 'Productos',
  events: 'Eventos',
  video: 'Video',
  community: 'Comunidad',
  music_podcast: 'Música y podcast',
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
              'No se pudo cargar la auditoría de seguridad.',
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
            : 'No se pudo cargar la auditoría de seguridad.',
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
        <div>
          <div className="eyebrow">SEGURIDAD LOCAL / PUERTAS DRY-RUN</div>
          <h2>
            <ShieldCheck size={20} aria-hidden="true" />
            Auditoría de seguridad y puertas Dry-Run
          </h2>
          <p>
            Estado verificado del entorno local. Nunca se leen ni se muestran
            valores de secretos; únicamente nombres de variables requeridas y su
            presencia booleana.
          </p>
        </div>
        <div className="op-safety-pills">
          <span
            className="op-safety-pill locked"
            data-live-gate-pill={audit?.globalLiveGate ?? 'off'}
          >
            <Lock size={13} aria-hidden="true" />
            Puerta global: OFF · Dry-Run bloqueado
          </span>
          <span className="op-safety-pill info">
            Publicación real: deshabilitada
          </span>
        </div>
      </div>

      {loading && (
        <output className="op-safety-status">
          Cargando auditoría de seguridad…
        </output>
      )}
      {error && <output className="settings-error">{error}</output>}

      {audit && (
        <div className="op-safety-body">
          <dl className="op-safety-kpis">
            <div>
              <dt>
                <Plug size={13} aria-hidden="true" /> Conectores
              </dt>
              <dd>
                {audit.connectors.configured} / {audit.connectors.total}
              </dd>
              <small>
                {audit.connectors.configured} configurados ·{' '}
                {audit.connectors.unconfigured} pendientes
              </small>
            </div>
            <div>
              <dt>
                <Database size={13} aria-hidden="true" /> Migraciones D1
              </dt>
              <dd>{audit.migrations.count}</dd>
              <small>
                Última: {audit.migrations.latest ?? 'ninguna'}
              </small>
            </div>
            <div>
              <dt>
                <Server size={13} aria-hidden="true" /> Servidor MCP
              </dt>
              <dd>{audit.mcp.toolCount} herramientas</dd>
              <small>
                {audit.mcp.endpoint} · solo lectura por defecto
              </small>
            </div>
            <div>
              <dt>
                <Webhook size={13} aria-hidden="true" /> Webhooks Dry-Run
              </dt>
              <dd>{audit.webhookDryRunGuarantee.length}</dd>
              <small>Rutas protegidas por resolveLiveGate</small>
            </div>
          </dl>

          <div
            className="op-safety-invariants"
            data-safety-notion-invariants="true"
          >
            <div className="op-safety-subhead">
              <h3>Invariantes de Notion Publisher DB</h3>
              <code className="op-safety-code">
                {audit.notionInvariants.collection}
              </code>
            </div>
            <div className="op-safety-chips">
              <span className="op-safety-chip">
                <Lock size={12} aria-hidden="true" />
                Solo presentación (sin escrituras)
              </span>
              <span className="op-safety-chip">
                <Lock size={12} aria-hidden="true" />
                Cambios de esquema bloqueados
              </span>
              <span className="op-safety-chip">
                <Lock size={12} aria-hidden="true" />
                X Post y Twitter Post separados
              </span>
              <span className="op-safety-chip">
                <Lock size={12} aria-hidden="true" />
                Campos intactos:{' '}
                {audit.notionInvariants.untouchedFields.join(', ')}
              </span>
            </div>
          </div>

          <details
            className="op-safety-details"
            data-safety-connectors="true"
          >
            <summary>
              Ver los {audit.connectors.total} conectores y nombres de variables
              de entorno ({audit.connectors.configured} listos,{' '}
              {audit.connectors.unconfigured} pendientes)
            </summary>
            <p className="op-safety-note">
              Solo se muestran nombres de variables y estado booleano de
              presencia. Ningún valor secreto sale del entorno.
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
                      {connector.configured ? 'Configurado' : 'Pendiente'}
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
              Ver las {audit.webhookDryRunGuarantee.length} rutas /webhooks/*
              gobernadas por resolveLiveGate
            </summary>
            <ul className="op-safety-webhook-list">
              {audit.webhookDryRunGuarantee.map((route) => (
                <li key={route}>
                  <code>POST {route}</code>
                  <span className="op-safety-state ok">Dry-run por defecto</span>
                </li>
              ))}
            </ul>
          </details>

          <div className="op-safety-mcp-box" data-mcp-snippet="true">
            <div className="op-safety-subhead">
              <div>
                <h3>Configuración JSON para cliente MCP</h3>
                <p className="op-safety-note">
                  Compatible con Cursor, Claude y Grok Bot sobre Streamable HTTP
                  ({audit.mcp.toolCount} herramientas, solo marcadores sin
                  secretos).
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
                    JSON copiado
                  </>
                ) : (
                  <>
                    <Copy size={14} aria-hidden="true" />
                    Copiar JSON MCP
                  </>
                )}
              </button>
            </div>
            <pre aria-label="Configuración JSON de cliente MCP">
              {mcpClientSnippet}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
