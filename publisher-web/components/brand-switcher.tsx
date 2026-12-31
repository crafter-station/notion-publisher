'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronsUpDown, Layers3, Plus } from 'lucide-react';
import Link from 'next/link';
import {
  notifyBrandsUpdated,
  UNASSIGNED_BRAND,
  useBrandLibrary,
  type LibraryBrand,
} from '../lib/active-brand';

function Avatar({ brand }: { brand?: Pick<LibraryBrand, 'id' | 'name' | 'handle' | 'logo'> }) {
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
  const { active, cachedBrand, brands, loaded, error } = useBrandLibrary();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newHandle, setNewHandle] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const brand =
    brands.find((b) => b.id === active) ??
    (cachedBrand && cachedBrand.id === active ? cachedBrand : undefined);
  const pendingSelectedBrand = Boolean(active && active !== UNASSIGNED_BRAND && !brand && !loaded);
  const label =
    brand?.name ??
    (active === UNASSIGNED_BRAND
      ? 'Unassigned drafts'
      : pendingSelectedBrand
        ? 'Loading brand…'
        : 'All brands');

  async function handleQuickAdd() {
    const trimmed = newName.trim();
    if (!trimmed) {
      setCreateError('Brand name is required.');
      return;
    }
    if (creating) return;
    setCreating(true);
    setCreateError('');
    try {
      const res = await fetch('/api/v1/brands', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: trimmed, handle: newHandle.trim() }),
      });
      const data = (await res.json().catch(() => null)) as {
        createdId?: string;
        error?: { message?: string };
      } | null;
      if (!res.ok) {
        setCreateError(data?.error?.message ?? 'Could not create brand.');
        return;
      }
      setNewName('');
      setNewHandle('');
      setAdding(false);
      setOpen(false);
      notifyBrandsUpdated();
      if (data?.createdId) onChange(data.createdId);
      trigger.current?.focus();
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : 'Could not create brand.');
    } finally {
      setCreating(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    const target = root.current?.querySelector<HTMLButtonElement>('[role="menuitemradio"][aria-checked="true"]')
      ?? root.current?.querySelector<HTMLButtonElement>('[role="menuitemradio"]');
    target?.focus();
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  useEffect(() => {
    if (!shortcut) return;
    const key = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && !e.metaKey && !e.ctrlKey && e.code === 'KeyB') {
        if (!trigger.current?.offsetParent) return;
        e.preventDefault();
        setOpen((v) => !v);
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
  const handleKey = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape' && open) {
          e.preventDefault();
          e.stopPropagation();
          setAdding(false);
          setCreateError('');
          setOpen(false);
          trigger.current?.focus();
        }
        if (adding) return;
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
    <div className={'bs' + (compact ? ' bs-compact' : '')} ref={root} data-brand-switcher={active || 'all'}
    >
      <button ref={trigger} type="button" className="bs-trigger" aria-label="Switch brand"
        aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-keyshortcuts="Alt+Shift+B"
        onKeyDown={handleKey} title="Switch brand (Alt+Shift+B)"
        onClick={() => setOpen((v) => !v)}>
        <Avatar brand={brand} />
        <span className="bs-label">
          <strong>{label}</strong>
          {brand?.handle && <small>{brand.handle}</small>}
        </span>
        <ChevronsUpDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div className="bs-menu" id={id} role="menu" aria-label="Brands" tabIndex={-1} onKeyDown={handleKey}>
          {options.map((o) => {
            const connected = o.brand?.connectedCount;
            const mapped = o.brand?.mappedCount ?? o.brand?.routes.length ?? 0;
            const countLabel =
              o.brand && typeof connected === 'number'
                ? connected > 0
                  ? `${connected} connected`
                  : mapped > 0
                    ? `0 connected · ${mapped} mapped`
                    : '0 connected'
                : '';
            return (
              <button key={o.id || 'all'} type="button" role="menuitemradio" aria-checked={active === o.id}
                data-brand-option={o.brand?.name ?? (o.id || 'all')}
                data-brand-connected-count={o.brand && typeof connected === 'number' ? connected : undefined}
                onClick={() => {
                  setOpen(false);
                  setAdding(false);
                  trigger.current?.focus();
                  onChange(o.id);
                }}>
                <Avatar brand={o.brand} />
                <span className="bs-label">
                  <strong>{o.name}</strong>
                  {(o.handle || countLabel) && (
                    <small>
                      {[o.handle, countLabel].filter(Boolean).join(' · ')}
                    </small>
                  )}
                </span>
                {active === o.id && <Check size={14} aria-hidden="true" />}
              </button>
            );
          })}
          {error && <p role="alert">{error}</p>}
          {adding ? (
            <form
              className="bs-add-form"
              data-brand-switcher-add-form="true"
              onSubmit={(e) => {
                e.preventDefault();
                void handleQuickAdd();
              }}
            >
              <input
                aria-label="New brand name"
                placeholder="Brand name"
                maxLength={60}
                value={newName}
                disabled={creating}
                data-brand-switcher-name="true"
                onChange={(e) => setNewName(e.target.value)}
              />
              <input
                aria-label="New brand handle"
                placeholder="@handle (optional)"
                maxLength={60}
                value={newHandle}
                disabled={creating}
                data-brand-switcher-handle="true"
                onChange={(e) => setNewHandle(e.target.value)}
              />
              {createError && <p role="alert">{createError}</p>}
              <div className="bs-add-actions">
                <button type="submit" disabled={creating} data-brand-switcher-submit="true">
                  {creating ? 'Adding…' : 'Create'}
                </button>
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => {
                    setAdding(false);
                    setCreateError('');
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              role="menuitem"
              className="bs-add-trigger"
              data-brand-switcher-add="true"
              onClick={() => {
                setAdding(true);
                setCreateError('');
              }}
            >
              <Plus size={14} aria-hidden="true" />
              <span>Add brand</span>
            </button>
          )}
          <Link href="/connectors?view=Brands" role="menuitem" onClick={() => setOpen(false)}>Manage accounts</Link>
        </div>
      )}
      {!open && error && <p className="bs-error" role="alert">{error}</p>}
    </div>
  );
}
