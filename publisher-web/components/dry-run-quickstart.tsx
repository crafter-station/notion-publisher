'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Database,
  Layers3,
  Rocket,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DEMO_CLEARED_EVENT,
  DEMO_SEEDED_EVENT,
  triggerDemoSeed,
  type DemoSeedResult,
} from './empty-state-card';

const DISMISSED_KEY = 'op_quickstart_dismissed_v1';
const COLLAPSED_KEY = 'op_quickstart_collapsed_v1';
const CHECKED_KEY = 'op_quickstart_checked_v1';
const STORAGE_CHANGE_EVENT = 'op:quickstart-storage';

type QuickstartStepId = 'seed' | 'adapt' | 'orchestrate' | 'audit';

type QuickstartPrefs = {
  dismissed: boolean;
  collapsed: boolean;
  checked: Partial<Record<QuickstartStepId, boolean>>;
};

const DEFAULT_PREFS: QuickstartPrefs = {
  dismissed: false,
  collapsed: false,
  checked: {},
};

const DEFAULT_SNAPSHOT = JSON.stringify(DEFAULT_PREFS);

function subscribePrefs(onStoreChange: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', onStoreChange);
  window.addEventListener(STORAGE_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener('storage', onStoreChange);
    window.removeEventListener(STORAGE_CHANGE_EVENT, onStoreChange);
  };
}

function readPrefsSnapshot(): string {
  if (typeof window === 'undefined') return DEFAULT_SNAPSHOT;
  try {
    const dismissed = window.localStorage.getItem(DISMISSED_KEY) === '1';
    const collapsed = window.localStorage.getItem(COLLAPSED_KEY) === '1';
    let checked: Partial<Record<QuickstartStepId, boolean>> = {};
    const raw = window.localStorage.getItem(CHECKED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<
        Record<QuickstartStepId, boolean>
      >;
      if (parsed && typeof parsed === 'object') checked = parsed;
    }
    return JSON.stringify({ dismissed, collapsed, checked });
  } catch {
    return DEFAULT_SNAPSHOT;
  }
}

function notifyPrefsChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(STORAGE_CHANGE_EVENT));
  }
}

type DryRunQuickstartProps = {
  hasDrafts: boolean;
  hasAdaptedDraft: boolean;
  onDemoLoaded?: (result: DemoSeedResult) => void;
};

export function DryRunQuickstart({
  hasDrafts,
  hasAdaptedDraft,
  onDemoLoaded,
}: DryRunQuickstartProps) {
  const prefsSnapshot = useSyncExternalStore(
    subscribePrefs,
    readPrefsSnapshot,
    () => DEFAULT_SNAPSHOT,
  );
  const prefs = JSON.parse(prefsSnapshot) as QuickstartPrefs;
  const [demoLoaded, setDemoLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const onSeeded = () => setDemoLoaded(true);
    const onCleared = () => setDemoLoaded(false);
    window.addEventListener(DEMO_SEEDED_EVENT, onSeeded);
    window.addEventListener(DEMO_CLEARED_EVENT, onCleared);
    return () => {
      window.removeEventListener(DEMO_SEEDED_EVENT, onSeeded);
      window.removeEventListener(DEMO_CLEARED_EVENT, onCleared);
    };
  }, []);

  function updateDismissed(next: boolean) {
    try {
      window.localStorage.setItem(DISMISSED_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors.
    }
    notifyPrefsChanged();
  }

  function updateCollapsed(next: boolean) {
    try {
      window.localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors.
    }
    notifyPrefsChanged();
  }

  function toggleStep(stepId: QuickstartStepId) {
    const next = { ...prefs.checked, [stepId]: !prefs.checked[stepId] };
    try {
      window.localStorage.setItem(CHECKED_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors.
    }
    notifyPrefsChanged();
  }

  async function handleLoadDemo() {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await triggerDemoSeed();
      setDemoLoaded(true);
      setNotice(
        result.alreadySeeded
          ? `${result.demoTag} Demo campaign already present in local D1 (0 external calls).`
          : `${result.demoTag} Seeded 6-channel campaign, Lima schedule slots, snippet, preset & pending A3.`,
      );
      onDemoLoaded?.(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load dry-run demo.',
      );
    } finally {
      setBusy(false);
    }
  }

  const steps: {
    id: QuickstartStepId;
    num: string;
    title: string;
    detail: string;
    done: boolean;
    href?: string;
    hrefLabel?: string;
  }[] = [
    {
      id: 'seed',
      num: '01',
      title: 'Load Demo or Import from Notion',
      detail:
        'Seed a local 6-channel dry-run campaign or preview read-only Notion records.',
      done: Boolean(prefs.checked.seed || demoLoaded || hasDrafts),
      href: '/sources',
      hrefLabel: 'Open /sources',
    },
    {
      id: 'adapt',
      num: '02',
      title: 'Adapt Copy & Media Preflight',
      detail:
        'Customize per-channel copy (X and Threads stay separate) and verify media limits.',
      done: Boolean(prefs.checked.adapt || hasAdaptedDraft),
    },
    {
      id: 'orchestrate',
      num: '03',
      title: 'Dry-Run Orchestrate & Inspect Queue',
      detail:
        'Simulate staggered America/Lima dispatch slots and review payloads in the queue.',
      done: Boolean(prefs.checked.orchestrate || demoLoaded),
      href: '/queue',
      hrefLabel: 'Inspect /queue',
    },
    {
      id: 'audit',
      num: '04',
      title: 'Verify Safety Audit',
      detail:
        'Confirm global live gate is OFF, zero secrets leak, and Notion invariants hold.',
      done: Boolean(prefs.checked.audit),
      href: '/settings#safety-audit',
      hrefLabel: 'Verify /settings',
    },
  ];

  const completedCount = steps.filter((step) => step.done).length;

  if (prefs.dismissed) {
    return (
      <div className="op-quickstart-restore" data-quickstart-dismissed="true">
        <button
          type="button"
          className="op-quickstart-restore-btn"
          onClick={() => updateDismissed(false)}
        >
          <Rocket size={13} aria-hidden="true" />
          Show Dry-Run Quickstart ({completedCount}/4)
        </button>
      </div>
    );
  }

  return (
    <section
      className="op-quickstart"
      data-quickstart-banner="true"
      aria-label="Dry-Run Quickstart checklist"
    >
      <div className="op-quickstart-head">
        <div className="op-quickstart-title">
          <span className="op-quickstart-badge">
            <ShieldCheck size={13} aria-hidden="true" />
            Dry-Run Quickstart · {completedCount}/4
          </span>
          <h2>Guided local workflow (zero external posts)</h2>
        </div>

        <div className="op-quickstart-controls">
          <button
            type="button"
            className="op-quickstart-demo-btn"
            data-quickstart-load-demo="true"
            disabled={busy}
            onClick={() => void handleLoadDemo()}
          >
            <Sparkles size={13} aria-hidden="true" />
            {busy ? 'Loading…' : 'Load Dry-Run Demo Campaign'}
          </button>
          <button
            type="button"
            className="op-quickstart-icon-btn"
            aria-expanded={!prefs.collapsed}
            aria-label={
              prefs.collapsed
                ? 'Expand Dry-Run Quickstart'
                : 'Collapse Dry-Run Quickstart'
            }
            onClick={() => updateCollapsed(!prefs.collapsed)}
          >
            {prefs.collapsed ? (
              <ChevronDown size={15} aria-hidden="true" />
            ) : (
              <ChevronUp size={15} aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            className="op-quickstart-icon-btn"
            aria-label="Dismiss Dry-Run Quickstart"
            onClick={() => updateDismissed(true)}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      {!prefs.collapsed && (
        <>
          <ol className="op-quickstart-steps">
            {steps.map((step) => (
              <li
                key={step.id}
                className={step.done ? 'done' : undefined}
                data-quickstart-step={step.id}
              >
                <button
                  type="button"
                  className="op-quickstart-check"
                  aria-pressed={step.done}
                  aria-label={`Toggle step ${step.num}: ${step.title}`}
                  onClick={() => toggleStep(step.id)}
                >
                  {step.done ? (
                    <CheckCircle2 size={16} aria-hidden="true" />
                  ) : (
                    <Circle size={16} aria-hidden="true" />
                  )}
                </button>
                <div className="op-quickstart-step-body">
                  <div className="op-quickstart-step-head">
                    <span className="op-quickstart-num">{step.num}</span>
                    <strong>{step.title}</strong>
                  </div>
                  <p>{step.detail}</p>
                  {step.href && step.hrefLabel && (
                    <Link href={step.href} className="op-quickstart-link">
                      {step.id === 'seed' && (
                        <Database size={12} aria-hidden="true" />
                      )}
                      {step.id === 'orchestrate' && (
                        <Layers3 size={12} aria-hidden="true" />
                      )}
                      {step.id === 'audit' && (
                        <ShieldCheck size={12} aria-hidden="true" />
                      )}
                      {step.hrefLabel}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ol>

          {notice && (
            <output className="op-quickstart-notice">{notice}</output>
          )}
          {error && (
            <p role="alert" className="op-quickstart-error">
              {error}
            </p>
          )}
        </>
      )}
    </section>
  );
}
