'use client';
import { useEffect, useRef, type ReactNode } from 'react';

export function MoreChannels({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: PointerEvent) => {
      const el = ref.current;
      if (
        el?.open &&
        event.target instanceof Node &&
        !el.contains(event.target)
      ) {
        el.open = false;
      }
    };
    const escape = (event: KeyboardEvent) => {
      const el = ref.current;
      if (event.key === 'Escape' && el?.open) {
        el.open = false;
        el.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  return (
    <details
      ref={ref}
      className="editor-channel-picker more-channels"
    >
      <summary>+ more channels</summary>
      <div className="more-channels-panel">{children}</div>
    </details>
  );
}
