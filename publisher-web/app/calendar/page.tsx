'use client';
import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, CalendarPlus } from 'lucide-react';
import {
  useList,
  RunCard,
  provider,
  channel,
  request,
  localInput,
  type Run,
  type Draft,
  type Connector,
  type Simulation,
} from '../../components/dispatch-ui';
const key = (date: Date) => localInput(date).slice(0, 10);
const add = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const weekStart = (d: Date) => add(d, -((d.getDay() + 6) % 7));
const emptySubscribe = () => () => {};
export default function Calendar() {
  // The server clock may be on a different local day from the browser.
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  return hydrated ? (
    <LocalCalendar />
  ) : (
    <main className="op op-page">Cargando calendario…</main>
  );
}
function LocalCalendar() {
  const queue = useList<Run>('queue'),
    drafts = useList<Draft>('drafts'),
    catalog = useList<Connector>('connectors');
  const [focus, go] = useState(() => new Date()),
    [week, toggle] = useState(false),
    [selected, select] = useState(''),
    [draftId, pick] = useState(''),
    [destination, choose] = useState('X'),
    [time, setTime] = useState('12:00'),
    [error, fail] = useState(''),
    [busy, lock] = useState(false);
  const first = new Date(focus.getFullYear(), focus.getMonth(), 1),
    start = weekStart(week ? focus : first);
  const days = Array.from({ length: week ? 7 : 42 }, (_, i) => add(start, i));
  const runs = queue.data
    .filter((r) => r.scheduledAt && r.status !== 'canceled')
    .sort((a, b) => a.scheduledAt!.localeCompare(b.scheduledAt!));
  const chosen = runs.find((r) => r.id === selected);
  function move(by: number) {
    go(
      week
        ? add(focus, by * 7)
        : new Date(first.getFullYear(), first.getMonth() + by, 1),
    );
    select('');
  }
  async function schedule() {
    const date = new Date(key(focus) + 'T' + time);
    if (date.getTime() <= Date.now())
      return fail('Elige una fecha y hora futuras.');
    lock(true);
    fail('');
    try {
      const data = await request<Simulation>(
        'drafts/' + draftId + '/orchestrate',
        'POST',
        { channels: [destination], scheduledAt: date.toISOString() },
      );
      select(data.run.id);
      queue.reload();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  const short = (d: Date) =>
    d.toLocaleDateString('es-PE', { day: 'numeric', month: 'short' });
  return (
    <main className="op op-page">
      <div className="op-heading op-between">
        <div>
          <span className="op-kicker">Planificación</span>
          <h1>Calendario</h1>
          <p>Hora local · Las fechas se guardan sin enviar publicaciones.</p>
        </div>
        <div className="op-row">
          <button aria-pressed={!week} onClick={() => toggle(false)}>
            Mes
          </button>
          <button aria-pressed={week} onClick={() => toggle(true)}>
            Semana
          </button>
        </div>
      </div>
      <div className="op-calendar">
        <section className="op-card op-month">
          <div className="op-between">
            <h2>
              {week
                ? short(start) +
                  ' a ' +
                  short(days[6]) +
                  ' · ' +
                  days[6].getFullYear()
                : focus.toLocaleDateString('es-PE', {
                    month: 'long',
                    year: 'numeric',
                  })}
            </h2>
            <div className="op-row">
              <button aria-label="Anterior" onClick={() => move(-1)}>
                <ChevronLeft size={16} />
              </button>
              <button
                onClick={() => {
                  go(new Date());
                  select('');
                }}
              >
                Hoy
              </button>
              <button aria-label="Siguiente" onClick={() => move(1)}>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
          <div className={'op-grid ' + (week ? 'week' : '')}>
            {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => (
              <b key={d}>{d}</b>
            ))}
            {days.map((d) => (
              <div
                key={key(d)}
                className={
                  'op-day ' +
                  (!week && d.getMonth() !== focus.getMonth() ? 'out ' : '') +
                  (key(d) === key(focus) ? 'chosen' : '')
                }
              >
                <button
                  aria-label={key(d)}
                  aria-current={key(d) === key(new Date()) ? 'date' : undefined}
                  onClick={() => {
                    go(d);
                    select('');
                    fail('');
                  }}
                >
                  {d.getDate()}
                </button>
                {runs
                  .filter((r) => key(new Date(r.scheduledAt!)) === key(d))
                  .map((r) => (
                    <button
                      key={r.id}
                      className={'op-event ' + r.status}
                      title={r.draftTitle}
                      onClick={() => {
                        select(r.id);
                        go(d);
                      }}
                    >
                      <strong>
                        {new Date(r.scheduledAt!).toTimeString().slice(0, 5)} ·{' '}
                        {r.draftTitle}
                      </strong>
                      {r.items.map((i, n) => (
                        <span key={n}>
                          <i
                            title={'A3 ' + i.a3Status}
                            className={i.a3Status}
                          />
                          {channel(i.channelId)} · {provider(i.connectorId)}
                        </span>
                      ))}
                    </button>
                  ))}
              </div>
            ))}
          </div>
          <p className="op-legend">
            <i className="approved_once" /> A3 aprobada <i /> Sin aprobación
            activa
          </p>
        </section>
        <aside>
          {chosen ? (
            <>
              <div className="op-between">
                <Link href={'/queue#run-' + chosen.id}>Ver en la cola</Link>
                <button type="button" onClick={() => select('')}>Cerrar</button>
              </div>
              <RunCard
                run={chosen}
                key={chosen.id + chosen.revision}
                catalog={catalog.data}
                reload={queue.reload}
              />
            </>
          ) : (
            <form
              className="op-card op-form"
              onSubmit={(e) => {
                e.preventDefault();
                void schedule();
              }}
            >
              <h2>
                <CalendarPlus size={19} />
                Añadir simulación
              </h2>
              <label>
                Fecha
                <input
                  type="date"
                  required
                  value={key(focus)}
                  onChange={(e) => {
                    if (e.target.value) go(new Date(e.target.value + 'T12:00'));
                  }}
                />
              </label>
              <label>
                Hora
                <input
                  type="time"
                  value={time}
                  required
                  onChange={(e) => setTime(e.target.value)}
                />
              </label>
              <label>
                Borrador
                <select
                  required
                  value={draftId}
                  onChange={(e) => pick(e.target.value)}
                >
                  <option value="">Elige un borrador</option>
                  {drafts.data.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title || 'Sin título'}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Canal
                <select
                  value={destination}
                  onChange={(e) => choose(e.target.value)}
                >
                  {[...new Set(catalog.data.flatMap((c) => c.channels))]
                    .sort()
                    .map((id) => (
                      <option key={id} value={id}>
                        {channel(id)}
                      </option>
                    ))}
                </select>
              </label>
              <button className="op-primary" disabled={busy || !draftId}>
                Programar simulación
              </button>
              <h3>Borradores recientes</h3>
              {drafts.data.slice(0, 5).map((d) => (
                <button
                  className="op-draft"
                  key={d.id}
                  type="button"
                  aria-pressed={draftId === d.id}
                  onClick={() => pick(d.id)}
                >
                  {d.title || 'Sin título'}
                </button>
              ))}
            </form>
          )}
        </aside>
      </div>
      {(error || queue.error || drafts.error || catalog.error) && (
        <p role="alert">
          {error || queue.error || drafts.error || catalog.error}
        </p>
      )}
    </main>
  );
}
