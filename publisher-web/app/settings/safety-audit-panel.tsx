'use client';

import { useEffect, useState } from 'react';
import {
  Database,
  Lock,
  ShieldCheck,
  Webhook,
} from 'lucide-react';
import { abortWithReason, isAbortError } from '../../lib/abort';
import type { SafetyAuditReport } from '../../lib/server/safety-audit';

export function SafetyAuditPanel() {
  const [audit, setAudit] = useState<SafetyAuditReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
              'Could not load local vault status.',
          );
        }
        if (active) {
          setAudit(data);
          setError('');
        }
      })
      .catch((e) => {
        if (!active || isAbortError(e, controller.signal)) return;
        setError(
          e instanceof Error
            ? e.message
            : 'Could not load local vault status.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      abortWithReason(controller, 'Cancelled');
    };
  }, []);

  return (
    <section
      className="settings-card op-safety-panel"
      id="safety-audit"
      data-safety-audit="true"
    >
      <div className="op-safety-head">
        <h2>
          <ShieldCheck size={17} aria-hidden="true" />
          Local vault & workspace safety
        </h2>
        <span className="op-safety-pill info">Encrypted on device</span>
      </div>

      {loading && (
        <output className="op-safety-status">
          Loading local vault status…
        </output>
      )}
      {error && <output className="settings-error">{error}</output>}

      {audit && (
        <div className="op-safety-body">
          <dl className="op-safety-kpis">
            <div>
              <dt>
                <Lock size={13} aria-hidden="true" /> Credential vault
              </dt>
              <dd>Local only</dd>
              <small>Encrypted with device master key; secrets stay out of git</small>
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
                <Webhook size={13} aria-hidden="true" /> Webhooks
              </dt>
              <dd>{audit.webhookRoutes.length}</dd>
              <small>Configured routes</small>
            </div>
          </dl>

          <details className="op-safety-details" data-safety-webhooks="true">
            <summary>
              Webhooks · {audit.webhookRoutes.length} routes
            </summary>
            <ul className="op-safety-webhook-list">
              {audit.webhookRoutes.map((route) => (
                <li key={route}>
                  <code>POST {route}</code>
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
    </section>
  );
}
