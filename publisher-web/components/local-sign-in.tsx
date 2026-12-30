'use client';

import { usePathname } from 'next/navigation';
import { LogIn } from 'lucide-react';

export const SIGN_IN_REQUIRED = 'Inicia sesión para continuar.';

export function LocalSignIn() {
  const path = usePathname();
  return (
    <output className="op-local-sign-in">
      {SIGN_IN_REQUIRED}
      <a
        className="op-button"
        href={`/signin-with-chatgpt?return_to=${encodeURIComponent(path)}`}
        target="_top"
      >
        <LogIn size={14} aria-hidden="true" />
        Iniciar sesión local
      </a>
    </output>
  );
}
