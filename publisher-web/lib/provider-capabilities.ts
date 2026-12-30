// Capability-based provider routing (dry-run labels only).
// Each provider declares which channel formats it can publish. The router picks
// the first provider that supports the chosen destination format and explains why.

export type ProviderCapability = {
  provider: string;
  channel: string;
  formats: string[];
  verified: boolean;
  source: string;
};

export const providerCapabilities: ProviderCapability[] = [
  {
    provider: 'Typefully',
    channel: 'X',
    formats: ['standard', 'article'],
    verified: true,
    source: 'Typefully Help Center, "What and where can I publish with Typefully?" (Aug 11, 2026): X posts, threads, and X Articles. Long posts up to 25,000 chars: not verified.',
  },
  {
    provider: 'Postiz',
    channel: 'X',
    formats: ['standard'],
    verified: true,
    source: 'Postiz docs, "Posting rules by platform" (checked Dec 30, 2026): X limit 280 normally, 4,000 verified, 100,000 in long-form article mode. Long post and Article publishing through Postiz: not verified.',
  },
  {
    provider: 'Postiz',
    channel: 'LinkedIn',
    formats: ['post'],
    verified: true,
    source: 'Postiz docs, "Posting rules by platform" (checked Dec 30, 2026): LinkedIn 3,000 characters.',
  },
  {
    provider: 'Typefully',
    channel: 'LinkedIn',
    formats: ['post'],
    verified: true,
    source: 'Typefully Help Center (Aug 11, 2026): LinkedIn posts for profiles and Pages.',
  },
  {
    provider: 'MySkool',
    channel: 'Skool',
    formats: ['post'],
    verified: true,
    source: 'MySkool docs, https://api.myskool.xyz/docs/endpoints (read Dec 30, 2026): POST /v1/groups/:gid/posts creates a Skool community post. Dry-run only here.',
  },
  {
    provider: 'Upload-Post',
    channel: 'X',
    formats: ['post', 'standard'],
    verified: true,
    source: 'Upload-Post docs, Upload Text (checked Dec 30, 2026): POST /api/upload_text lists this platform.',
  },
  {
    provider: 'Upload-Post',
    channel: 'LinkedIn',
    formats: ['post', 'standard'],
    verified: true,
    source: 'Upload-Post docs, Upload Text (checked Dec 30, 2026): POST /api/upload_text lists this platform.',
  },
  {
    provider: 'Upload-Post',
    channel: 'Facebook',
    formats: ['post', 'standard'],
    verified: true,
    source: 'Upload-Post docs, Upload Text (checked Dec 30, 2026): POST /api/upload_text lists this platform.',
  },
  {
    provider: 'Upload-Post',
    channel: 'Threads',
    formats: ['post', 'standard'],
    verified: true,
    source: 'Upload-Post docs, Upload Text (checked Dec 30, 2026): POST /api/upload_text lists this platform.',
  },
  {
    provider: 'Upload-Post',
    channel: 'Bluesky',
    formats: ['post', 'standard'],
    verified: true,
    source: 'Upload-Post docs, Upload Text (checked Dec 30, 2026): POST /api/upload_text lists this platform.',
  },
  {
    provider: 'Upload-Post',
    channel: 'Mastodon',
    formats: ['post', 'standard'],
    verified: true,
    source: 'Upload-Post docs, Upload Text (checked Dec 30, 2026): POST /api/upload_text lists this platform.',
  },
  {
    provider: 'Upload-Post',
    channel: 'Discord',
    formats: ['post', 'standard'],
    verified: true,
    source: 'Upload-Post docs, Upload Text (checked Dec 30, 2026): POST /api/upload_text lists this platform.',
  },
  {
    provider: 'Upload-Post',
    channel: 'Telegram',
    formats: ['post', 'standard'],
    verified: true,
    source: 'Upload-Post docs, Upload Text (checked Dec 30, 2026): POST /api/upload_text lists this platform.',
  },
  {
    provider: 'Zernio',
    channel: 'X',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Zernio docs overview (checked Dec 30, 2026): one API publishes posts across platforms. Per-format support not verified.',
  },
  {
    provider: 'Zernio',
    channel: 'LinkedIn',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Zernio docs overview (checked Dec 30, 2026): one API publishes posts across platforms. Per-format support not verified.',
  },
  {
    provider: 'Zernio',
    channel: 'Instagram',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Zernio docs overview (checked Dec 30, 2026): one API publishes posts across platforms. Per-format support not verified.',
  },
  {
    provider: 'Zernio',
    channel: 'TikTok',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Zernio docs overview (checked Dec 30, 2026): one API publishes posts across platforms. Per-format support not verified.',
  },
  {
    provider: 'Zernio',
    channel: 'Facebook',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Zernio docs overview (checked Dec 30, 2026): one API publishes posts across platforms. Per-format support not verified.',
  },
  {
    provider: 'Zernio',
    channel: 'YouTube',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Zernio docs overview (checked Dec 30, 2026): one API publishes posts across platforms. Per-format support not verified.',
  },
  {
    provider: 'Zernio',
    channel: 'Threads',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Zernio docs overview (checked Dec 30, 2026): one API publishes posts across platforms. Per-format support not verified.',
  },
  {
    provider: 'Zernio',
    channel: 'Pinterest',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Zernio docs overview (checked Dec 30, 2026): one API publishes posts across platforms. Per-format support not verified.',
  },
  {
    provider: 'Zernio',
    channel: 'Bluesky',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Zernio docs overview (checked Dec 30, 2026): one API publishes posts across platforms. Per-format support not verified.',
  },
  {
    provider: 'Zernio',
    channel: 'Reddit',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Zernio docs overview (checked Dec 30, 2026): one API publishes posts across platforms. Per-format support not verified.',
  },
  {
    provider: 'Zernio',
    channel: 'Telegram',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Zernio docs overview (checked Dec 30, 2026): one API publishes posts across platforms. Per-format support not verified.',
  },
  {
    provider: 'Zernio',
    channel: 'WhatsApp',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Zernio docs overview (checked Dec 30, 2026): one API publishes posts across platforms. Per-format support not verified.',
  },
  {
    provider: 'Buffer',
    channel: 'Facebook',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Buffer API docs (checked Dec 30, 2026): createPost targets one Buffer channel. Per-format support not verified.',
  },
  {
    provider: 'Buffer',
    channel: 'Instagram',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Buffer API docs (checked Dec 30, 2026): createPost targets one Buffer channel. Per-format support not verified.',
  },
  {
    provider: 'Buffer',
    channel: 'TikTok',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Buffer API docs (checked Dec 30, 2026): createPost targets one Buffer channel. Per-format support not verified.',
  },
  {
    provider: 'Buffer',
    channel: 'LinkedIn',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Buffer API docs (checked Dec 30, 2026): createPost targets one Buffer channel. Per-format support not verified.',
  },
  {
    provider: 'Buffer',
    channel: 'Threads',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Buffer API docs (checked Dec 30, 2026): createPost targets one Buffer channel. Per-format support not verified.',
  },
  {
    provider: 'Buffer',
    channel: 'Bluesky',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Buffer API docs (checked Dec 30, 2026): createPost targets one Buffer channel. Per-format support not verified.',
  },
  {
    provider: 'Buffer',
    channel: 'YouTube',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Buffer API docs (checked Dec 30, 2026): createPost targets one Buffer channel. Per-format support not verified.',
  },
  {
    provider: 'Buffer',
    channel: 'Pinterest',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Buffer API docs (checked Dec 30, 2026): createPost targets one Buffer channel. Per-format support not verified.',
  },
  {
    provider: 'Buffer',
    channel: 'Mastodon',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Buffer API docs (checked Dec 30, 2026): createPost targets one Buffer channel. Per-format support not verified.',
  },
  {
    provider: 'Buffer',
    channel: 'X',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Buffer API docs (checked Dec 30, 2026): createPost targets one Buffer channel. Per-format support not verified.',
  },
  {
    provider: 'Buffer',
    channel: 'Substack',
    formats: ['post', 'standard'],
    verified: false,
    source: 'Buffer API docs (checked Dec 30, 2026): createPost targets one Buffer channel. Per-format support not verified.',
  },
];

export type RouteDecision = {
  provider: string | null;
  label: string;
  reason: string;
};

export function routeForFormat(channel: string, format: string, preferred: string[] = []): RouteDecision {
  const candidates = providerCapabilities.filter((c) => c.channel === channel);
  if (!candidates.length) {
    return { provider: null, label: 'Manual handoff', reason: 'No provider capability recorded for ' + channel + '.' };
  }
  const supporting = candidates.filter((c) => c.formats.includes(format));
  const ordered = [...supporting].sort((a, b) => {
    const ai = preferred.indexOf(a.provider);
    const bi = preferred.indexOf(b.provider);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });
  if (!ordered.length) {
    return {
      provider: null,
      label: 'Manual handoff',
      reason: 'No connected provider is verified for ' + channel + ' ' + format + ' (' + candidates.map((c) => c.provider).join(', ') + ').',
    };
  }
  const pick = ordered[0];
  const others = candidates.filter((c) => c.provider !== pick.provider && !c.formats.includes(format)).map((c) => c.provider);
  return {
    provider: pick.provider,
    label: 'Route: ' + pick.provider,
    reason:
      pick.provider + ' supports ' + channel + ' ' + format + (pick.verified ? '' : ' (unverified)') +
      (others.length ? '; ' + others.join(', ') + ' not verified for this format' : '') + '.',
  };
}
