'use client';
import { LocaleContext, useTranslations, type Locale } from '../lib/i18n';
import { LocalSession } from './local-sign-in';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  Command,
  Moon,
  Sun,
  Images,
  Layers3,
  PenLine,
  Share2,
  Sparkles,
  Database,
  ClipboardCheck,
  Settings,
} from 'lucide-react';
import { QuickJumpPalette } from './quick-jump-palette';
import { OnboardingGate } from './onboarding-gate';
import { toggleAppTheme } from '../lib/theme';

const primaryPages = [
  ['/', 'Composer', PenLine],
  ['/queue', 'Queue', Layers3],
  ['/calendar', 'Calendar', CalendarDays],
  ['/analytics', 'Analytics', BarChart3],
] as const;

const secondaryPages = [
  ['/media', 'Media', Images],
  ['/connectors', 'Connectors', Share2],
  ['/agents', 'Agents', Sparkles],
  ['/sources', 'Sources', Database],
  ['/reviews', 'Reviews', ClipboardCheck],
  ['/settings', 'Settings', Settings],
] as const;

const localeListeners = new Set<() => void>();
let memoryLocale: Locale | null = null;
function subscribeLocale(listener: () => void) {
  localeListeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    localeListeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}
function getLocaleSnapshot(): Locale {
  if (memoryLocale) return memoryLocale;
  try {
    return localStorage.getItem('op-locale') === 'es' ? 'es' : 'en';
  } catch {
    return 'en';
  }
}
function getServerLocaleSnapshot(): Locale {
  return 'en';
}

export function StudioShell({ children }: { children: React.ReactNode }) {
  const locale = useSyncExternalStore(
    subscribeLocale,
    getLocaleSnapshot,
    getServerLocaleSnapshot,
  );

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  function changeLocale(next: Locale) {
    memoryLocale = next;
    try {
      localStorage.setItem('op-locale', next);
    } catch {
      // Keep the current selection in memory.
    }
    for (const listener of localeListeners) listener();
  }

  return (
    <LocaleContext value={locale}>
      <div className="op-app">
        <div className="op-app-body">
          <LocalSession />
          <OnboardingGate />
          <AppNav locale={locale} onLocaleChange={changeLocale} />
          {children}
        </div>
      </div>
    </LocaleContext>
  );
}

function AppNav({
  locale,
  onLocaleChange,
}: {
  locale: Locale;
  onLocaleChange: (next: Locale) => void;
}) {
  const t = useTranslations();
  const path = usePathname();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [moreOpenPath, setMoreOpenPath] = useState<string | null>(null);
  const moreOpen = moreOpenPath === path;
  const [morePos, setMorePos] = useState<{ top: number; left: number } | null>(null);
  const moreRef = useRef<HTMLDivElement | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  const activeSecondary = secondaryPages.find(([href]) =>
    href === '/connectors'
      ? path === '/connectors' || path.startsWith('/providers')
      : path === href || path.startsWith(href + '/'),
  );

  const updateMorePos = useCallback(() => {
    const btn = moreBtnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = moreMenuRef.current?.offsetWidth || 224;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8));
    setMorePos({ top: Math.round(rect.bottom + 6), left: Math.round(left) });
  }, []);

  useLayoutEffect(() => {
    if (!moreOpen) return;
    const frame = window.requestAnimationFrame(updateMorePos);
    window.addEventListener('resize', updateMorePos);
    window.addEventListener('scroll', updateMorePos, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', updateMorePos);
      window.removeEventListener('scroll', updateMorePos, true);
    };
  }, [moreOpen, updateMorePos]);

  useEffect(() => {
    if (!moreOpen) return;
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node | null;
      if (
        target &&
        !moreRef.current?.contains(target) &&
        !moreMenuRef.current?.contains(target)
      ) {
        setMoreOpenPath(null);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMoreOpenPath(null);
        moreBtnRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [moreOpen]);

  return (
    <>
      <a href="#main-content" className="op-skip-link" data-skip-link="true">
        {t('Skip to main content')}
      </a>
      <header className="op-nav">
        <Link href="/" className="op-brand">
          <svg
            width="22"
            height="22"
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
          <span>Open Publisher</span>
        </Link>
        <nav aria-label={t('Sections')}>
          <div className="op-nav-links">
            {primaryPages.map(([href, label, Icon]) => (
              <Link
                key={href}
                href={href}
                aria-current={path === href ? 'page' : undefined}
              >
                <Icon size={15} aria-hidden="true" />
                {t(label)}
              </Link>
            ))}
          </div>
          <div className="op-nav-more" ref={moreRef} data-nav-more="true">
            <button
              ref={moreBtnRef}
              type="button"
              className={
                'op-nav-more-btn' + (activeSecondary ? ' is-active' : '')
              }
              aria-expanded={moreOpen}
              aria-haspopup="menu"
              onClick={() => {
                if (!moreOpen) updateMorePos();
                setMoreOpenPath(moreOpen ? null : path);
              }}
            >
              <span>{activeSecondary ? t(activeSecondary[1]) : 'More'}</span>
              <ChevronDown size={13} aria-hidden="true" />
            </button>
          </div>
        </nav>
        <div className="op-nav-actions">
          <button
            type="button"
            aria-label={t('Toggle theme')}
            className="op-theme"
            onClick={toggleAppTheme}
          >
            <Sun size={15} aria-hidden="true" />
            <Moon size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="op-quick-jump-btn"
            data-quick-jump-trigger="true"
            aria-label={t('Quick Jump')}
            aria-haspopup="dialog"
            aria-expanded={paletteOpen}
            onClick={() => setPaletteOpen(true)}
          >
            <Command size={13} aria-hidden="true" />
            <kbd>⌘K</kbd>
          </button>
        </div>
      </header>
      {moreOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={moreMenuRef}
            className="op-nav-more-menu"
            role="menu"
            data-nav-more-menu="true"
            style={
              morePos
                ? { top: morePos.top, left: morePos.left }
                : { top: 54, right: 16 }
            }
          >
            {secondaryPages.map(([href, label, Icon]) => (
              <Link
                key={href}
                href={href}
                role="menuitem"
                aria-current={path === href ? 'page' : undefined}
                onClick={() => setMoreOpenPath(null)}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{t(label)}</span>
              </Link>
            ))}
            <hr className="op-nav-more-divider" />
            <div className="op-nav-more-locale" aria-label={t('Language')}>
              <span>{t('Language')}</span>
              <div className="op-locale">
                <button
                  type="button"
                  lang="en"
                  aria-pressed={locale === 'en'}
                  onClick={() => onLocaleChange('en')}
                >
                  EN
                </button>
                <span aria-hidden="true">/</span>
                <button
                  type="button"
                  lang="es"
                  aria-pressed={locale === 'es'}
                  onClick={() => onLocaleChange('es')}
                >
                  ES
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      <QuickJumpPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </>
  );
}
