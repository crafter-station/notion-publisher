'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Plug } from 'lucide-react';
import { useEffect, useState } from 'react';
import { connectedAccountCount } from '../lib/connect-status';
import { useTranslations } from '../lib/i18n';
import type { ProviderInstance } from '../lib/provider-instances';

export function ConnectAppsRail() {
  const t = useTranslations();
  const path = usePathname();
  const [count, setCount] = useState(0);
  const active = path === '/providers' || path.startsWith('/providers/');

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

  return (
    <aside className="op-rail" data-connect-apps-rail="true">
      <div className="op-rail-spacer" />
      <Link
        href="/providers"
        className={'op-connect-apps' + (active ? ' is-active' : '')}
        data-connect-apps="true"
        aria-current={active ? 'page' : undefined}
      >
        <Plug size={16} aria-hidden="true" />
        <span>
          <strong>{t('Connect apps')}</strong>
          <small data-connect-apps-count={count}>{count} connected</small>
        </span>
      </Link>
    </aside>
  );
}
