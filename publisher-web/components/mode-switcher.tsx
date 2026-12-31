'use client';
import { useEffect, useId } from 'react';
import { useTranslations } from '../lib/i18n';
import Link from 'next/link';
import {
  Feather,
  CalendarDays,
  ChartNoAxesColumn,
  ChevronDown,
  Check,
  Settings2,
  Share2,
  Sparkles,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from './ui/dropdown-menu';
export type PublisherMode = 'write' | 'plan' | 'analyze';
export const modes = [
  { id: 'write', label: 'Write', Icon: Feather },
  { id: 'plan', label: 'Plan', Icon: CalendarDays },
  { id: 'analyze', label: 'Analyze', Icon: ChartNoAxesColumn },
] as const;
export function ModeSwitcher({
  mode,
  onChange,
  canNavigate,
}: {
  mode: PublisherMode;
  onChange: (mode: PublisherMode) => void;
  canNavigate: () => boolean;
}) {
  const t = useTranslations();
  const current = modes.find((item) => item.id === mode)!;
  const shortcutId = useId();
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!event.ctrlKey || !event.shiftKey || event.metaKey || event.altKey) return;
      const target = event.code === 'Digit2' ? 'plan' : event.code === 'Digit3' ? 'analyze' : null;
      if (!target) return;
      const first = document.querySelector<HTMLElement>('[data-mode-shortcuts]');
      if (first?.dataset.modeShortcuts !== shortcutId) return;
      event.preventDefault();
      if (!event.repeat && mode !== target) onChange(target);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, onChange, canNavigate, shortcutId]);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="mode-trigger"
        data-mode-shortcuts={shortcutId}
        aria-label={'Mode: ' + t(current.label)}
      >
        <current.Icon size={22} aria-hidden="true" />
        <span>{t(current.label)}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="mode-menu">
        {modes.map(({ id, label, Icon }) => (
          <DropdownMenuItem
            key={id}
            onClick={() => onChange(id)}
            className="mode-menu-item"
          >
            <Icon aria-hidden="true" />
            <span>{t(label)}</span>
            {id !== 'write' && <small className="mode-shortcut">{id === 'plan' ? 'Ctrl ⇧ 2' : 'Ctrl ⇧ 3'}</small>}
            {mode === id && (
              <Check className="mode-check" aria-label="Active mode" />
            )}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="mode-menu-item"
          render={
            <Link
              href="/settings"
              onClick={(event) => {
                if (!canNavigate()) event.preventDefault();
              }}
            />
          }
        >
          <Settings2 aria-hidden="true" />
          {t('Settings')}
        </DropdownMenuItem>
        <DropdownMenuItem
          className="mode-menu-item"
          data-mode-link="channels"
          render={
            <Link
              href="/connectors"
              onClick={(event) => {
                if (!canNavigate()) event.preventDefault();
              }}
            />
          }
        >
          <Share2 aria-hidden="true" data-mode-icon="channels" />
          Channels and integrations
        </DropdownMenuItem>
        <DropdownMenuItem
          className="mode-menu-item"
          data-mode-link="agents"
          render={
            <Link
              href="/agents"
              onClick={(event) => {
                if (!canNavigate()) event.preventDefault();
              }}
            />
          }
        >
          <Sparkles aria-hidden="true" data-mode-icon="agents" />
          Agents & Integrations
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
