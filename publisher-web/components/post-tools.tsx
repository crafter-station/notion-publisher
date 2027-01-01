'use client';
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type Ref } from 'react';
import { useMediaThumbnails, type ModeMediaItem } from './mode-media-slot';
import { ArrowDown, ArrowUp, Clipboard, CopyPlus, ImagePlus, Link2Off, MoreHorizontal, Plus, Trash2 } from 'lucide-react';

// #184: one icon button of the per-post toolbar with an accessible tooltip.
// A blocked action stays focusable (aria-disabled) so its tooltip can explain why.
export function ToolButton({
  tool, label, hint, blocked, onClick, children, buttonRef, expanded, hasPopup, controls,
}: {
  tool: string;
  label: string;
  hint?: string;
  blocked?: string;
  onClick: () => void;
  children: ReactNode;
  buttonRef?: Ref<HTMLButtonElement>;
  expanded?: boolean;
  hasPopup?: 'menu' | 'dialog';
  controls?: string;
}) {
  const tipId = useId();
  const [dismissed, setDismissed] = useState(false);
  return (
    <span className="post-tool" data-tip-dismissed={dismissed ? 'true' : undefined} onMouseLeave={() => setDismissed(false)}>
      <button
        ref={buttonRef}
        type="button"
        className="post-toolbar-btn"
        data-post-tool={tool}
        aria-label={label}
        aria-describedby={tipId}
        aria-disabled={blocked ? 'true' : undefined}
        aria-haspopup={hasPopup}
        aria-expanded={hasPopup ? !!expanded : undefined}
        aria-controls={expanded ? controls : undefined}
        onBlur={() => setDismissed(false)}
        onKeyDown={(event) => { if (event.key === 'Escape' && !expanded) setDismissed(true); }}
        onClick={() => { if (!blocked) onClick(); }}
      >
        {children}
      </button>
      <span role="tooltip" id={tipId} className="post-tool-tip" data-post-tool-tip={tool}>
        {blocked ? label + ': ' + blocked : hint ?? label}
      </span>
    </span>
  );
}

type MenuItem = { id: string; label: string; icon: ReactNode; blocked?: string; run: () => void };

export function PostTools({
  index, count, text, readOnly, canThread, singleLabel, addBlocked, attachBlocked, onAdd, onFile, refine, onDelete,
  onDuplicate, onMove, onUnsync,
}: {
  index: number;
  count: number;
  text: string;
  /** Set for a synced channel: why this post cannot change here. */
  readOnly?: string;
  canThread: boolean;
  /** Channel name used when the channel only takes one post. */
  singleLabel: string;
  addBlocked?: string;
  attachBlocked?: string;
  onAdd: () => void;
  onFile: (file: File) => void;
  refine: ReactNode;
  onDelete: () => void;
  onDuplicate: () => void;
  onMove: (to: number) => void;
  onUnsync?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const wrap = useRef<HTMLSpanElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const menuId = useId();
  const single = singleLabel + ' takes a single post';

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
      moreButton.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    menu.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not([aria-disabled="true"])')?.focus();
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!note) return;
    const timer = window.setTimeout(() => setNote(''), 2500);
    return () => window.clearTimeout(timer);
  }, [note]);

  const items: MenuItem[] = [
    ...(readOnly && onUnsync ? [{ id: 'unsync', label: 'Edit separately', icon: <Link2Off size={14} aria-hidden="true" />, run: onUnsync }] : []),
    { id: 'delete', label: 'Delete post', icon: <Trash2 size={14} aria-hidden="true" />,
      blocked: readOnly || (count < 2 ? 'This is the only post' : undefined), run: onDelete },
    { id: 'duplicate', label: 'Duplicate post', icon: <CopyPlus size={14} aria-hidden="true" />,
      blocked: readOnly || (!canThread ? single : undefined), run: onDuplicate },
    { id: 'move-up', label: 'Move up', icon: <ArrowUp size={14} aria-hidden="true" />,
      blocked: readOnly || (index === 0 ? 'Already the first post' : undefined), run: () => onMove(index - 1) },
    { id: 'move-down', label: 'Move down', icon: <ArrowDown size={14} aria-hidden="true" />,
      blocked: readOnly || (index >= count - 1 ? 'Already the last post' : undefined), run: () => onMove(index + 1) },
    { id: 'copy', label: 'Copy text', icon: <Clipboard size={14} aria-hidden="true" />,
      blocked: text.trim() ? undefined : 'This post is empty',
      run: () => {
        void navigator.clipboard.writeText(text).then(
          () => setNote('Post ' + (index + 1) + ' copied'),
          () => setNote('Could not copy. Select the text and copy it instead.'),
        );
      } },
  ];

  function choose(item: MenuItem) {
    if (item.blocked) return;
    setOpen(false);
    moreButton.current?.focus();
    item.run();
  }

  function moveFocus(event: ReactKeyboardEvent) {
    const all = [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    let next = -1;
    if (event.key === 'ArrowDown') next = (at + 1) % all.length;
    else if (event.key === 'ArrowUp') next = (at - 1 + all.length) % all.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = all.length - 1;
    else if (event.key === 'Tab') setOpen(false);
    if (next < 0) return;
    event.preventDefault();
    all[next]?.focus();
  }

  return (
    <span className="thread-post-toolbar" ref={wrap} data-post-tools={index}>
      <ToolButton tool="add" label="Add post to thread" hint="Add a post below (⌘⇧↵ splits at the cursor)"
        blocked={readOnly || addBlocked || (!canThread ? single : undefined)} onClick={onAdd}>
        <Plus size={13} aria-hidden="true" />
      </ToolButton>
      <ToolButton tool="media" label="Attach image or video" blocked={readOnly || attachBlocked}
        onClick={() => file.current?.click()}>
        <ImagePlus size={13} aria-hidden="true" />
      </ToolButton>
      <input
        ref={file}
        type="file"
        hidden
        tabIndex={-1}
        aria-hidden="true"
        accept="image/*,video/*,audio/*"
        data-post-file-input={index}
        onChange={(event) => {
          const picked = event.target.files?.[0];
          event.target.value = '';
          if (picked) onFile(picked);
        }}
      />
      {refine}
      <ToolButton tool="more" label="More post actions" hint="More: delete, duplicate, move, copy"
        buttonRef={moreButton} hasPopup="menu" expanded={open} controls={menuId} onClick={() => setOpen((value) => !value)}>
        <MoreHorizontal size={13} aria-hidden="true" />
      </ToolButton>
      {open && (
        <div className="post-tools-menu" role="menu" tabIndex={-1} id={menuId} ref={menu} aria-label={'Post ' + (index + 1) + ' actions'}
          data-post-menu={index} onKeyDown={moveFocus}>
          {readOnly && <p className="post-tools-menu-note" data-post-menu-note="true">{readOnly}</p>}
          {items.map((item) => (
            <button key={item.id} type="button" role="menuitem" data-post-action={item.id}
              aria-disabled={item.blocked ? 'true' : undefined} title={item.blocked}
              onClick={() => choose(item)}>
              {item.icon}
              <span>{item.label}</span>
              {item.blocked && item.blocked !== readOnly && <small>{item.blocked}</small>}
            </button>
          ))}
        </div>
      )}
      <output className="post-tools-note" aria-live="polite" data-post-tools-note={index}>{note}</output>
    </span>
  );
}

// #184: attached media shown inline under the post (media belongs to the draft).
export function PostMedia({ items }: { items: ModeMediaItem[] }) {
  const urls = useMediaThumbnails(items);
  if (!items.length) return null;
  return (
    <ul className="post-inline-media" data-post-inline-media="true" aria-label="Attached media">
      {items.map((item) => (
        <li key={item.id} data-post-inline-media-item={item.id}>
          {urls[item.id] && item.mime.startsWith('image/') ? (
            // oxlint-disable-next-line nextjs/no-img-element -- local blob: preview URLs cannot use next/image
            <img src={urls[item.id]} alt={item.fileName ? 'Attached: ' + item.fileName : 'Attached image'} />
          ) : urls[item.id] && item.mime.startsWith('video/') ? (
            <video src={urls[item.id]} muted playsInline aria-label={item.fileName ? 'Attached: ' + item.fileName : 'Attached video'} />
          ) : (
            <span>{item.fileName ?? 'Attachment'}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
