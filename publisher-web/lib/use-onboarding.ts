'use client';

import { useSyncExternalStore } from 'react';
import type { AgentCliId } from './agent-cli-catalog';
import type { OnboardingStatusPayload } from './onboarding';
import { abortWithReason, isCancelledError } from './abort';

export const ONBOARDING_CHANGED_EVENT = 'open-publisher:onboarding-changed';
export const PROVIDER_INSTANCES_CHANGED_EVENT = 'open-publisher:provider-instances-changed';

type StoreState = {
  status: OnboardingStatusPayload | null;
  loaded: boolean;
  unauthorized: boolean;
  error: string;
};

const initial: StoreState = {
  status: null,
  loaded: false,
  unauthorized: false,
  error: '',
};

let state: StoreState = initial;
let sequence = 0;
let inFlight: Promise<OnboardingStatusPayload | null> | null = null;
let currentAbort: AbortController | null = null;
const listeners = new Set<() => void>();

function emit(next: Partial<StoreState>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

export async function refreshOnboardingStatus(force = false): Promise<OnboardingStatusPayload | null> {
  if (inFlight) return inFlight;
  abortWithReason(currentAbort, 'superseded');
  const abort = new AbortController();
  currentAbort = abort;
  const seq = ++sequence;
  const promise = (async () => {
    try {
      const response = await fetch('/api/v1/onboarding', { cache: 'no-store', signal: abort.signal });
      if (seq !== sequence) return state.status;
      if (response.status === 401) {
        emit({ unauthorized: true, loaded: false, error: '' });
        return null;
      }
      const data = (await response.json()) as OnboardingStatusPayload & {
        error?: { message?: string };
      };
      if (!response.ok) {
        throw new Error(data.error?.message || 'Could not load onboarding status.');
      }
      emit({ status: data, loaded: true, unauthorized: false, error: '' });
      return data;
    } catch (err) {
      if (isCancelledError(err, abort.signal)) return null;
      if (seq === sequence) {
        emit({
          loaded: true,
          error: err instanceof Error ? err.message : 'Could not load onboarding status.',
        });
      }
      return null;
    } finally {
      if (seq === sequence) {
        inFlight = null;
        if (currentAbort === abort) currentAbort = null;
      }
    }
  })();
  inFlight = promise;
  return promise;
}

export async function saveOnboardingAction(patch: {
  action?: 'complete' | 'skip' | 'reset';
  chosenAgent?: AgentCliId | null;
}): Promise<OnboardingStatusPayload> {
  const response = await fetch('/api/v1/onboarding', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = (await response.json()) as OnboardingStatusPayload & {
    error?: { message?: string };
  };
  if (!response.ok) {
    throw new Error(data.error?.message || 'Could not update onboarding state.');
  }
  sequence++;
  emit({ status: data, loaded: true, unauthorized: false, error: '' });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(ONBOARDING_CHANGED_EVENT));
  }
  return data;
}

let users = 0;

function onExternalChange() {
  void refreshOnboardingStatus(true).catch(() => undefined);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  users++;
  if (users === 1 && typeof window !== 'undefined') {
    window.addEventListener(ONBOARDING_CHANGED_EVENT, onExternalChange);
    window.addEventListener(PROVIDER_INSTANCES_CHANGED_EVENT, onExternalChange);
  }
  return () => {
    listeners.delete(listener);
    users--;
    if (users === 0) {
      if (typeof window !== 'undefined') {
        window.removeEventListener(ONBOARDING_CHANGED_EVENT, onExternalChange);
        window.removeEventListener(PROVIDER_INSTANCES_CHANGED_EVENT, onExternalChange);
      }
      abortWithReason(currentAbort, 'unmount');
      currentAbort = null;
    }
  };
}

export function useOnboardingStatus() {
  return useSyncExternalStore(subscribe, () => state, () => initial);
}
