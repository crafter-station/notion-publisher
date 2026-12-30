'use client';

import { useEffect } from 'react';
import { useTranslations } from '../lib/i18n';
import { usePathname } from 'next/navigation';
import { LogIn } from 'lucide-react';

export const SIGN_IN_REQUIRED = 'Sign in to continue.';

export function LocalSession() {
  useEffect(() => {
    const { hostname } = window.location;
    if (hostname !== 'localhost' && hostname !== '127.0.0.1') return;

    async function bootstrap() {
      const session = await fetch('/api/v1/session', { credentials: 'include' });
      await session.text().catch(() => '');
      if (session.status !== 401 || sessionStorage.getItem('op-local-auth-tried')) return;
      sessionStorage.setItem('op-local-auth-tried', '1');
      const returnTo = window.location.pathname + window.location.search;
      const result = await fetch('/signin-with-chatgpt?return_to=' + encodeURIComponent(returnTo), {
        credentials: 'include',
      });
      await result.text().catch(() => '');
      if (result.ok) window.location.reload();
    }

    void bootstrap().catch(() => {
      // Leave the manual sign-in link available if storage or the stub fails.
    });
  }, []);
  return null;
}

export function LocalSignIn() {
  const t = useTranslations();
  const path = usePathname();
  return (
    <output className="op-local-sign-in">
      {t(SIGN_IN_REQUIRED)}
      <a
        className="op-button"
        href={`/signin-with-chatgpt?return_to=${encodeURIComponent(path)}`}
        target="_top"
      >
        <LogIn size={14} aria-hidden="true" />
        {t('Enter local studio')}
      </a>
    </output>
  );
}
