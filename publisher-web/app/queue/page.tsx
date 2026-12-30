'use client';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  ChevronDown,
  Layers,
  List,
  Search,
  RefreshCw,
  Upload,
  Download,
  FileSpreadsheet,
  FileText,
  X,
} from 'lucide-react';
import {
  useList,
  RunCard,
  Badge,
  ItemRow,
  provider,
  states,
  channel,
  request,
  type Run,
  type Connector,
} from '../../components/dispatch-ui';
import { groupCampaigns } from '../../lib/campaigns';
import { formatLimaStamp } from '../../lib/schedule-stagger';
import {
  DEMO_CLEARED_EVENT,
  DEMO_SEEDED_EVENT,
  EmptyStateCard,
} from '../../components/empty-state-card';

const sampleJson = JSON.stringify(
  {
    orchestrateDryRun: true,
    items: [
      {
        title: 'Lanzamiento Open Publisher',
        body: 'Orquestación multicanal en modo Dry-Run sin envíos reales.',
        channels: ['X', 'LinkedIn'],
      },
      {
        title: 'Guía rápida de enrutamiento',
        body: 'Define conectores principales y respaldos por canal desde D1.',
        channels: ['Bluesky', 'Telegram'],
      },
    ],
  },
  null,
  2,
);

const sampleCsv = [
  'title,body,channels,orchestrateDryRun',
  '"Resumen semanal","Novedades de producto listas para revisión.","X|Threads",true',
  '"Nota técnica","Validación automática de variantes de medios.","Devto|Mastodon",true',
].join('\n');

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) return '"' + str.replace(/"/g, '""') + '"';
  return str;
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

type ImportResponse = {
  format: 'json' | 'csv';
  importedCount: number;
  orchestratedCount: number;
  liveAllowed: boolean;
  items: {
    draftId: string;
    title: string;
    runId: string | null;
    runStatus: string | null;
  }[];
};

export default function Queue() {
  const [view, setView] = useState<'runs' | 'campaigns'>('runs');
  const [status, setStatus] = useState('');
  const [connector, setConnector] = useState('');
  const [search, setSearch] = useState('');
  const [duplicates, showDuplicates] = useState(false);
  const [pending, showPending] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importFormat, setImportFormat] = useState<'json' | 'csv'>('json');
  const [importText, setImportText] = useState('');
  const [importOrchestrate, setImportOrchestrate] = useState(true);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState('');
  const [importNotice, setImportNotice] = useState('');
  const [handoffBusy, setHandoffBusy] = useState(false);
  const [handoffError, setHandoffError] = useState('');

  const filters = new URLSearchParams();
  if (status) filters.set('status', status);
  if (connector) filters.set('connector', connector);
  const queue = useList<Run>('queue?' + filters);
  const { reload: reloadQueue } = queue;
  const catalog = useList<Connector>('connectors');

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
  const campaigns = view === 'campaigns' ? groupCampaigns(runs, connector) : [];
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

  useEffect(() => {
    const onDemoChanged = () => reloadQueue();
    window.addEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
    window.addEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    return () => {
      window.removeEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
      window.removeEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    };
  }, [reloadQueue]);

  async function runBatchImport() {
    if (!importText.trim() || importBusy) return;
    setImportBusy(true);
    setImportError('');
    setImportNotice('');
    try {
      let body: unknown;
      if (importFormat === 'csv') {
        body = {
          format: 'csv',
          csv: importText,
          orchestrateDryRun: importOrchestrate,
        };
      } else {
        let parsed: unknown;
        try {
          parsed = JSON.parse(importText);
        } catch {
          throw new Error('El texto JSON no es válido.');
        }
        if (Array.isArray(parsed)) {
          body = {
            format: 'json',
            orchestrateDryRun: importOrchestrate,
            items: parsed,
          };
        } else if (parsed && typeof parsed === 'object') {
          body = {
            format: 'json',
            orchestrateDryRun: importOrchestrate,
            ...(parsed as Record<string, unknown>),
          };
        } else {
          throw new Error('Envía un objeto con items o una lista JSON.');
        }
      }
      const res = await request<ImportResponse>('drafts/import', 'POST', body);
      setImportNotice(
        `Importadas ${res.importedCount} campañas (${res.orchestratedCount} simulaciones Dry-Run creadas, sin envíos reales).`,
      );
      setImportText('');
      queue.reload();
    } catch (e) {
      setImportError((e as Error).message);
    } finally {
      setImportBusy(false);
    }
  }

  function exportJson() {
    const stamp = new Date().toISOString().slice(0, 10);
    const payload = {
      exportedAt: new Date().toISOString(),
      liveAllowed: false,
      count: runs.length,
      runs,
    };
    triggerDownload(
      `open-publisher-queue-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
  }

  function exportCsv() {
    const stamp = new Date().toISOString().slice(0, 10);
    const header = [
      'run_id',
      'draft_id',
      'draft_title',
      'draft_revision',
      'run_status',
      'scheduled_at',
      'created_at',
      'channel_id',
      'connector_id',
      'account_label',
      'item_status',
      'a3_status',
      'duplicate_warning',
    ];
    const rows = runs.flatMap((run) =>
      run.items.map((item) =>
        [
          run.id,
          run.draftId,
          run.draftTitle,
          run.draftRevision,
          run.status,
          run.scheduledAt ?? '',
          run.createdAt,
          item.channelId,
          item.connectorId,
          item.accountLabel ?? '',
          item.status,
          item.a3Status,
          item.duplicateWarning ?? '',
        ]
          .map(escapeCsvCell)
          .join(','),
      ),
    );
    triggerDownload(
      `open-publisher-queue-${stamp}.csv`,
      [header.join(','), ...rows].join('\n'),
      'text/csv;charset=utf-8',
    );
  }

  async function exportHandoff(format: 'markdown' | 'json', draftId?: string) {
    if (handoffBusy) return;
    setHandoffBusy(true);
    setHandoffError('');
    try {
      const params = new URLSearchParams({ format });
      if (draftId) params.set('draftId', draftId);
      if (status) params.set('status', status);
      if (connector) params.set('connector', connector);
      const res = await fetch('/api/v1/queue/export?' + params.toString(), {
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error('No se pudo exportar el informe. Vuelve a intentarlo.');
      }
      const markdown = format === 'markdown';
      const stamp = new Date().toISOString().slice(0, 10);
      triggerDownload(
        `open-publisher-handoff-${draftId ? draftId + '-' : ''}${stamp}.${markdown ? 'md' : 'json'}`,
        await res.text(),
        markdown
          ? 'text/markdown;charset=utf-8'
          : 'application/json;charset=utf-8',
      );
    } catch (e) {
      setHandoffError((e as Error).message);
    } finally {
      setHandoffBusy(false);
    }
  }

  const needsSignIn = [queue.error, catalog.error].includes(SIGN_IN_REQUIRED);
  if (needsSignIn)
    return (
      <div className="op op-page op-studio">
        <LocalSignIn />
      </div>
    );
  return (
    <div className="op op-page op-studio op-queue">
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
        <div className="op-row op-queue-actions">
          <button
            type="button"
            aria-expanded={importOpen}
            aria-pressed={importOpen}
            onClick={() => setImportOpen((open) => !open)}
          >
            <Upload size={15} />
            Importar lote (JSON/CSV)
          </button>
          <fieldset className="op-exports" aria-label="Exportar">
            <button
              type="button"
              aria-label="Exportar cola (JSON)"
              disabled={!runs.length}
              onClick={exportJson}
            >
              <Download size={15} />
              JSON
            </button>
            <button
              type="button"
              disabled={!runs.length}
              aria-label="Exportar cola (CSV)"
              onClick={exportCsv}
            >
              <FileSpreadsheet size={15} />
              CSV
            </button>
            <button
              type="button"
              aria-label="Exportar informe (Markdown)"
              data-export-markdown-handoff="true"
              disabled={!runs.length || handoffBusy}
              onClick={() => void exportHandoff('markdown')}
            >
              <FileText size={15} />
              {handoffBusy ? 'Exportando…' : 'Markdown'}
            </button>
          </fieldset>
          <Link className="op-button" href="/calendar">
            <CalendarDays size={16} />
            Ver calendario
          </Link>
        </div>
      </div>

      {importOpen && (
        <section className="op-card op-import-panel">
          <div className="op-between">
            <div>
              <h2>Importar lote (JSON/CSV)</h2>
              <p>
                Crea borradores en el espacio y opcionalmente genera
                simulaciones Dry-Run en lote. Nunca publica en vivo.
              </p>
            </div>
            <button
              type="button"
              aria-label="Cerrar panel de importación"
              onClick={() => setImportOpen(false)}
            >
              <X size={15} />
            </button>
          </div>
          <div className="op-row">
            <button
              type="button"
              aria-pressed={importFormat === 'json'}
              onClick={() => {
                setImportFormat('json');
                setImportError('');
              }}
            >
              Formato JSON
            </button>
            <button
              type="button"
              aria-pressed={importFormat === 'csv'}
              onClick={() => {
                setImportFormat('csv');
                setImportError('');
              }}
            >
              Formato CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setImportText(importFormat === 'json' ? sampleJson : sampleCsv);
                setImportError('');
                setImportNotice('');
              }}
            >
              Cargar ejemplo
            </button>
          </div>
          <textarea
            aria-label="Contenido del lote para importar"
            placeholder={
              importFormat === 'json'
                ? '{"items":[{"title":"Campaña","body":"Texto base","channels":["X","LinkedIn"]}]}'
                : 'title,body,channels,orchestrateDryRun\n"Campaña","Texto base","X|LinkedIn",true'
            }
            value={importText}
            disabled={importBusy}
            onChange={(e) => setImportText(e.target.value)}
          />
          <div className="op-between">
            <label className="op-import-check">
              <input
                type="checkbox"
                checked={importOrchestrate}
                disabled={importBusy}
                onChange={(e) => setImportOrchestrate(e.target.checked)}
              />
              Ejecutar simulación Dry-Run por cada campaña importada
            </label>
            <button
              type="button"
              className="op-primary"
              disabled={importBusy || !importText.trim()}
              onClick={() => void runBatchImport()}
            >
              <Upload size={14} />
              {importBusy ? 'Importando…' : 'Importar lote'}
            </button>
          </div>
          {importNotice && (
            <output className="op-notice">{importNotice}</output>
          )}
          {importError && <p role="alert">{importError}</p>}
        </section>
      )}

      <dl className="op-kpi">
        {stats.map(([label, value]) => (
          <div key={label} className="op-card">
            <dt>{label}</dt>
            <dd>{queue.busy ? '…' : value}</dd>
          </div>
        ))}
      </dl>
      <div className="op-row op-tools">
        <fieldset className="op-row op-triage" aria-label="Vista de la cola">
          <button
            type="button"
            aria-pressed={view === 'runs'}
            onClick={() => setView('runs')}
          >
            <List size={15} />
            Ejecuciones
          </button>
          <button
            type="button"
            aria-pressed={view === 'campaigns'}
            onClick={() => setView('campaigns')}
          >
            <Layers size={15} />
            Campañas
          </button>
        </fieldset>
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
        <button
          type="button"
          aria-label="Actualizar cola"
          onClick={queue.reload}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      <div className="op-row op-triage">
        <button
          type="button"
          aria-pressed={duplicates}
          onClick={() => showDuplicates(!duplicates)}
        >
          Con duplicados
        </button>
        <button
          type="button"
          aria-pressed={pending}
          onClick={() => showPending(!pending)}
        >
          A3 pendiente
        </button>
        <small>
          {view === 'campaigns'
            ? `${campaigns.length} ${campaigns.length === 1 ? 'campaña' : 'campañas'}`
            : `${runs.length} ${runs.length === 1 ? 'resultado' : 'resultados'}`}
        </small>
      </div>
      {(queue.error || catalog.error || handoffError) && (
        <p role="alert">{queue.error || catalog.error || handoffError}</p>
      )}
      {queue.busy ? (
        <p>Actualizando la cola…</p>
      ) : !runs.length ? (
        <EmptyStateCard
          testId="queue"
          title={
            queue.data.length === 0
              ? 'Tu cola de simulaciones está vacía'
              : 'Ninguna simulación coincide con los filtros'
          }
          description={
            queue.data.length === 0
              ? 'Carga una campaña local de seis canales con horarios de Lima o crea un borrador en el editor.'
              : 'Limpia los filtros o carga una campaña de prueba para revisar las simulaciones.'
          }
          onSeeded={() => queue.reload()}
          secondaryAction={
            status || connector || search || duplicates || pending ? (
              <button
                type="button"
                className="op-button"
                onClick={() => {
                  setStatus('');
                  setConnector('');
                  setSearch('');
                  showDuplicates(false);
                  showPending(false);
                }}
              >
                Limpiar filtros
              </button>
            ) : undefined
          }
        />
      ) : view === 'campaigns' ? (
        campaigns.map((campaign) => (
          <article key={campaign.draftId} className="op-card op-run">
            <header className="op-between">
              <div>
                <h2>{campaign.draftTitle || 'Sin título'}</h2>
                <small>
                  <CalendarDays size={14} />
                  {campaign.firstScheduledAt
                    ? formatLimaStamp(campaign.firstScheduledAt)
                    : 'Sin fecha activa'}
                  {campaign.lastScheduledAt &&
                  campaign.lastScheduledAt !== campaign.firstScheduledAt
                    ? ' – ' + formatLimaStamp(campaign.lastScheduledAt)
                    : ''}
                  {' · America/Lima'}
                </small>
              </div>
              <Link
                className="op-button"
                href={'/?draft=' + encodeURIComponent(campaign.draftId)}
              >
                Abrir en Editor
              </Link>
            </header>
            <div className="op-destination">
              {campaign.itemCount ? (
                <div className="op-row">
                  <strong>
                    {campaign.channelCount}{' '}
                    {campaign.channelCount === 1 ? 'canal' : 'canales'}
                  </strong>
                  <span className="op-tag dry_run_ready">
                    Listos (dry-run) · {campaign.ready}
                  </span>
                  <span
                    className={
                      campaign.blocked ? 'op-tag blocked_by_gate' : 'op-tag'
                    }
                  >
                    Bloqueados · {campaign.blocked}
                  </span>
                  <span
                    className={
                      campaign.preflightIssues ? 'op-tag error' : 'op-tag'
                    }
                  >
                    Alertas de preflight · {campaign.preflightIssues}
                  </span>
                  <span className="op-tag route">
                    A3 aprobados · {campaign.approved}/{campaign.itemCount}
                  </span>
                  <span>A3 pendientes · {campaign.pending}</span>
                </div>
              ) : (
                <p>Sin destinos activos</p>
              )}
            </div>
            <details className="op-preview">
              <summary>
                <List size={15} />
                {campaign.runs.length}{' '}
                {campaign.runs.length === 1 ? 'ejecución' : 'ejecuciones'} y sus
                destinos
                <ChevronDown size={15} />
              </summary>
              {campaign.runs.map((run) => (
                <section key={run.id}>
                  <header className="op-between">
                    <strong>
                      v{run.draftRevision} · {formatLimaStamp(run.createdAt)}{' '}
                      Lima
                    </strong>
                    <Badge value={run.status} />
                  </header>
                  {run.items.map((item, index) => (
                    <ItemRow
                      key={item.id ?? index}
                      item={item}
                      catalog={catalog.data}
                    />
                  ))}
                </section>
              ))}
            </details>
            <footer className="op-row">
              <small>Informe de campaña</small>
              <button
                type="button"
                disabled={handoffBusy}
                onClick={() => void exportHandoff('markdown', campaign.draftId)}
              >
                <FileText size={14} /> Markdown
              </button>
              <button
                type="button"
                disabled={handoffBusy}
                onClick={() => void exportHandoff('json', campaign.draftId)}
              >
                <Download size={14} /> JSON
              </button>
            </footer>
          </article>
        ))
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
    </div>
  );
}
