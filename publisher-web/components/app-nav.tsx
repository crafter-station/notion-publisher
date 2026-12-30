'use client';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  CalendarDays,
  Command,
  Moon,
  Sun,
  Images,
  Layers3,
  PenLine,
  Plug,
  Database,
  ClipboardCheck,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { QuickJumpPalette } from './quick-jump-palette';

const pages = [
  ['/', 'Editor', PenLine],
  ['/queue', 'Cola', Layers3],
  ['/calendar', 'Calendario', CalendarDays],
  ['/media', 'Medios', Images],
  ['/connectors', 'Conectores', Plug],
  ['/analytics', 'Analítica', BarChart3],
  ['/sources', 'Fuentes', Database],
  ['/reviews', 'Revisiones y A3', ClipboardCheck],
  ['/settings', 'Ajustes', Settings],
] as const;

function toggleTheme() {
  const root = document.documentElement;
  const theme = root.dataset.theme === 'light' ? 'dark' : 'light';
  root.dataset.theme = theme;
  root.classList.toggle('dark', theme === 'dark');
  try {
    localStorage.setItem('op-theme', theme);
  } catch {
    // The theme still works when storage is unavailable.
  }
}

export function AppNav() {
  const path = usePathname();
  const [paletteOpen, setPaletteOpen] = useState(false);

  return (
    <>
      <header className="op-nav">
        <div className="op-brand">
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M22 19.2727C22 20.779 20.779 22 19.2727 22H14.7273C13.221 22 12 20.779 12 19.2727V12H19.2727C20.779 12 22 13.221 22 14.7273V19.2727Z"
              fill="#68C4FF"
            />
            <path
              d="M20 2C21.1046 2 22 2.89543 22 4V7C22 8.10457 21.1046 9 20 9H17C15.8954 9 15 8.10457 15 7V4C15 2.89543 15.8954 2 17 2H20Z"
              fill="#0C79D8"
            />
            <path
              d="M7 15C8.10457 15 9 15.8954 9 17V20C9 21.1046 8.10457 22 7 22H4C2.89543 22 2 21.1046 2 20V17C2 15.8954 2.89543 15 4 15H7Z"
              fill="#0C79D8"
            />
            <path
              d="M12 12H4.72727C3.22104 12 2 10.779 2 9.27273V4.72727C2 3.22104 3.22104 2 4.72727 2H9.27273C10.779 2 12 3.22104 12 4.72727V12Z"
              fill="#2E9EFF"
            />
          </svg>
          Open Publisher
        </div>
        <nav aria-label="Secciones">
          {pages.map(([href, label, Icon]) => (
            <Link
              key={href}
              href={href}
              aria-current={path === href ? 'page' : undefined}
              ref={(node) => {
                const nav = node?.parentElement;
                if (!node || !nav || path !== href) return;
                if (
                  node.offsetLeft < nav.scrollLeft ||
                  node.offsetLeft + node.offsetWidth >
                    nav.scrollLeft + nav.clientWidth
                )
                  nav.scrollLeft = node.offsetLeft;
              }}
            >
              <Icon size={15} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="op-nav-actions">
          <button
            type="button"
            aria-label="Cambiar tema claro/oscuro"
            className="op-theme"
            onClick={toggleTheme}
          >
            <Sun size={16} aria-hidden="true" />
            <Moon size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="op-quick-jump-btn"
            data-quick-jump-trigger="true"
            aria-label="Open Quick Jump palette (Ctrl+K or ?)"
            aria-haspopup="dialog"
            aria-expanded={paletteOpen}
            onClick={() => setPaletteOpen(true)}
          >
            <Command size={13} aria-hidden="true" />
            <span className="op-quick-jump-btn-label">Quick Jump</span>
            <kbd>⌘K</kbd>
          </button>
          <span className="op-safe" title="Dry-Run: activo (sin envios reales)">
            <ShieldCheck size={15} aria-hidden="true" />
            <span>Dry-Run<span>: activo (sin envios reales)</span></span>
          </span>
        </div>
      </header>
      <QuickJumpPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </>
  );
}
