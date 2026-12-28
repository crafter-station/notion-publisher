'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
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
  currentRevision: number;
  campaignLabel: string;
  channelId: string;
  accountLabel: string | null;
  status: string;
  stale: boolean;
  expired: boolean;
  note: string;
};
type Decision = 'approved_once' | 'revoked';
type FilterId = 'all' | 'pending' | 'approved' | 'history';
type PendingAction = { id: string; status: Decision; note: string };

const FILTERS: { id: FilterId; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'pending', label: 'Pendientes' },
  { id: 'approved', label: 'Aprobadas' },
  { id: 'history', label: 'Historial' },
];

function freshPending(approval: Approval) {
  return approval.status === 'pending' && !approval.stale && !approval.expired;
}
function freshApproved(approval: Approval) {
  return (
    approval.status === 'approved_once' && !approval.stale && !approval.expired
  );
}
function matchesFilter(approval: Approval, filter: FilterId) {
  if (filter === 'pending') return freshPending(approval);
  if (filter === 'approved') return freshApproved(approval);
  if (filter === 'history')
    return approval.status === 'revoked' || approval.status === 'consumed';
  return true;
}

export function Approvals() {
  const ledger = useList<Approval>('approvals'),
    drafts = useList<Draft>('drafts'),
    catalog = useList<Connector>('connectors');
  const { reload: reloadLedger } = ledger;
  const { reload: reloadDrafts } = drafts;
  const [draftId, setDraftId] = useState('');
  const [destination, setDestination] = useState('X');
  const [account, setAccount] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState('');
  const [filter, setFilter] = useState<FilterId>('all');
  const [query, setQuery] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  useEffect(() => {
    request<{ role: string }>('session')
      .then((session) => setRole(session.role))
      .catch((reason: unknown) =>
        setError(
          reason instanceof Error
            ? reason.message
            : 'No se pudo leer la sesión.',
        ),
      );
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

  const selected = drafts.data.find((draft) => draft.id === draftId);
  const canDecide = role === 'approver' || role === 'administrator';
  const counts = {
    pending: ledger.data.filter(freshPending).length,
    approved: ledger.data.filter(freshApproved).length,
    stale: ledger.data.filter((approval) => approval.stale || approval.expired)
      .length,
    total: ledger.data.length,
  };
  const channels = [...new Set(ledger.data.map((approval) => approval.channelId))].sort();
  const needle = query.trim().toLowerCase();
  const visible = ledger.data.filter((approval) => {
    if (!matchesFilter(approval, filter)) return false;
    if (channelFilter && approval.channelId !== channelFilter) return false;
    if (!needle) return true;
    return [
      approval.campaignLabel,
      approval.accountLabel ?? '',
      approval.note,
      approval.channelId,
      channel(approval.channelId),
    ]
      .join(' ')
      .toLowerCase()
      .includes(needle);
  });

  async function save(id?: string, status?: Decision, note?: string) {
    if (!id && !selected) return;
    setBusy(true);
    setError('');
    const trimmed = note?.trim();
    try {
      await request(
        'approvals' + (id ? '/' + id : ''),
        id ? 'PATCH' : 'POST',
        id
          ? trimmed
            ? { status, note: trimmed }
            : { status }
          : {
              draftId,
              draftRevision: selected?.revision,
              channelId: destination,
              campaignLabel: selected?.title || 'Sin título',
              accountLabel: account.trim() || null,
            },
      );
      setPendingAction(null);
      ledger.reload();
      if (!id) {
        setDraftId('');
        setAccount('');
      }
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'No se pudo guardar la aprobación.',
      );
    } finally {
      setBusy(false);
    }
  }

  function openDecision(id: string, status: Decision) {
    setPendingAction({ id, status, note: '' });
  }

  return (
    <section className="op op-a3 op-card">
      <div className="op-between">
        <h2>
          <ShieldCheck size={20} />
          Aprobaciones A3
        </h2>
      </div>
      <p>
        Una aprobación por versión, canal y cuenta. Aprobar no activa el envío.
      </p>
      <dl className="op-kpi op-a3-kpi" data-a3-summary="true">
        <div className="op-card" data-a3-kpi="pending">
          <dt>Pendientes</dt>
          <dd>{counts.pending}</dd>
        </div>
        <div className="op-card" data-a3-kpi="approved_once">
          <dt>Aprobadas una vez</dt>
          <dd>{counts.approved}</dd>
        </div>
        <div className="op-card" data-a3-kpi="stale">
          <dt>Vencidas o desactualizadas</dt>
          <dd>{counts.stale}</dd>
        </div>
        <div className="op-card" data-a3-kpi="total">
          <dt>Total</dt>
          <dd>{counts.total}</dd>
        </div>
      </dl>
      <div className="op-a3-tools">
        <fieldset className="op-a3-filters" aria-label="Filtrar por estado">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              data-a3-filter={item.id}
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </fieldset>
        <input
          aria-label="Buscar aprobaciones"
          placeholder="Buscar campaña, cuenta o nota"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select
          aria-label="Filtrar por canal"
          value={channelFilter}
          onChange={(event) => setChannelFilter(event.target.value)}
        >
          <option value="">Todos los canales</option>
          {channels.map((id) => (
            <option key={id} value={id}>
              {channel(id)}
            </option>
          ))}
        </select>
      </div>
      <form
        className="op-row"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <select
          aria-label="Borrador para A3"
          required
          value={draftId}
          onChange={(event) => setDraftId(event.target.value)}
        >
          <option value="">Elegir borrador</option>
          {drafts.data.map((draft) => (
            <option value={draft.id} key={draft.id}>
              {draft.title || 'Sin título'} · v{draft.revision}
            </option>
          ))}
        </select>
        <select
          aria-label="Canal para A3"
          value={destination}
          onChange={(event) => setDestination(event.target.value)}
        >
          {[...new Set(catalog.data.flatMap((connector) => connector.channels))]
            .sort()
            .map((id) => (
              <option key={id} value={id}>
                {channel(id)}
              </option>
            ))}
        </select>
        <input
          placeholder="Cuenta opcional"
          aria-label="Cuenta para A3"
          value={account}
          onChange={(event) => setAccount(event.target.value)}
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
      ) : !ledger.data.length ? (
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
      ) : !visible.length ? (
        <p>No hay aprobaciones con este filtro.</p>
      ) : (
        visible.map((approval) => {
          const deciding =
            pendingAction?.id === approval.id ? pendingAction : null;
          const open = approval.status === 'pending' || approval.status === 'approved_once';
          return (
            <div className="op-decision" key={approval.id}>
              <div className="op-decision-copy">
                <div className="op-row">
                  <Logo id={approval.channelId} />
                  <div>
                    <b>{approval.campaignLabel}</b>
                    <small>
                      {channel(approval.channelId)} ·{' '}
                      {approval.accountLabel || 'Sin cuenta asignada'}
                    </small>
                  </div>
                </div>
                {approval.note.trim() ? (
                  <p className="op-reviewer-note">
                    Nota del revisor: {approval.note}
                  </p>
                ) : null}
                {approval.stale ? (
                  <p className="op-a3-explain">
                    La versión del borrador cambió. Esta aprobación corresponde a
                    v{approval.draftRevision} y el borrador ya va por v
                    {approval.currentRevision}.
                  </p>
                ) : null}
                {approval.expired ? (
                  <p className="op-a3-explain">
                    Esta aprobación venció y ya no se puede usar.
                  </p>
                ) : null}
              </div>
              <div className="op-decision-actions">
                <span className="op-tag" data-revision-badge="true">
                  v{approval.draftRevision}
                </span>
                <Badge
                  value={
                    approval.stale
                      ? 'stale'
                      : approval.expired
                        ? 'expired'
                        : approval.status
                  }
                />
                <Link
                  className="op-button"
                  href={'/?draft=' + encodeURIComponent(approval.draftId)}
                >
                  Abrir en el editor
                </Link>
                {canDecide && open && deciding ? (
                  <fieldset
                    className="op-confirm"
                    aria-label={
                      deciding.status === 'approved_once'
                        ? 'Confirmar aprobación'
                        : 'Confirmar revocación'
                    }
                  >
                    <input
                      aria-label="Nota del revisor"
                      maxLength={2000}
                      placeholder="Nota del revisor (opcional)"
                      value={deciding.note}
                      onChange={(event) =>
                        setPendingAction({
                          ...deciding,
                          note: event.target.value,
                        })
                      }
                    />
                    <button
                      type="button"
                      className="op-primary"
                      disabled={busy}
                      onClick={() =>
                        void save(approval.id, deciding.status, deciding.note)
                      }
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setPendingAction(null)}
                    >
                      Cancelar
                    </button>
                  </fieldset>
                ) : null}
                {canDecide && open && !deciding ? (
                  <>
                    {freshPending(approval) ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openDecision(approval.id, 'approved_once')}
                      >
                        Aprobar una vez
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="op-danger"
                      disabled={busy}
                      onClick={() => openDecision(approval.id, 'revoked')}
                    >
                      Revocar
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          );
        })
      )}
    </section>
  );
}
