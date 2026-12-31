'use client';

import { useEffect } from 'react';

export const COMPOSER_AXIS_VAR = '--composer-axis-x';

/**
 * Publishes the horizontal center of the composer column as a CSS variable
 * on <html> so viewport-fixed UI (the floating AI pill) can share the
 * column's center axis instead of the viewport's. Tracks sidebar toggles,
 * window resizes and layout shifts via ResizeObserver on the column and
 * its ancestors (an ancestor resize can move the column without resizing it).
 */
export function useComposerAxis(element: HTMLElement | null) {
  useEffect(() => {
    if (!element) return;
    const root = document.documentElement;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = element.getBoundingClientRect();
        if (rect.width === 0) {
          root.style.removeProperty(COMPOSER_AXIS_VAR);
          return;
        }
        root.style.setProperty(COMPOSER_AXIS_VAR, Math.round(rect.left + rect.width / 2) + 'px');
      });
    };
    const observer = new ResizeObserver(update);
    for (let node: HTMLElement | null = element; node && node !== document.body; node = node.parentElement) {
      observer.observe(node);
    }
    window.addEventListener('resize', update);
    // Grid column changes (sidebar collapse) may animate; re-measure when they settle.
    document.addEventListener('transitionend', update);
    update();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', update);
      document.removeEventListener('transitionend', update);
      root.style.removeProperty(COMPOSER_AXIS_VAR);
    };
  }, [element]);
}
