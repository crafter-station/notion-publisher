'use client';
import { useState, useEffect } from 'react';
import { ShieldCheck, Plus } from 'lucide-react';
import {
  useList,
  request,
  Badge,
  channel,
  Logo,
  type Connector,
  type Draft,
} from './dispatch-ui';
import {
  DEMO_CLEARED_EVENT,
  DEMO_SEEDED_EVENT,
  EmptyStateCard,
} from './empty-state-card';
type Approval = {
  id: string;
  draftId: string;
  draftRevision: number;
  campaignLabel: string;
  channelId: string;
  accountLabel: string | null;
  status: string;
  stale: boolean;
  expired: boolean;
  note: string;
};
export function Approvals() {
  const ledger = useList<Approval>('approvals'),
    drafts = useList<Draft>('drafts'),
    catalog = useList<Connector>('connectors');
  const { reload: reloadLedger } = ledger;
  const { reload: reloadDrafts } = drafts;
  const [draftId, pick] = useState(''),
    [destination, choose] = useState('X'),
    [account, label] = useState(''),
    [error, fail] = useState(''),
    [busy, lock] = useState(false),
    [role, setRole] = useState(''),
    [history, show] = useState(false);
  useEffect(() => {
    request<{ role: string }>('session')
      .then((s) => setRole(s.role))
      .catch((e) => fail(e.message));
  }, []);
  useEffect(() => {
    const onDemoChanged = () => {
      reloadLedger();
      reloadDrafts();
    };
    window.addEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
    window.addEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    return () => {
      window.removeEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
      window.removeEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    };
  }, [reloadLedger, reloadDrafts]);
  const selected = drafts.data.find((d) => d.id === draftId);
  async function save(id?: string, status?: string) {
    if (!id && !selected) return;
    lock(true);
    fail('');
    try {
      await request(
        'approvals' + (id ? '/' + id : ''),
        id ? 'PATCH' : 'POST',
        id
          ? { status }
          : {
              draftId,
              draftRevision: selected?.revision,
              channelId: destination,
              campaignLabel: selected?.title || 'Sin título',
              accountLabel: account.trim() || null,
            },
      );
      ledger.reload();
      if (!id) {
        pick('');
        label('');
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  const active = ledger.data.filter(
    (a) =>
      !a.expired && !a.stale && ['pending', 'approved_once'].includes(a.status),
  );
  const visible = history ? ledger.data : active;
  return (
    <section className="op op-a3 op-card">
      <div className="op-between">
        <h2>
          <ShieldCheck size={20} />
          Aprobaciones A3
        </h2>
        <button onClick={() => show(!history)}>
          {history ? 'Ver activas' : 'Ver historial'}
        </button>
      </div>
      <p>
        Una aprobación por versión, canal y cuenta. Aprobar no activa el envío.
      </p>
      <form
        className="op-row"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <select
          aria-label="Borrador para A3"
          required
          value={draftId}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">Elegir borrador</option>
          {drafts.data.map((d) => (
            <option value={d.id} key={d.id}>
              {d.title || 'Sin título'} · v{d.revision}
            </option>
          ))}
        </select>
        <select
          aria-label="Canal para A3"
          value={destination}
          onChange={(e) => choose(e.target.value)}
        >
          {[...new Set(catalog.data.flatMap((c) => c.channels))]
            .sort()
            .map((c) => (
              <option key={c} value={c}>
                {channel(c)}
              </option>
            ))}
        </select>
        <input
          placeholder="Cuenta opcional"
          aria-label="Cuenta para A3"
          value={account}
          onChange={(e) => label(e.target.value)}
        />
        <button className="op-primary" disabled={!selected || busy}>
          <Plus size={15} />
          Solicitar A3
        </button>
      </form>
      {(error || ledger.error || catalog.error || drafts.error) && (
        <p role="alert">
          {error || ledger.error || catalog.error || drafts.error}
        </p>
      )}
      {ledger.busy ? (
        <p>Cargando aprobaciones…</p>
      ) : !visible.length ? (
        <EmptyStateCard
          compact
          testId="reviews-a3"
          title="No active A3 approvals"
          description="Load the local dry-run demo campaign to inspect a pending one-time A3 approval, or compose a new draft."
          onSeeded={() => {
            ledger.reload();
            drafts.reload();
          }}
        />
      ) : (
        visible.map((a) => (
          <div className="op-between op-decision" key={a.id}>
            <div className="op-row">
              <Logo id={a.channelId} />
              <div>
                <b>{a.campaignLabel}</b>
                <small>
                  {channel(a.channelId)} ·{' '}
                  {a.accountLabel || 'Sin cuenta asignada'} · v{a.draftRevision}
                </small>
              </div>
            </div>
            <div className="op-row">
              <Badge
                value={a.stale ? 'stale' : a.expired ? 'expired' : a.status}
              />
              {active.includes(a) &&
                ['approver', 'administrator'].includes(role) && (
                  <>
                    {a.status === 'pending' && (
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (
                            confirm(
                              '¿Aprobar una vez esta versión para ' +
                                channel(a.channelId) +
                                '?',
                            )
                          )
                            void save(a.id, 'approved_once');
                        }}
                      >
                        Aprobar una vez
                      </button>
                    )}
                    <button
                      className="op-danger"
                      disabled={busy}
                      onClick={() => {
                        if (confirm('¿Revocar esta solicitud?'))
                          void save(a.id, 'revoked');
                      }}
                    >
                      Revocar
                    </button>
                  </>
                )}
            </div>
          </div>
        ))
      )}
    </section>
  );
}
