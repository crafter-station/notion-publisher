'use client';
import { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Clock3,
  RefreshCw,
  ChevronDown,
  FileJson,
  CalendarClock,
} from 'lucide-react';
import { channelCatalog } from '../lib/channels';
import type { validateChannelCaption } from '../lib/caption-validator';
import type { selectMediaVariantsForChannel } from '../lib/media-preflight';
export type Connector = {
  id: string;
  channels: string[];
  primaryChannels: string[];
  layer: string;
  capabilityMode: string;
  configured: boolean;
  configKeys: string[];
  gateReasons: string[];
  mediaLimits: Record<string, { maxBytes: number }>;
};
export type Diagnostics = {
  mediaPreflight: ReturnType<typeof selectMediaVariantsForChannel>;
  captionValidation: ReturnType<typeof validateChannelCaption>;
  fallbackConnectors: string[];
};
export type Item = {
  channelId: string;
  connectorId: string;
  accountLabel: string | null;
  status: string;
  a3Status: string;
  duplicateWarning: string | null;
  diagnostics?: Diagnostics;
};
export type Run = {
  id: string;
  draftId: string;
  draftTitle: string;
  draftRevision: number;
  status: string;
  scheduledAt: string | null;
  createdAt: string;
  items: Item[];
  revision: number;
};
export type Draft = {
  id: string;
  revision: number;
  title: string;
  versions: Record<string, string>;
};
export type Detail = {
  items: {
    channelId: string;
    connectorId: string;
    accountLabel: string | null;
    payloadPreview: unknown;
  }[];
  notionWritebackPlan: {
    linked: boolean;
    fields: string[];
    properties: Record<string, unknown>;
  };
};
export type Simulation = {
  run: Run;
  items: (Item & Diagnostics & { payloadPreview: unknown })[];
  notionWritebackPlan: Detail['notionWritebackPlan'];
};
const names: Record<string, string> = {
  native_x: 'X API',
  native_telegram: 'Telegram Bot',
  native_bluesky: 'Bluesky ATProto',
  native_mastodon: 'Mastodon API',
  native_devto: 'Dev.to API',
  resend_email: 'Resend',
  postly: 'Postly',
  typefully: 'Typefully',
  skool: 'Skool',
  restream: 'Restream',
  github: 'GitHub',
  postiz: 'Postiz',
  gumroad: 'Gumroad',
  luma: 'Luma',
  once: 'ONCE',
  composio_eventbrite: 'Composio · Eventbrite',
  composio_telegram: 'Composio · Telegram',
  composio_reddit: 'Composio · Reddit',
  composio_discord: 'Composio · Discord',
  composio_youtube: 'Composio · YouTube',
  composio_linkedin: 'Composio · LinkedIn',
};
export const provider = (id: string) => names[id] ?? id;
export const channel = (id: string) =>
  channelCatalog.find((c) => c.id === id)?.name ?? id;
export function routes(catalog: Connector[], id: string) {
  return catalog
    .filter((c) => c.channels.includes(id))
    .sort(
      (a, b) =>
        Number(b.primaryChannels.includes(id)) -
        Number(a.primaryChannels.includes(id)),
    );
}
export const states: Record<string, string> = {
  queued: 'En cola',
  blocked_by_gate: 'Bloqueada',
  partial_stub: 'Con rutas limitadas',
  dry_run_verified: 'Simulación verificada',
  canceled: 'Cancelada',
  missing_config: 'Falta configuración',
  dry_run_ready: 'Lista para simular',
  stub_only: 'Sin implementación',
  dry_run_only: 'Solo simulación',
  discover_only: 'Solo lectura',
  dry_run: 'Envío bloqueado',
  live_gated: 'Envío bloqueado',
  pending: 'Pendiente',
  approved_once: 'Aprobada una vez',
  consumed: 'Utilizada',
  revoked: 'Revocada',
  error: 'Revisar datos',
  expired: 'Vencida',
  stale: 'Versión anterior',
};
export const mode = (id: string) =>
  (
    ({
      once: 'stub_only',
      skool: 'discover_only',
      restream: 'dry_run_only',
    }) as Record<string, string>
  )[id];
export function Badge({
  value,
  prefix = '',
}: {
  value: string;
  prefix?: string;
}) {
  return (
    <span className={'op-tag ' + value}>
      {prefix}
      {states[value] ?? value}
    </span>
  );
}
export function Logo({ id }: { id: string }) {
  const c = channelCatalog.find((c) => c.id === id);
  return c?.logo ? (
    <img
      width="22"
      height="22"
      alt=""
      className="op-logo"
      src={'/channels/' + c.logo}
    />
  ) : (
    <span className="op-logo">{id[0]}</span>
  );
}
export async function request<T>(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  const res = await fetch('/api/v1/' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  if (!res.ok) {
    const code = (
      (await res.json().catch(() => null)) as {
        error?: { code: string };
      } | null
    )?.error?.code;
    throw new Error(
      (
        {
          invalid_schedule: 'Elige una fecha futura.',
          invalid_target:
            'El canal no está disponible para la ruta o conjunto elegido.',
          approval_conflict:
            'Ya hay una solicitud activa o cambió la versión. Actualiza la lista.',
          invalid_approval:
            'Revisa la campaña, el canal y la fecha de vencimiento.',
          run_changed: 'La simulación cambió. Actualiza la cola.',
        } as Record<string, string>
      )[code ?? ''] ??
        (res.status === 403
          ? 'Tu rol no permite esta acción.'
          : res.status === 401
            ? 'Inicia sesión para continuar.'
            : 'No se pudo completar la operación. Vuelve a intentarlo.'),
    );
  }
  return res.json();
}
export function useList<T>(path: string) {
  const [data, set] = useState<T[]>([]),
    [busy, setBusy] = useState(true),
    [error, fail] = useState(''),
    [refresh, trigger] = useState(0);
  useEffect(() => {
    let active = true;
    setBusy(true);
    fail('');
    (async () => {
      const all: T[] = [];
      let next = path;
      while (next && active) {
        const response = await request<{ items: T[]; nextCursor?: string }>(
          next,
        );
        all.push(...response.items);
        next = response.nextCursor
          ? path +
            (path.includes('?') ? '&' : '?') +
            'after=' +
            encodeURIComponent(response.nextCursor)
          : '';
      }
      if (active) set(all);
    })()
      .catch((e) => {
        if (active) fail(e.message);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [path, refresh]);
  return { data, busy, error, reload: () => trigger((i) => i + 1) };
}
export const stamp = (iso: string) =>
  new Date(iso).toLocaleString('es-PE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
export const localInput = (d: Date) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
export function Caption({
  value: v,
}: {
  value: Diagnostics['captionValidation'];
}) {
  const translate = (s: string) =>
    s.startsWith('Shorten each')
      ? 'Máximo de ' + v.maxChars + ' caracteres por publicación.'
      : s.startsWith('Replace')
        ? 'Reemplaza los marcadores pendientes por texto o enlaces finales.'
        : s.startsWith('Choose')
          ? 'Indica un subreddit válido.'
          : s.startsWith('Provide a Reddit')
            ? 'Añade un título de hasta 300 caracteres.'
            : s.includes('tags')
              ? 'Añade entre 1 y 4 etiquetas de Dev.to.'
              : s.includes('Markdown')
                ? 'Añade contenido en Markdown.'
                : s.includes('mentions')
                  ? 'Las menciones se mostrarán como texto plano.'
                  : s.includes('2000')
                    ? 'Postiz admite 2000 caracteres en TikTok.'
                    : 'Elimina los bloques vacíos del hilo.';
  return (
    <>
      <span className={'op-tag ' + (!v.valid ? 'error' : '')}>
        Texto · {v.charCount}
        {v.maxChars ? ' / ' + v.maxChars : ''}
      </span>
      {[...v.errors, ...v.warnings].map((s) => (
        <span className="op-warn" key={s}>
          {translate(s)}
        </span>
      ))}
    </>
  );
}
export function MediaStatus({
  value: v,
}: {
  value: Diagnostics['mediaPreflight'];
}) {
  const reason = v.warnings.some((w) => w.startsWith('TikTok'))
    ? 'TikTok admite un vídeo o solo fotos'
    : v.warnings.some((w) => w.startsWith('YouTube'))
      ? 'YouTube requiere un vídeo'
      : v.rejected.some((r) => r.reason === 'exceeds_upload_limit')
        ? 'Excede el tamaño'
        : v.rejected.length
          ? 'Formato no compatible'
          : 'Revisar archivos';
  return (
    <span
      className={
        'op-tag ' +
        (v.status === 'blocked'
          ? 'error'
          : v.status === 'warning'
            ? 'pending'
            : '')
      }
    >
      {v.status === 'blocked'
        ? reason
        : v.status === 'auto_selected_variant'
          ? 'Variante automática'
          : v.warnings.includes('requires_pro')
            ? 'Vídeo requiere Pro'
            : v.selectedIds.length
              ? v.selectedIds.length === 1
                ? '1 archivo compatible'
                : v.selectedIds.length + ' archivos compatibles'
              : 'Sin archivos'}
    </span>
  );
}
export function ItemRow({
  item: i,
  catalog,
}: {
  item: Item;
  catalog: Connector[];
}) {
  const d = i.diagnostics;
  const alternatives =
    d?.fallbackConnectors ??
    routes(catalog, i.channelId)
      .map((c) => c.id)
      .filter((id) => id !== i.connectorId);
  return (
    <div className="op-destination">
      {i.duplicateWarning && (
        <div className="op-alert">
          <AlertTriangle size={16} />
          Posible duplicado. Ya hay otra simulación activa para esta cuenta y
          canal.
        </div>
      )}
      <div className="op-row">
        <Logo id={i.channelId} />
        <strong>{channel(i.channelId)}</strong>
        <span>{i.accountLabel || 'Sin cuenta asignada'}</span>
        <Badge value={mode(i.connectorId) || i.status} />
      </div>
      <div className="op-row">
        <span className="op-tag route">{provider(i.connectorId)}</span>
        {alternatives.length > 0 && <small>Alternativas</small>}
        {alternatives.map((a) => (
          <span className="op-tag" key={a}>
            {provider(a)}
          </span>
        ))}
      </div>
      <div className="op-row">
        {d ? (
          <>
            <MediaStatus value={d.mediaPreflight} />
            <Caption value={d.captionValidation} />
          </>
        ) : (
          <small>Re-verifica para obtener los diagnósticos.</small>
        )}
        <Badge prefix="A3 · " value={i.a3Status} />
      </div>
    </div>
  );
}
type Bridge = ReturnType<
  typeof import('../lib/notion-write-plan').publisherDiff
> & { source: string; linked: boolean };
export function Preview({ detail, id }: { detail?: Detail; id?: string }) {
  const [data, set] = useState(detail),
    [error, fail] = useState(false);
  const value = detail ?? data;
  const [bridge, update] = useState<Bridge | null>(null);
  const runId = id ?? (detail as Simulation | undefined)?.run?.id;
  return (
    <details
      className="op-preview"
      onToggle={(e) => {
        if (e.currentTarget.open && runId && !bridge) {
          fail(false);
          request<Bridge>(
            'notion/writeback-preview?runId=' + encodeURIComponent(runId),
          )
            .then(update)
            .catch(() => fail(true));
        }
        if (e.currentTarget.open && !value && id) {
          fail(false);
          request<Detail>('queue/' + id)
            .then(set)
            .catch(() => fail(true));
        }
      }}
    >
      <summary>
        <FileJson size={15} />
        Vista previa de payload y plan de Notion
        <ChevronDown size={14} />
      </summary>
      {value ? (
        <div className="op-diff">
          <div>
            <b>Payload de la simulación</b>
            <pre>
              {JSON.stringify(
                value.items.map(
                  ({
                    channelId,
                    connectorId,
                    accountLabel,
                    payloadPreview,
                  }) => ({
                    channelId,
                    connectorId,
                    accountLabel,
                    payloadPreview,
                  }),
                ),
                null,
                2,
              )}
            </pre>
          </div>
          <div>
            <b>
              Notion ·{' '}
              {value.notionWritebackPlan.linked ? 'Vinculado' : 'Sin vincular'}
            </b>
            <p>Esta simulación no modifica Notion.</p>
            {bridge ? (
              <>
                {bridge.source === 'unavailable' && (
                  <p role="alert">
                    No se pudieron verificar los valores de Notion. Se conservan
                    sin cambios.
                  </p>
                )}
                <dl>
                  {bridge.diff.map((row) => (
                    <div key={row.field}>
                      <dt>{row.field}</dt>
                      <dd>
                        {row.available && (
                          <strong>
                            {row.before === null
                              ? 'Vacío'
                              : typeof row.before === 'boolean'
                                ? row.before
                                  ? 'Sí'
                                  : 'No'
                                : typeof row.before === 'object'
                                  ? JSON.stringify(row.before)
                                  : String(row.before)}{' '}
                            · Sin cambios
                            <br />
                          </strong>
                        )}
                        {row.note}
                      </dd>
                    </div>
                  ))}
                  {bridge.untouched.map((field) => (
                    <div key={field}>
                      <dt>{field}</dt>
                      <dd>
                        {bridge.invariants[field]
                          ? 'Se conserva por separado'
                          : 'Revisar'}
                      </dd>
                    </div>
                  ))}
                </dl>
                <details>
                  <summary>Campos previstos</summary>
                  <pre>{JSON.stringify(bridge, null, 2)}</pre>
                </details>
              </>
            ) : error ? (
              'No se pudo verificar el plan.'
            ) : (
              'Consultando campos…'
            )}
          </div>
        </div>
      ) : error ? (
        'No se pudo leer la simulación.'
      ) : (
        'Cargando…'
      )}
    </details>
  );
}
export function RunCard({
  run,
  catalog,
  reload,
}: {
  run: Run;
  catalog: Connector[];
  reload: () => void;
}) {
  const [editing, edit] = useState(false),
    [value, set] = useState(
      run.scheduledAt ? localInput(new Date(run.scheduledAt)) : '',
    ),
    [busy, lock] = useState(false),
    [error, fail] = useState('');
  async function change(body: object) {
    lock(true);
    fail('');
    try {
      await request('queue/' + run.id, 'PATCH', body);
      edit(false);
      reload();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  return (
    <article className="op-card op-run" id={'run-' + run.id}>
      <header className="op-between">
        <div>
          <h2>
            <a href={'/?draft=' + run.draftId}>
              {run.draftTitle || 'Sin título'}
            </a>
          </h2>
          <small>
            <Clock3 size={13} />
            {run.scheduledAt
              ? stamp(run.scheduledAt)
              : 'Sin fecha · ' + stamp(run.createdAt)}{' '}
            · v{run.draftRevision}
          </small>
        </div>
        <Badge value={run.status} />
      </header>
      {run.items.map((i, n) => (
        <ItemRow key={n} item={i} catalog={catalog} />
      ))}
      <Preview id={run.id} />
      {run.status !== 'canceled' && (
        <footer className="op-row">
          <button onClick={() => edit(!editing)} disabled={busy}>
            <CalendarClock size={14} />
            Reprogramar
          </button>
          <button
            disabled={busy}
            onClick={() => change({ action: 'reverify' })}
          >
            <RefreshCw size={14} />
            Re-verificar
          </button>
          <button
            className="op-danger"
            disabled={busy}
            onClick={() => {
              if (confirm('¿Cancelar esta simulación?'))
                void change({ status: 'canceled' });
            }}
          >
            Cancelar
          </button>
          {editing && (
            <form
              className="op-row"
              onSubmit={(e) => {
                e.preventDefault();
                void change({
                  scheduledAt: value ? new Date(value).toISOString() : null,
                });
              }}
            >
              <input
                type="datetime-local"
                aria-label="Nueva fecha"
                value={value}
                onChange={(e) => set(e.target.value)}
              />
              <button className="op-primary" disabled={busy}>
                {value ? 'Aplicar' : 'Quitar fecha'}
              </button>
            </form>
          )}
        </footer>
      )}
      {error && <p role="alert">{error}</p>}
    </article>
  );
}
