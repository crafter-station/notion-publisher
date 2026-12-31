'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronsUpDown, Layers3, Plus } from 'lucide-react';
import Link from 'next/link';
import {
  UNASSIGNED_BRAND,
  refreshBrandLibrary,
  useBrandLibrary,
  type LibraryBrand,
} from '../lib/active-brand';
import { ONBOARDING_CHANGED_EVENT } from '../lib/use-onboarding';

function Avatar({ brand }: { brand?: LibraryBrand }) {
  if (!brand) return <span className="bs-avatar" aria-hidden="true"><Layers3 size={14} /></span>;
  const logo = brand.logo && (brand.logo.startsWith('https://') || (brand.logo.startsWith('/') && !brand.logo.startsWith('//'))) ? brand.logo : '';
  const text = brand.name === 'TheVeller' ? 'TV' : brand.name === 'DistilledBrew' ? 'DB'
    : brand.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <span className="bs-avatar" aria-hidden="true">
      {logo ? <span className="bs-logo" style={{ backgroundImage: "url(" + JSON.stringify(logo) + ")" }} /> : text}
    </span>
  );
}

export function BrandSwitcher({
  onChange, compact = false, shortcut = false,
}: {
  onChange: (id: string) => void;
  compact?: boolean;
  shortcut?: boolean;
}) {
  const { active, brands, error } = useBrandLibrary();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newHandle, setNewHandle] = useState('');
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const id = useId();
  const brand = brands.find((b) => b.id === active);

  function closeMenu() {
    setOpen(false);
    setCreating(false);
    setCreateError('');
  }

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) closeMenu();
    };
    document.addEventListener('pointerdown', outside);
    const target = root.current?.querySelector<HTMLButtonElement>('[role="menuitemradio"][aria-checked="true"]')
      ?? root.current?.querySelector<HTMLButtonElement>('[role="menuitemradio"]');
    target?.focus();
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  useEffect(() => {
    if (creating) {
      nameInput.current?.focus();
    }
  }, [creating]);

  useEffect(() => {
    if (!shortcut) return;
    const key = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && !e.metaKey && !e.ctrlKey && e.code === 'KeyB') {
        if (!trigger.current?.offsetParent) return;
        e.preventDefault();
        setOpen((v) => {
          if (v) {
            setCreating(false);
            setCreateError('');
          }
          return !v;
        });
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [shortcut]);

  const options = [
    ...brands.map((b) => ({ id: b.id, name: b.name, handle: b.handle, brand: b as LibraryBrand | undefined })),
    { id: '', name: 'All brands', handle: '', brand: undefined },
    { id: UNASSIGNED_BRAND, name: 'Unassigned drafts', handle: '', brand: undefined },
  ];

  async function handleCreateBrand(e: { preventDefault(): void }) {
    e.preventDefault();
    const trimmedName = newName.trim();
    if (!trimmedName || createBusy) {
      if (!trimmedName) setCreateError('Brand name is required.');
      return;
    }
    setCreateBusy(true);
    setCreateError('');
    try {
      const response = await fetch('/api/v1/brands', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          handle: newHandle.trim(),
        }),
      });
      const data = (await response.json()) as {
        createdId?: string;
        error?: { message?: string };
      };
      if (!response.ok) {
        setCreateError(data.error?.message ?? 'Could not create brand.');
        return;
      }
      await refreshBrandLibrary(true);
      window.dispatchEvent(new Event(ONBOARDING_CHANGED_EVENT));
      setNewName('');
      setNewHandle('');
      closeMenu();
      trigger.current?.focus();
      if (data.createdId) {
        onChange(data.createdId);
      }
    } catch {
      setCreateError('Could not create brand.');
    } finally {
      setCreateBusy(false);
    }
  }

  const handleKey = (e: React.KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    const inInput = Boolean(target?.closest('input, textarea, select'));
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      if (creating) {
        setCreating(false);
        setCreateError('');
        return;
      }
      closeMenu();
      trigger.current?.focus();
      return;
    }
    if (inInput) return;
    if (open && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const items = Array.from(root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? []);
      const at = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1
        : (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[next]?.focus();
    }
  };
  return (
    <div className={'bs' + (compact ? ' bs-compact' : '')} ref={root} data-brand-switcher={active || 'all'}>
      <button ref={trigger} type="button" className="bs-trigger" aria-label="Switch brand"
        aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-keyshortcuts="Alt+Shift+B"
        onKeyDown={handleKey} title="Switch brand (Alt+Shift+B)"
        onClick={() => {
          if (open) closeMenu();
          else setOpen(true);
        }}>
        <Avatar brand={brand} />
        <span className="bs-label">
          <strong>{brand?.name ?? (active === UNASSIGNED_BRAND ? 'Unassigned drafts' : 'All brands')}</strong>
          {brand?.handle && <small>{brand.handle}</small>}
        </span>
        <ChevronsUpDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div className="bs-menu" id={id} role="menu" aria-label="Brands" tabIndex={-1} onKeyDown={handleKey}>
          {options.map((o) => (
            <button key={o.id || 'all'} type="button" role="menuitemradio" aria-checked={active === o.id}
              data-brand-option={o.brand?.name ?? (o.id || 'all')}
              onClick={() => {
                closeMenu();
                trigger.current?.focus();
                onChange(o.id);
              }}>
              <Avatar brand={o.brand} />
              <span className="bs-label"><strong>{o.name}</strong>{o.handle && <small>{o.handle}</small>}</span>
              {active === o.id && <Check size={14} aria-hidden="true" />}
            </button>
          ))}
          {error && <p role="alert">{error}</p>}
          <div className="bs-menu-footer">
            {creating ? (
              <form
                className="bs-create-form"
                data-brand-switcher-create-form="true"
                onSubmit={(e) => void handleCreateBrand(e)}
              >
                <input
                  ref={nameInput}
                  type="text"
                  placeholder="Brand name"
                  aria-label="New brand name"
                  data-brand-switcher-name="true"
                  maxLength={60}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  disabled={createBusy}
                />
                <input
                  type="text"
                  placeholder="@handle (optional)"
                  aria-label="New brand handle"
                  data-brand-switcher-handle="true"
                  maxLength={60}
                  value={newHandle}
                  onChange={(e) => setNewHandle(e.target.value)}
                  disabled={createBusy}
                />
                {createError && <p role="alert">{createError}</p>}
                <div className="bs-create-actions">
                  <button
                    type="button"
                    className="bs-create-cancel"
                    disabled={createBusy}
                    onClick={() => {
                      setCreating(false);
                      setCreateError('');
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="bs-create-submit"
                    data-brand-switcher-submit="true"
                    disabled={createBusy || !newName.trim()}
                  >
                    {createBusy ? 'Creating…' : 'Create'}
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                role="menuitem"
                className="bs-menu-action"
                data-brand-create-open="true"
                onClick={() => {
                  setCreating(true);
                  setCreateError('');
                }}
              >
                <Plus size={14} aria-hidden="true" />
                <span>New brand</span>
              </button>
            )}
            <Link
              href="/connectors#brands"
              role="menuitem"
              data-brand-manage-link="true"
              onClick={closeMenu}
            >
              Manage brands &amp; accounts
            </Link>
          </div>
        </div>
      )}
      {!open && error && <p className="bs-error" role="alert">{error}</p>}
    </div>
  );
}
