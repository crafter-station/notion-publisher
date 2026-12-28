'use client';
import { usePathname } from 'next/navigation';
import {
  CalendarDays,
  Layers3,
  PenLine,
  Plug,
  Database,
  ClipboardCheck,
  Settings,
  ShieldCheck,
} from 'lucide-react';
const pages = [
  ['/', 'Editor', PenLine],
  ['/queue', 'Cola', Layers3],
  ['/calendar', 'Calendario', CalendarDays],
  ['/connectors', 'Conectores', Plug],
  ['/sources', 'Fuentes', Database],
  ['/reviews', 'Revisiones y A3', ClipboardCheck],
  ['/settings', 'Ajustes', Settings],
] as const;
export function AppNav() {
  const path = usePathname();
  return (
    <header className="op-nav">
      <div className="op-brand">
        <img src="/favicon.svg" width="26" height="26" alt="" />
        Open Publisher
      </div>
      <nav aria-label="Secciones">
        {pages.map(([href, label, Icon]) => (
          <a
            key={href}
            href={href}
            aria-current={path === href ? 'page' : undefined}
            ref={(node) => {
              if (node && path === href && node.parentElement)
                node.parentElement.scrollLeft = node.offsetLeft - 40;
            }}
          >
            <Icon size={15} />
            {label}
          </a>
        ))}
      </nav>
      <span className="op-safe">
        <ShieldCheck size={15} />
        Dry-Run: activo (sin envios reales)
      </span>
    </header>
  );
}
