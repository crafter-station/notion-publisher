'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Plug } from 'lucide-react';
import { useEffect, useState } from 'react';
import { connectedAccountCount } from '../lib/connect-status';
import { useTranslations } from '../lib/i18n';
import type { ProviderInstance } from '../lib/provider-instances';

function useConnectedCount() {
  const path = usePathname();
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetch('/api/v1/provider-instances')
        .then((res) => (res.ok ? (res.json() as Promise<{ instances?: ProviderInstance[] }>) : { instances: [] }))
        .then((data) => {
          if (!cancelled) setCount(connectedAccountCount(data.instances ?? []));
        })
        .catch(() => undefined);
    void load();
    const timer = window.setInterval(load, 2500);
    window.addEventListener('focus', load);
    window.addEventListener('op-provider-accounts', load);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', load);
      window.removeEventListener('op-provider-accounts', load);
    };
  }, [path]);

  return count;
}

export function ConnectAppsLink({ compact = false }: { compact?: boolean }) {
  const t = useTranslations();
  const path = usePathname();
  const count = useConnectedCount();
  const active = path === '/connectors' || path.startsWith('/providers');

  return (
    <Link
      href="/connectors"
      className={
        'op-connect-apps' +
        (compact ? ' is-compact' : '') +
        (active ? ' is-active' : '')
      }
      data-connect-apps="true"
      data-connect-apps-count={count}
      data-connect-apps-compact={compact ? 'true' : undefined}
      aria-current={active ? 'page' : undefined}
      aria-label={compact ? t('Connect apps') + ', ' + count + ' connected' : undefined}
    >
      <Plug size={16} aria-hidden="true" />
      {compact ? null : (
        <span>
          <strong>{t('Connect apps')}</strong>
          <small>{count} connected</small>
        </span>
      )}
    </Link>
  );
}
