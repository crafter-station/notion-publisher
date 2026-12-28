'use client';
import { useState, useEffect } from 'react';
import { CalendarDays, Search, RefreshCw } from 'lucide-react';
import {
  useList,
  RunCard,
  provider,
  states,
  channel,
  type Run,
  type Connector,
} from '../../components/dispatch-ui';
export default function Queue() {
  const [status, setStatus] = useState(''),
    [connector, setConnector] = useState(''),
    [search, setSearch] = useState('');
  const [duplicates, showDuplicates] = useState(false),
    [pending, showPending] = useState(false);
  const filters = new URLSearchParams();
  if (status) filters.set('status', status);
  if (connector) filters.set('connector', connector);
  const queue = useList<Run>('queue?' + filters),
    catalog = useList<Connector>('connectors');
  const matches = queue.data.filter((r) =>
    [
      r.draftTitle,
      ...r.items.flatMap((i) => [
        i.accountLabel,
        channel(i.channelId),
        provider(i.connectorId),
      ]),
    ]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  const active = matches.filter((r) => r.status !== 'canceled');
  const items = active
    .flatMap((r) => r.items)
    .filter((i) => !connector || i.connectorId === connector);
  const runs = matches.filter(
    (r) =>
      (!duplicates && !pending) ||
      (r.status !== 'canceled' &&
        r.items.some(
          (i) =>
            (!connector || i.connectorId === connector) &&
            (!duplicates || i.duplicateWarning) &&
            (!pending || i.a3Status === 'pending'),
        )),
  );
  const stats = [
    ['Simulaciones activas', active.length],
    [
      'Destinos listos (dry-run)',
      items.filter((i) => i.status === 'dry_run_ready').length,
    ],
    ['A3 pendientes', items.filter((i) => i.a3Status === 'pending').length],
    [
      'Duplicados / Stubs',
      items.filter((i) => i.duplicateWarning).length +
        ' / ' +
        items.filter((i) => i.status === 'stub_only').length,
    ],
  ];
  useEffect(() => {
    if (!queue.busy && location.hash)
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [queue.busy]);
  return (
    <main className="op op-page op-queue">
      <div className="op-between op-heading">
        <div>
          <span className="op-kicker">Planificación</span>
          <h1>Cola de simulaciones</h1>
          <p>
            {runs.length} {runs.length === 1 ? 'simulación' : 'simulaciones'} ·{' '}
            {runs.filter((r) => r.status === 'queued').length} con fecha ·{' '}
            {runs.filter((r) => r.items.some((i) => i.duplicateWarning)).length}{' '}
            con posibles duplicados
          </p>
        </div>
        <a className="op-button" href="/calendar">
          <CalendarDays size={16} />
          Ver calendario
        </a>
      </div>
      <dl className="op-kpi">
        {stats.map(([label, value]) => (
          <div key={label} className="op-card">
            <dt>{label}</dt>
            <dd>{queue.busy ? '…' : value}</dd>
          </div>
        ))}
      </dl>
      <div className="op-row op-tools">
        <label className="op-search">
          <Search size={17} />
          <input
            type="search"
            aria-label="Buscar simulaciones"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar título, cuenta o canal"
          />
        </label>
        <select
          aria-label="Estado"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">Estado</option>
          {[
            'queued',
            'blocked_by_gate',
            'dry_run_verified',
            'partial_stub',
            'canceled',
          ].map((s) => (
            <option value={s} key={s}>
              {states[s]}
            </option>
          ))}
        </select>
        <select
          aria-label="Conector"
          value={connector}
          onChange={(e) => setConnector(e.target.value)}
        >
          <option value="">Conector</option>
          {catalog.data.map((c) => (
            <option value={c.id} key={c.id}>
              {provider(c.id)}
            </option>
          ))}
        </select>
        <button aria-label="Actualizar cola" onClick={queue.reload}>
          <RefreshCw size={16} />
        </button>
      </div>
      <div className="op-row op-triage">
        <button
          aria-pressed={duplicates}
          onClick={() => showDuplicates(!duplicates)}
        >
          Con duplicados
        </button>
        <button aria-pressed={pending} onClick={() => showPending(!pending)}>
          A3 pendiente
        </button>
        <small>
          {runs.length} {runs.length === 1 ? 'resultado' : 'resultados'}
        </small>
      </div>
      {(queue.error || catalog.error) && (
        <p role="alert">{queue.error || catalog.error}</p>
      )}
      {queue.busy ? (
        <p>Actualizando la cola…</p>
      ) : !runs.length ? (
        <div className="op-empty">
          No hay simulaciones para esta selección.{' '}
          <a href="/">Abrir el editor</a>
        </div>
      ) : (
        runs.map((run) => (
          <RunCard
            key={run.id + run.revision}
            run={run}
            catalog={catalog.data}
            reload={queue.reload}
          />
        ))
      )}
    </main>
  );
}
