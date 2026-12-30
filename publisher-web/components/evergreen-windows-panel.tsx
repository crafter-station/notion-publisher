'use client';
import { useTranslations } from '../lib/i18n';

import { useEffect, useState } from 'react';
import {
  CORE_CHANNELS,
  EVERGREEN_CADENCES,
  type EvergreenCadence,
  type SchedulingWindow,
} from '../lib/evergreen-windows';
import { request } from './dispatch-ui';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const CADENCE_LABELS: Record<EvergreenCadence, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  biweekly: 'Every two weeks',
  monthly: 'Monthly',
};

type RuleRow = {
  id: string;
  title: string;
  cadence: EvergreenCadence;
  channels: string[];
  maxRepeats: number;
  cooldownDays: number;
  preferredHourLima: number;
  active: boolean;
};

type PreviewSlot = {
  channel: string;
  occurrenceIndex: number;
  limaDate: string;
  limaTime: string;
  isoUtc: string;
  shiftedByWindow: boolean;
  dedupKey: string;
};

type PreviewBody = {
  slots: PreviewSlot[];
  dryRunOnly: true;
  liveAllowed: false;
  externalCallsMade: number;
};

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

function messageOf(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Could not complete the action.';
}

function WindowEditor({
  window,
  onSaved,
}: {
  window: SchedulingWindow;
  onSaved: (next: SchedulingWindow) => void;
}) {
  const [days, setDays] = useState(window.allowedDays);
  const [startHour, setStartHour] = useState(window.startHour);
  const [endHour, setEndHour] = useState(window.endHour);
  const [maxPerDay, setMaxPerDay] = useState(window.maxPerDay);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleDay(day: number) {
    setDays((current) => {
      if (current.includes(day)) {
        if (current.length === 1) return current;
        return current.filter((item) => item !== day);
      }
      return [...current, day].sort((left, right) => left - right);
    });
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const saved = await request<{ window: SchedulingWindow }>(
        'scheduling-windows',
        'PUT',
        {
          channel: window.channel,
          timezone: 'America/Lima',
          allowedDays: days,
          startHour,
          endHour,
          maxPerDay,
          quietHoursNote: window.quietHoursNote,
          dryRunOnly: true,
          liveAllowed: false,
        },
      );
      onSaved(saved.window);
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="op-window-card">
      <div className="op-between">
        <b>{window.channel}</b>
        <small>{window.source === 'saved' ? 'Saved' : 'Default'}</small>
      </div>
      <fieldset className="op-day-row">
        <legend>Days</legend>
        {DAY_LABELS.map((label, day) => (
          <button
            key={label}
            type="button"
            className="op-day-toggle"
            aria-pressed={days.includes(day)}
            onClick={() => toggleDay(day)}
          >
            {label}
          </button>
        ))}
      </fieldset>
      <div className="op-hour-row">
        <label>
          From
          <select
            value={startHour}
            onChange={(event) => setStartHour(Number(event.target.value))}
          >
            {HOURS.map((hour) => (
              <option key={hour} value={hour}>
                {hour}
              </option>
            ))}
          </select>
        </label>
        <label>
          To
          <select
            value={endHour}
            onChange={(event) => setEndHour(Number(event.target.value))}
          >
            {HOURS.map((hour) => (
              <option key={hour + 1} value={hour + 1}>
                {hour + 1}
              </option>
            ))}
          </select>
        </label>
        <label>
          Max/day
          <select
            value={maxPerDay}
            onChange={(event) => setMaxPerDay(Number(event.target.value))}
          >
            {HOURS.map((hour) => (
              <option key={hour + 1} value={hour + 1}>
                {hour + 1}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="op-evergreen-note">{window.quietHoursNote}</p>
      {error && <p className="op-evergreen-error">{error}</p>}
      <button type="button" onClick={() => void save()} disabled={busy}>
        Save
      </button>
    </article>
  );
}

export function EvergreenWindowsPanel({
  windows,
  setWindows,
}: {
  windows: SchedulingWindow[] | null;
  setWindows: React.Dispatch<React.SetStateAction<SchedulingWindow[] | null>>;
}) {
  const t = useTranslations();
  const [rules, setRules] = useState<RuleRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [cadence, setCadence] = useState<EvergreenCadence>('daily');
  const [channels, setChannels] = useState<string[]>(['X', 'Threads']);
  const [maxRepeats, setMaxRepeats] = useState(4);
  const [cooldownDays, setCooldownDays] = useState(1);
  const [preferredHourLima, setPreferredHourLima] = useState(8);
  const [busy, setBusy] = useState(false);
  const [previews, setPreviews] = useState<Record<string, PreviewBody>>({});
  const [previewError, setPreviewError] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [windowBody, ruleBody] = await Promise.all([
          request<{ windows: SchedulingWindow[] }>('scheduling-windows'),
          request<{ rules: RuleRow[] }>('evergreen'),
        ]);
        if (cancelled) return;
        setWindows(windowBody.windows);
        setRules(ruleBody.rules);
      } catch (cause) {
        if (!cancelled) setLoadError(messageOf(cause));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setWindows]);

  function toggleChannel(channel: string) {
    setChannels((current) =>
      current.includes(channel)
        ? current.filter((item) => item !== channel)
        : [...current, channel],
    );
  }

  async function createRule() {
    setBusy(true);
    setFormError(null);
    try {
      const created = await request<{ rule: RuleRow }>('evergreen', 'POST', {
        title,
        cadence,
        channels,
        maxRepeats,
        cooldownDays,
        preferredHourLima,
        active: true,
        dryRunOnly: true,
        liveAllowed: false,
      });
      setRules((current) => [created.rule, ...current]);
      setTitle('');
    } catch (cause) {
      setFormError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(rule: RuleRow) {
    setFormError(null);
    try {
      const updated = await request<{ rule: RuleRow }>(
        'evergreen/' + encodeURIComponent(rule.id),
        'PATCH',
        { active: !rule.active, dryRunOnly: true, liveAllowed: false },
      );
      setRules((current) =>
        current.map((item) => (item.id === rule.id ? updated.rule : item)),
      );
    } catch (cause) {
      setFormError(messageOf(cause));
    }
  }

  async function removeRule(rule: RuleRow) {
    setFormError(null);
    try {
      await request('evergreen/' + encodeURIComponent(rule.id), 'DELETE');
      setRules((current) => current.filter((item) => item.id !== rule.id));
      setPreviews((current) => {
        const next = { ...current };
        delete next[rule.id];
        return next;
      });
    } catch (cause) {
      setFormError(messageOf(cause));
    }
  }

  async function simulate(rule: RuleRow) {
    setPreviewError((current) => ({ ...current, [rule.id]: '' }));
    try {
      const preview = await request<PreviewBody>('evergreen/preview', 'POST', {
        ruleId: rule.id,
        dryRunOnly: true,
        liveAllowed: false,
      });
      setPreviews((current) => ({ ...current, [rule.id]: preview }));
    } catch (cause) {
      setPreviewError((current) => ({
        ...current,
        [rule.id]: messageOf(cause),
      }));
    }
  }

  return (
    <section className="op-card op-evergreen" aria-labelledby="evergreen-heading">
      <div className="op-evergreen-head">
        <h2 id="evergreen-heading">Scheduling windows (Lima) and evergreen queue</h2>
        <p>
          Set channel hours in America/Lima and schedule recurring simulations. X and Threads use separate schedules.
        </p>
      </div>
      {loadError && <p className="op-evergreen-error">{loadError}</p>}
      {windows === null && !loadError && <p>Loading windows and rules…</p>}
      {windows && (
        <div className="op-evergreen-grid">
          {windows.map((window) => (
            <WindowEditor
              key={`${window.channel}:${window.allowedDays.join('-')}:${window.startHour}:${window.endHour}:${window.maxPerDay}`}
              window={window}
              onSaved={(next) =>
                setWindows((current) =>
                  (current ?? []).map((item) =>
                    item.channel === next.channel ? next : item,
                  ),
                )
              }
            />
          ))}
        </div>
      )}

      <form
        className="op-evergreen-form"
        onSubmit={(event) => {
          event.preventDefault();
          void createRule();
        }}
      >
        <h3>New evergreen rule</h3>
        <label>
          Title
          <input
            value={title}
            maxLength={160}
            onChange={(event) => setTitle(event.target.value)}
            required
          />
        </label>
        <div className="op-hour-row">
          <label>
            Frequency
            <select
              value={cadence}
              onChange={(event) =>
                setCadence(event.target.value as EvergreenCadence)
              }
            >
              {EVERGREEN_CADENCES.map((item) => (
                <option key={item} value={item}>
                  {CADENCE_LABELS[item]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Repeats
            <select
              value={maxRepeats}
              onChange={(event) => setMaxRepeats(Number(event.target.value))}
            >
              {Array.from({ length: 12 }, (_, index) => index + 1).map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label>
            Cooldown (days)
            <select
              value={cooldownDays}
              onChange={(event) => setCooldownDays(Number(event.target.value))}
            >
              {Array.from({ length: 60 }, (_, index) => index + 1).map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label>
            Lima time
            <select
              value={preferredHourLima}
              onChange={(event) =>
                setPreferredHourLima(Number(event.target.value))
              }
            >
              {HOURS.map((hour) => (
                <option key={hour} value={hour}>
                  {hour}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="op-channel-picks">
          {CORE_CHANNELS.map((channel) => (
            <label key={channel}>
              <input
                type="checkbox"
                checked={channels.includes(channel)}
                onChange={() => toggleChannel(channel)}
              />
              <span>{channel}</span>
            </label>
          ))}
        </div>
        {formError && <p className="op-evergreen-error">{formError}</p>}
        <button type="submit" disabled={busy || channels.length === 0}>
          {t('Create rule')}
        </button>
      </form>

      <div className="op-evergreen-rules">
        {rules.length === 0 && <p>No evergreen rules yet.</p>}
        {rules.map((rule) => {
          const preview = previews[rule.id];
          return (
            <article key={rule.id} className="op-evergreen-rule">
              <div className="op-between">
                <b>{rule.title}</b>
                <small>{rule.active ? 'Active' : 'Paused'}</small>
              </div>
              <p className="op-evergreen-note">
                {CADENCE_LABELS[rule.cadence]} · {rule.channels.join(', ')} ·{' '}
                {rule.maxRepeats} repeats · cooldown {rule.cooldownDays}d ·{' '}
                {rule.preferredHourLima}:00 Lima
              </p>
              <div className="op-evergreen-actions">
                <button type="button" onClick={() => void toggleActive(rule)}>
                  {rule.active ? 'Pause' : 'Activate'}
                </button>
                <button type="button" onClick={() => void simulate(rule)}>
                  Simulate schedule
                </button>
                <button type="button" onClick={() => void removeRule(rule)}>
                  Delete
                </button>
              </div>
              {previewError[rule.id] && (
                <p className="op-evergreen-error">{previewError[rule.id]}</p>
              )}
              {preview && (
                <div className="op-slot-list">
                  <p className="op-dry-badge">DRY-RUN ONLY · A3 required</p>
                  {preview.slots.map((slot) => (
                    <div key={slot.dedupKey} className="op-slot">
                      <b>
                        {slot.channel} · {slot.limaDate} {slot.limaTime} Lima
                        {slot.shiftedByWindow ? ' · adjusted' : ''}
                      </b>
                      <code>{slot.dedupKey}</code>
                      <small>{slot.isoUtc}</small>
                    </div>
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
