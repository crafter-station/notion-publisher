import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import type { Catalog } from './scripts/catalog-types';

const root = dirname(fileURLToPath(import.meta.url));

function iconMarkup(icon: Catalog['channels'][number]['icon'], className: string) {
  if (icon.kind === 'svg') {
    return `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${icon.path}"></path></svg>`;
  }
  const letter = icon.letter.replace(/</g, '').slice(0, 2);
  return `<span class="${className} glyph" aria-hidden="true">${letter}</span>`;
}

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function injectCatalog(html: string) {
  const catalog = JSON.parse(
    readFileSync(resolve(root, 'src/generated/catalog.json'), 'utf8'),
  ) as Catalog;

  const providers = catalog.providers
    .map((p) => {
      const planned = p.status.includes('planned');
      return `<li>
        <button type="button" class="chip" data-provider="${escapeHtml(p.id)}" data-label="${escapeHtml(p.label)}" aria-pressed="false">
          ${iconMarkup(p.icon, 'mark')}
          <span>${escapeHtml(p.label)}</span>
          <span class="count">${planned ? 'soon' : p.channels.length}</span>
        </button>
      </li>`;
    })
    .join('');

  const groups = new Map<string, typeof catalog.channels>();
  for (const channel of catalog.channels) {
    const list = groups.get(channel.group) ?? [];
    list.push(channel);
    groups.set(channel.group, list);
  }

  const channels = [...groups.entries()]
    .map(([group, list]) => {
      const items = list
        .map(
          (c) => `<li>
            <button type="button" class="channel" data-channel="${escapeHtml(c.id)}" data-providers="${escapeHtml(c.providers.join(','))}" aria-pressed="false">
              ${iconMarkup(c.icon, 'mark')}
              <span class="channel-name">${escapeHtml(c.name)}</span>
              <span class="channel-via">${escapeHtml(c.providers.length ? c.providers.join(' · ') : 'Manual handoff')}</span>
            </button>
          </li>`,
        )
        .join('');
      return `<section class="channel-group" data-group="${group}">
        <h3>${escapeHtml(group)} <span class="count">${list.length}</span></h3>
        <ul class="channel-list">${items}</ul>
      </section>`;
    })
    .join('');

  return html
    .replaceAll('{{CHANNEL_COUNT}}', String(catalog.channels.length))
    .replaceAll('{{PROVIDER_COUNT}}', String(catalog.providers.length))
    .replaceAll('{{GENERATED_AT}}', catalog.generatedAt)
    .replace('<!--inject-providers-->', providers)
    .replace('<!--inject-channels-->', channels);
}

export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'inject-catalog',
      transformIndexHtml(html) {
        return injectCatalog(html);
      },
    },
  ],
});
