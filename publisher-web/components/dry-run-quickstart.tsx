'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ArrowUpRight,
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
          ? `${result.demoTag} La campaña de prueba ya está cargada.`
          : `${result.demoTag} Campaña de prueba cargada con seis canales, horarios de Lima y una aprobación A3 pendiente.`,
      );
      onDemoLoaded?.(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo cargar la campaña de prueba.',
      );
    } finally {
      setBusy(false);
    }
  }

  const steps: {
    id: QuickstartStepId;
    num: string;
    label: string;
    title: string;
    detail: string;
    done: boolean;
    href?: string;
    hrefLabel?: string;
  }[] = [
    {
      id: 'seed',
      label: 'Importar',
      num: '01',
      title: 'Carga un ejemplo o importa desde Notion',
      detail:
        'Prueba una campaña local de seis canales o consulta registros de Notion.',
      done: Boolean(prefs.checked.seed || demoLoaded || hasDrafts),
      href: '/sources',
      hrefLabel: 'Ver fuentes',
    },
    {
      id: 'adapt',
      label: 'Adaptar texto',
      num: '02',
      title: 'Adapta el texto y revisa los archivos',
      detail:
        'Ajusta el texto por canal y revisa los límites de cada archivo. X y Threads se mantienen separados.',
      done: Boolean(prefs.checked.adapt || hasAdaptedDraft),
    },
    {
      id: 'orchestrate',
      label: 'Simular',
      num: '03',
      title: 'Simula los envíos y revisa la cola',
      detail:
        'Prueba horarios escalonados de Lima y revisa cada envío en la cola.',
      done: Boolean(prefs.checked.orchestrate || demoLoaded),
      href: '/queue',
      hrefLabel: 'Ver cola',
    },
    {
      id: 'audit',
      label: 'Seguridad',
      num: '04',
      title: 'Revisa la seguridad',
      detail:
        'Comprueba que los envíos reales estén desactivados, las credenciales ocultas y Notion protegido.',
      done: Boolean(prefs.checked.audit),
      href: '/settings#safety-audit',
      hrefLabel: 'Ver ajustes',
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
          Mostrar guía de simulación ({completedCount}/4)
        </button>
      </div>
    );
  }

  return (
    <section
      className="op-quickstart"
      data-quickstart-banner="true"
      aria-label="Pasos de la simulación"
    >
      <span className="op-quickstart-badge">
        <ShieldCheck size={14} aria-hidden="true" />
        Guía de simulación · {completedCount}/4
      </span>
      <ol className="op-quickstart-steps" hidden={prefs.collapsed}>
        {steps.map((step) => (
          <li
            key={step.id}
            className={step.done ? 'done' : undefined}
            data-quickstart-step={step.id}
            title={step.detail}
          >
            <button
              type="button"
              className="op-quickstart-check"
              aria-pressed={step.done}
              aria-label={`Marcar o desmarcar el paso ${step.num}: ${step.title}`}
              onClick={() => toggleStep(step.id)}
            >
              {step.done ? (
                <CheckCircle2 size={16} aria-hidden="true" />
              ) : (
                <Circle size={16} aria-hidden="true" />
              )}
              {step.label}
            </button>
            {step.href && (
              <Link
                href={step.href}
                aria-label={step.hrefLabel}
                title={step.hrefLabel}
              >
                <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
            )}
          </li>
        ))}
      </ol>
      <div className="op-quickstart-controls">
        <button
          type="button"
          className="op-quickstart-demo-btn"
          data-quickstart-load-demo="true"
          disabled={busy}
          onClick={() => void handleLoadDemo()}
        >
          <Sparkles size={13} aria-hidden="true" />
          {busy ? 'Cargando…' : 'Cargar campaña de prueba'}
        </button>
        <button
          type="button"
          className="op-quickstart-icon-btn"
          aria-expanded={!prefs.collapsed}
          aria-label={
            prefs.collapsed
              ? 'Ampliar guía de simulación'
              : 'Contraer guía de simulación'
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
          aria-label="Ocultar guía de simulación"
          onClick={() => updateDismissed(true)}
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>
      {notice && <output className="op-quickstart-notice">{notice}</output>}
      {error && (
        <p role="alert" className="op-quickstart-error">
          {error}
        </p>
      )}
    </section>
  );
}
