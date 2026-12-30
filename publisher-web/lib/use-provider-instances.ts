'use client';
import { useEffect, useState } from 'react';
import type { ProviderInstance } from './provider-instances';

// Loads provider accounts for route labels. Refreshes when the accounts panel changes them.
export function useProviderInstances() {
  const [instances, setInstances] = useState<ProviderInstance[]>([]);
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetch('/api/v1/provider-instances')
        .then((res) => (res.ok ? (res.json() as Promise<{ instances?: ProviderInstance[] }>) : { instances: [] }))
        .then((data) => {
          if (!cancelled) setInstances(data.instances ?? []);
        })
        .catch(() => undefined);
    void load();
    window.addEventListener('focus', load);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', load);
    };
  }, []);
  return instances;
}
