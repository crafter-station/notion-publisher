'use client';
import { useEffect, useState } from 'react';
import { Workflow, Play } from 'lucide-react';
import { validateChannelCaption } from '../lib/caption-validator';
import {
  mediaProfile,
  selectMediaVariantsForChannel,
  type MediaItem,
} from '../lib/media-preflight';
import { channelCopy } from '../lib/postiz-versions';
import {
  Badge,
  Caption,
  MediaStatus,
  ItemRow,
  Preview,
  provider,
  request,
  routes,
  useList,
  mode,
  type Connector,
  type Simulation,
} from './dispatch-ui';
type Props = {
  record: { id: string; revision: number } | null;
  disabled: boolean;
  channel: string;
  title: string;
  body: string;
  versions: Record<string, string>;
  settings: Record<string, string>;
  mediaIds: string[];
  postiz: boolean;
  onTags: (s: string) => void;
};
export function OrchestrationPanel({
  record,
  disabled,
  channel,
  title,
  body,
  versions,
  settings,
  mediaIds,
  postiz,
  onTags,
}: Props) {
  const catalog = useList<Connector>('connectors');
  const options = routes(catalog.data, channel);
  const [override, choose] = useState(''),
    [schedule, date] = useState(''),
    [media, store] = useState<MediaItem[]>([]),
    [error, fail] = useState(''),
    [busy, lock] = useState(false),
    [result, set] = useState<Simulation | null>(null),
    [mediaError, mediaFail] = useState(false);
  const connector =
    override ||
    (postiz && options.some((c) => c.id === 'postiz')
      ? 'postiz'
      : options[0]?.id);
  const caption = validateChannelCaption(
    channel,
    channelCopy(versions, body, channel, connector === 'postiz'),
    {
      connectorId: connector,
      title: channel === 'Reddit' ? settings.reddit_title || title : title,
      subreddit: settings.reddit_subreddit,
      tags: settings.devto_tags?.split(','),
    },
  );
  useEffect(() => {
    let active = true;
    mediaFail(false);
    store([]);
    Promise.all(
      mediaIds.map(async (id) => {
        const data = await request<{
          declaredType: string;
          size: number;
          variantGroup?: string;
        }>('media/' + id);
        return {
          id,
          bytes: data.size,
          mime: data.declaredType,
          variantGroup: data.variantGroup,
        };
      }),
    )
      .then((items) => {
        if (active) store(items);
      })
      .catch(() => {
        if (active) mediaFail(true);
      });
    return () => {
      active = false;
    };
  }, [mediaIds]);
  const check = selectMediaVariantsForChannel(media, channel, connector);
  async function simulate() {
    if (!record || disabled || busy) return;
    if (schedule && new Date(schedule).getTime() <= Date.now())
      return fail('Elige una fecha futura o deja la fecha en blanco.');
    lock(true);
    fail('');
    set(null);
    try {
      set(
        await request<Simulation>(
          'drafts/' + record.id + '/orchestrate',
          'POST',
          {
            channels: [channel],
            preferredConnectors: { [channel]: connector },
            scheduledAt: schedule ? new Date(schedule).toISOString() : null,
          },
        ),
      );
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  return (
    <section className="op op-panel op-card op-form">
      <h2>
        <Workflow size={17} />
        Simulación por canal
      </h2>
      {catalog.error && <p role="alert">{catalog.error}</p>}
      {catalog.busy ? (
        'Consultando rutas…'
      ) : !options.length ? (
        <p>
          Este destino solo figura en el catálogo. No hay una ruta disponible.
        </p>
      ) : (
        <>
          <label>
            Conector
            <select
              value={connector}
              onChange={(e) => {
                choose(e.target.value);
                set(null);
                fail('');
              }}
            >
              {options.map((c, n) => (
                <option key={c.id} value={c.id}>
                  {provider(c.id)} · {n ? 'Alternativa' : 'Principal'}
                </option>
              ))}
            </select>
          </label>
          {mode(connector) && <Badge value={mode(connector)} />}
          {channel === 'Devto' && (
            <label>
              Etiquetas de Dev.to
              <input
                value={settings.devto_tags ?? ''}
                onChange={(e) => onTags(e.target.value)}
                placeholder="web, diseño"
              />
            </label>
          )}
          <div className="op-row">
            <Caption value={caption} />
          </div>
          <div className="op-row">
            {mediaError ? (
              'No se pudieron leer los archivos.'
            ) : media.length !== mediaIds.length ? (
              'Validando archivos…'
            ) : (
              <MediaStatus value={check} />
            )}
            <small>
              {mediaProfile(channel, connector).maxBytes / 1048576} MB por
              archivo
            </small>
          </div>
          {check.recommendedFallbackConnector && (
            <small>
              Alternativa sugerida ·{' '}
              {provider(check.recommendedFallbackConnector)}
            </small>
          )}
          <label>
            Fecha y hora opcionales
            <input
              type="datetime-local"
              value={schedule}
              onChange={(e) => {
                date(e.target.value);
                set(null);
              }}
            />
          </label>
          <button
            className="op-primary"
            disabled={
              !record ||
              disabled ||
              busy ||
              mediaError ||
              media.length !== mediaIds.length
            }
            onClick={simulate}
          >
            <Play size={14} />
            {busy ? 'Simulando…' : 'Simular orquestacion (Dry-Run)'}
          </button>
          {(!record || disabled) && (
            <small>Guarda el borrador antes de simular.</small>
          )}
          {error && <p role="alert">{error}</p>}
          {result && !disabled && (
            <div className="op-result" role="status">
              <a href={'/queue#run-' + result.run.id}>
                Ver simulación en la cola →
              </a>
              {result.items.map((item, i) => (
                <ItemRow
                  key={i}
                  item={{ ...item, diagnostics: item }}
                  catalog={catalog.data}
                />
              ))}
              <Preview detail={result} />
            </div>
          )}
        </>
      )}
    </section>
  );
}
