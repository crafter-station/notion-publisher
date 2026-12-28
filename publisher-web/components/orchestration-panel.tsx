'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { PublicationSetSnapshot } from './publication-set-picker';
import { Workflow, Play } from 'lucide-react';
import { validateChannelCaption } from '../lib/caption-validator';
import {
  mediaProfile,
  selectMediaVariantsForChannel,
  type MediaItem,
} from '../lib/media-preflight';
import { channelCopy } from '../lib/postiz-versions';
import {
  computeStaggeredSchedule,
  LIMA_TIMEZONE_LABEL,
  type StaggerMode,
} from '../lib/schedule-stagger';
import {
  channel as displayName,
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
  groups: Record<string, string>;
  postiz: boolean;
  publicationSet: PublicationSetSnapshot | null;
  onSetting: (key: string, s: string) => void;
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
  groups,
  postiz,
  publicationSet,
  onSetting,
}: Props) {
  const catalog = useList<Connector>('connectors');
  const [batch, toggle] = useState(false),
    [selected, select] = useState<string[]>([channel]),
    [labels, setLabels] = useState<Record<string, string>>({}),
    [overrides, choose] = useState<Record<string, string>>({}),
    [schedule, date] = useState(''),
    [staggerMode, setStaggerMode] = useState<StaggerMode>('same'),
    [mediaState, setMediaState] = useState<{
      key: string;
      items: MediaItem[];
      failed: boolean;
    }>({ key: '', items: [], failed: false }),
    [errorState, setErrorState] = useState<{ revision?: number; text: string }>({
      text: '',
    }),
    [busy, lock] = useState(false),
    [resultState, setResultState] = useState<{
      revision?: number;
      value: Simulation | null;
    }>({ value: null });
  const error = errorState.revision === record?.revision ? errorState.text : '';
  const result =
    resultState.revision === record?.revision ? resultState.value : null;
  const set = (value: Simulation | null) =>
    setResultState({ revision: record?.revision, value });
  const fail = (text: string) =>
    setErrorState({ revision: record?.revision, text });
  const mediaKey = `${record?.revision ?? 'none'}:${mediaIds.join(',')}`;
  const media =
    mediaIds.length === 0
      ? []
      : mediaState.key === mediaKey
        ? mediaState.items
        : [];
  const mediaError =
    mediaIds.length > 0 && mediaState.key === mediaKey && mediaState.failed;
  const eligible = (id: string) =>
    routes(catalog.data, id).filter(
      (c) =>
        !publicationSet ||
        publicationSet.accounts.some(
          (a) =>
            (a.provider === 'reddit' ? 'composio_reddit' : a.provider) ===
              c.id &&
            (c.id !== 'typefully' ||
              a.accountId.split(':')[1] === id.toLowerCase()),
        ),
    );
  const destinations = [...new Set(catalog.data.flatMap((c) => c.channels))]
    .filter((id) => eligible(id).length)
    .sort((a, b) => displayName(a).localeCompare(displayName(b), 'es'));
  const custom = destinations.filter(
    (id) => versions[id]?.trim() || versions['postiz_' + id]?.trim(),
  );
  const channels = batch
    ? selected.filter((id) => destinations.includes(id))
    : [channel];
  const connectorFor = (id: string) => {
    const options = eligible(id);
    return (
      options.find((c) => c.id === overrides[id])?.id ??
      (id === channel && postiz && options.some((c) => c.id === 'postiz')
        ? 'postiz'
        : options[0]?.id)
    );
  };
  function change(ids: string[]) {
    select(ids);
    set(null);
    fail('');
  }
  function fromSet() {
    const ids = destinations.filter(
      (id) =>
        custom.includes(id) ||
        eligible(id).some(
          (c) => c.channels.length === 1 || c.id === 'typefully',
        ),
    );
    choose({});
    change(ids.length ? ids : destinations.filter((id) => id === channel));
  }
  useEffect(() => {
    if (!mediaIds.length) return;
    let active = true;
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
        if (active) setMediaState({ key: mediaKey, items, failed: false });
      })
      .catch(() => {
        if (active) setMediaState({ key: mediaKey, items: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, [mediaIds, mediaKey]);

  async function simulate() {
    if (!record || disabled || busy) return;
    const nowMs = new Date().getTime();
    if (schedule && new Date(schedule).getTime() <= nowMs)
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
            channels,
            publicationSetId: publicationSet?.id,
            accountLabels: Object.fromEntries(
              channels
                .filter(
                  (id) =>
                    !publicationSet &&
                    ['native_x', 'native_telegram'].includes(
                      connectorFor(id),
                    ) &&
                    labels[id]?.trim(),
                )
                .map((id) => [id, labels[id].trim()]),
            ),
            preferredConnectors: Object.fromEntries(
              channels.map((id) => [id, connectorFor(id)]),
            ),
            scheduledAt: schedule ? new Date(schedule).toISOString() : null,
            ...(batch && schedule ? { staggerMode } : {}),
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
        {batch ? 'Simulación por lote' : 'Simulación por canal'}
      </h2>
      {catalog.error && <p role="alert">{catalog.error}</p>}
      <div className="op-row">
        {['Canal activo', 'Lote multicanal'].map((name, i) => (
          <button
            key={name}
            aria-pressed={batch === !!i}
            disabled={busy}
            onClick={() => {
              toggle(!!i);
              set(null);
              fail('');
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {catalog.busy ? (
        'Consultando rutas…'
      ) : (
        <>
          {batch && (
            <>
              <div className="op-actions">
                <button
                  disabled={!custom.length || busy}
                  onClick={() => change(custom)}
                >
                  Canales con texto personalizado
                </button>
                <button disabled={!publicationSet || busy} onClick={fromSet}>
                  Usar conjunto de publicacion
                </button>
                <small>
                  {publicationSet
                    ? 'Cuentas de ' +
                      publicationSet.name +
                      '. Se sugieren destinos con texto o cuenta identificable.'
                    : 'Elige y guarda un conjunto en el editor para usar sus cuentas.'}
                </small>
              </div>
              <div className="op-choices">
                {destinations.map((id) => (
                  <label key={id}>
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={channels.includes(id)}
                      onChange={(e) =>
                        change(
                          e.target.checked
                            ? [...channels, id]
                            : channels.filter((x) => x !== id),
                        )
                      }
                    />
                    {displayName(id)}
                  </label>
                ))}
              </div>
              <strong>{channels.length} canales seleccionados</strong>
            </>
          )}
          {channels.map((id) => {
            const connector = connectorFor(id),
              options = eligible(id);
            if (!options.length)
              return (
                <p key={id}>
                  No hay una ruta disponible para este canal y sus cuentas.
                </p>
              );
            const caption = validateChannelCaption(
              id,
              channelCopy(versions, body, id, connector === 'postiz'),
              {
                connectorId: connector,
                title: id === 'Reddit' ? settings.reddit_title || title : title,
                subreddit: settings.reddit_subreddit,
                tags: settings.devto_tags?.split(',').map((t) => t.trim()),
              },
            );
            const check = selectMediaVariantsForChannel(
              media.map((m) => ({
                ...m,
                variantGroup: groups[m.id] ?? m.variantGroup,
              })),
              id,
              connector,
            );
            return (
              <div className="op-check" key={id}>
                <label>
                  {batch ? displayName(id) : 'Conector'}
                  <select
                    disabled={busy}
                    value={connector}
                    onChange={(e) => {
                      choose({ ...overrides, [id]: e.target.value });
                      set(null);
                      fail('');
                    }}
                  >
                    {options.map((c) => (
                      <option key={c.id} value={c.id}>
                        {provider(c.id)} ·{' '}
                        {c.primaryChannels.includes(id)
                          ? 'Principal'
                          : 'Alternativa'}
                      </option>
                    ))}
                  </select>
                </label>
                {mode(connector) && <Badge value={mode(connector)} />}
                {connector === 'postiz' &&
                  ['LinkedIn', 'Instagram'].includes(id) && (
                    <label>
                      Tipo de cuenta
                      <select
                        value={settings['postiz_variant_' + id] ?? ''}
                        onChange={(e) =>
                          onSetting('postiz_variant_' + id, e.target.value)
                        }
                      >
                        <option value="">Elige una variante</option>
                        {id === 'LinkedIn' ? (
                          <>
                            <option value="linkedin">Perfil</option>
                            <option value="linkedin-page">Página</option>
                          </>
                        ) : (
                          <>
                            <option value="instagram">Con Facebook</option>
                            <option value="instagram-standalone">
                              Independiente
                            </option>
                          </>
                        )}
                      </select>
                    </label>
                  )}
                {connector === 'postiz' && id === 'TikTok' && (
                  <>
                    <label>
                      Método simulado
                      <select
                        value={settings.tiktok_method ?? ''}
                        onChange={(e) =>
                          onSetting('tiktok_method', e.target.value)
                        }
                      >
                        <option value="">Elige el método</option>
                        <option value="UPLOAD">Bandeja de TikTok</option>
                        <option value="DIRECT_POST">Directo</option>
                      </select>
                    </label>
                    <label>
                      Privacidad
                      <select
                        value={settings.tiktok_privacy ?? ''}
                        onChange={(e) =>
                          onSetting('tiktok_privacy', e.target.value)
                        }
                      >
                        <option value="">Elige la privacidad</option>
                        <option value="SELF_ONLY">Solo yo</option>
                        <option value="MUTUAL_FOLLOW_FRIENDS">Amigos</option>
                        <option value="FOLLOWER_OF_CREATOR">Seguidores</option>
                        <option value="PUBLIC_TO_EVERYONE">Todos</option>
                      </select>
                    </label>
                    <small>
                      La bandeja ignora la privacidad. Esta prueba no transfiere
                      archivos.
                    </small>
                  </>
                )}
                {!publicationSet &&
                  ['native_x', 'native_telegram'].includes(connector) && (
                    <label>
                      {id === 'X' ? 'Cuenta de X' : 'Canal de Telegram'}
                      <input
                        value={labels[id] ?? ''}
                        placeholder={
                          id === 'X' ? '@cuenta' : '@canal o t.me/canal'
                        }
                        maxLength={100}
                        onChange={(e) => {
                          setLabels({ ...labels, [id]: e.target.value });
                          set(null);
                        }}
                      />
                    </label>
                  )}
                {connector === 'native_mastodon' && (
                  <label>
                    Visibilidad
                    <select
                      value={settings.mastodon_visibility || 'private'}
                      onChange={(e) =>
                        onSetting('mastodon_visibility', e.target.value)
                      }
                    >
                      <option value="private">Solo seguidores</option>
                      <option value="unlisted">Sin listar</option>
                      <option value="public">Pública</option>
                      <option value="direct">Directa</option>
                    </select>
                  </label>
                )}
                {id === 'Devto' && (
                  <label>
                    Etiquetas de Dev.to
                    <input
                      value={settings.devto_tags ?? ''}
                      onChange={(e) => onSetting('devto_tags', e.target.value)}
                      placeholder="web, diseño"
                    />
                  </label>
                )}
                <div className="op-row">
                  <Caption value={caption} />
                  {mediaError ? (
                    'No se pudieron leer los archivos.'
                  ) : media.length !== mediaIds.length ? (
                    'Validando archivos…'
                  ) : (
                    <MediaStatus value={check} />
                  )}
                  <small>
                    {connector === 'resend_email'
                      ? 'Solo texto'
                      : mediaProfile(id, connector).maxBytes / 1048576 +
                        ' MB por archivo'}
                  </small>
                </div>
                {check.recommendedFallbackConnector && (
                  <small>
                    Alternativa sugerida ·{' '}
                    {provider(check.recommendedFallbackConnector)}
                  </small>
                )}
              </div>
            );
          })}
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
          {batch && schedule && channels.length > 0 && (
            <div className="op-stagger-box">
              <label>
                Escalonamiento de lote
                <select
                  aria-label="Modo de escalonamiento"
                  disabled={busy}
                  value={staggerMode}
                  onChange={(e) => {
                    setStaggerMode(e.target.value as StaggerMode);
                    set(null);
                  }}
                >
                  <option value="same">Misma hora para todos</option>
                  <option value="stagger_15m">Escalonar cada 15 min</option>
                  <option value="stagger_30m">Escalonar cada 30 min</option>
                  <option value="stagger_60m">Escalonar cada 60 min</option>
                  <option value="lima_windows">
                    Ventanas Lima (09:00, 13:00, 18:30)
                  </option>
                </select>
              </label>
              {(() => {
                const parsed = new Date(schedule);
                if (!Number.isFinite(parsed.getTime())) return null;
                const previewSlots = computeStaggeredSchedule(
                  channels,
                  parsed,
                  staggerMode,
                );
                return (
                  <div
                    className="op-stagger-preview"
                    data-stagger-preview={staggerMode}
                  >
                    <small>
                      Horario previsto · {LIMA_TIMEZONE_LABEL}
                    </small>
                    <ul>
                      {previewSlots.map((slot) => (
                        <li key={`${slot.channelId}-${slot.index}`}>
                          <strong>{displayName(slot.channelId)}</strong>
                          <span>
                            {slot.limaDate} · {slot.limaTime} (-05:00)
                          </span>
                          <span className="op-tag">
                            {slot.offsetMinutes === 0
                              ? 'Base'
                              : `+${slot.offsetMinutes} min`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })()}
            </div>
          )}
          <button
            className="op-primary"
            disabled={
              !channels.length ||
              channels.some((id) => !connectorFor(id)) ||
              !record ||
              disabled ||
              busy ||
              mediaError ||
              media.length !== mediaIds.length
            }
            onClick={simulate}
          >
            <Play size={14} />
            {busy
              ? 'Simulando…'
              : batch
                ? 'Simular lote (Dry-Run)'
                : 'Simular orquestacion (Dry-Run)'}
          </button>
          {(!record || disabled) && (
            <small>Guarda el borrador antes de simular.</small>
          )}
          {error && <p role="alert">{error}</p>}
          {result && !disabled && (
            <output className="op-result">
              {batch && (
                <div className="op-row op-counts">
                  {Object.entries({
                    listos: result.items.filter(
                      (i) => i.status === 'dry_run_ready',
                    ).length,
                    avisos: result.items.filter(
                      (i) =>
                        i.mediaPreflight.warnings.length ||
                        i.captionValidation.warnings.length ||
                        i.a3Status !== 'approved_once',
                    ).length,
                    bloqueados: result.items.filter(
                      (i) => !['dry_run_ready', 'stub_only'].includes(i.status),
                    ).length,
                    stubs: result.items.filter((i) => i.status === 'stub_only')
                      .length,
                    duplicados: result.items.filter((i) => i.duplicateWarning)
                      .length,
                  }).map(([label, n]) => (
                    <span key={label} className="op-tag">
                      {n} {label}
                    </span>
                  ))}
                </div>
              )}
              <Link href={'/queue#run-' + result.run.id}>
                Ver simulación en la cola →
              </Link>
              {result.items.map((item, i) => (
                <ItemRow
                  key={i}
                  item={{ ...item, diagnostics: item }}
                  catalog={catalog.data}
                />
              ))}
              <Preview
                detail={result}
                runItems={result.items.map((item) => ({
                  ...item,
                  diagnostics: item,
                }))}
                draftTitle={result.run.draftTitle}
              />
            </output>
          )}
        </>
      )}
    </section>
  );
}
