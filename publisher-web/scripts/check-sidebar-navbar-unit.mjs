import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SIDEBAR_COLLAPSED_STORAGE_KEY,
  readSidebarCollapsed,
  writeSidebarCollapsed,
} from '../lib/sidebar-state.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

// 1. Sidebar persistence helpers
{
  const storage = makeMemoryStorage();
  assert.equal(readSidebarCollapsed(storage), false, 'default sidebar state is expanded');

  writeSidebarCollapsed(true, storage);
  assert.equal(
    storage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY),
    '1',
    'collapsed state is written to localStorage',
  );
  assert.equal(readSidebarCollapsed(storage), true, 'collapsed state reads back as true');

  writeSidebarCollapsed(false, storage);
  assert.equal(
    storage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY),
    null,
    'expanded state removes storage key',
  );
  assert.equal(readSidebarCollapsed(storage), false, 'expanded state reads back as false');

  const brokenStorage = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
    removeItem() {
      throw new Error('blocked');
    },
  };
  assert.equal(readSidebarCollapsed(brokenStorage), false, 'storage read error falls back safely');
  assert.doesNotThrow(
    () => writeSidebarCollapsed(true, brokenStorage),
    'storage write error does not throw',
  );
}

// 2. Pre-hydration anti-flash script in layout.tsx
{
  const layout = readFileSync(resolve(root, 'app/layout.tsx'), 'utf8');
  assert.ok(
    layout.includes(SIDEBAR_COLLAPSED_STORAGE_KEY),
    'layout.tsx pre-hydration script reads sidebar collapsed key',
  );
  assert.ok(
    layout.includes('sidebarCollapsed'),
    'layout.tsx sets dataset.sidebarCollapsed before paint',
  );
}

// 3. Single toggle button & Cmd+B/Ctrl+B shortcut in page.tsx and quick-jump-palette.tsx
{
  const page = readFileSync(resolve(root, 'app/page.tsx'), 'utf8');
  const toggleMatches = page.match(/data-sidebar-toggle="true"/g) ?? [];
  assert.equal(toggleMatches.length, 1, 'page.tsx renders exactly one sidebar toggle button');
  assert.ok(
    !page.includes('onClick={() => setSidebar(false)}'),
    'duplicate rail-only collapse button is removed',
  );
  assert.ok(
    page.includes("event.key.toLowerCase() === 'b'") &&
      page.includes('toggleSidebarCollapsed'),
    'page.tsx registers Cmd+B / Ctrl+B sidebar shortcut',
  );

  const palette = readFileSync(resolve(root, 'components/quick-jump-palette.tsx'), 'utf8');
  assert.ok(
    palette.includes('shortcut-toggle-sidebar') &&
      palette.includes("'⌘B'") &&
      palette.includes("'Ctrl+B'"),
    'Shortcuts dialog lists Cmd+B / Ctrl+B toggle sidebar shortcut',
  );
}

// 4. No duplicate BrandSwitcher in navbar + portal More menu
{
  const appNav = readFileSync(resolve(root, 'components/app-nav.tsx'), 'utf8');
  assert.ok(
    !appNav.includes('<BrandSwitcher'),
    'app-nav.tsx must not render duplicate BrandSwitcher in navbar',
  );
  assert.ok(
    appNav.includes('createPortal(') && appNav.includes('data-nav-more-menu="true"'),
    'app-nav.tsx portals More menu into document.body',
  );
}

// 5. ModeSwitcher Channels link -> /connectors and distinct icons for Channels vs Agents
{
  const modeSwitcher = readFileSync(resolve(root, 'components/mode-switcher.tsx'), 'utf8');
  const channelsSection = modeSwitcher.slice(
    modeSwitcher.indexOf('data-mode-link="channels"'),
    modeSwitcher.indexOf('data-mode-link="agents"'),
  );
  const agentsSection = modeSwitcher.slice(modeSwitcher.indexOf('data-mode-link="agents"'));
  assert.ok(
    channelsSection.includes('href="/connectors"'),
    'Channels and integrations opens /connectors',
  );
  assert.ok(
    !channelsSection.includes('href="/sources"'),
    'Channels and integrations must not point to /sources',
  );
  assert.ok(
    agentsSection.includes('href="/agents"'),
    'Agents & Integrations opens /agents',
  );
  const channelsIconMatch = channelsSection.match(/<([A-Z][A-Za-z0-9]*)[^>]*data-mode-icon="channels"/);
  const agentsIconMatch = agentsSection.match(/<([A-Z][A-Za-z0-9]*)[^>]*data-mode-icon="agents"/);
  assert.ok(channelsIconMatch, 'Channels menu item has an icon');
  assert.ok(agentsIconMatch, 'Agents menu item has an icon');
  assert.notEqual(
    channelsIconMatch[1],
    agentsIconMatch[1],
    `Channels (${channelsIconMatch[1]}) and Agents (${agentsIconMatch[1]}) must use distinct icons`,
  );
}

console.log('PASS check-sidebar-navbar-unit: all 5 regression suites verified.');
