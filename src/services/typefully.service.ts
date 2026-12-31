import { env } from '../config/env';
import {
  ConnectorResult,
  isDryRun,
  PublishModeOptions,
} from '../connectors/dry-run';

export const TYPEFULLY_API_BASE = 'https://api.typefully.com';

/** Typefully v2 platforms we ship (text-first). */
export const TYPEFULLY_PLATFORMS = ['x', 'linkedin', 'threads', 'mastodon', 'bluesky'] as const;
export type TypefullyPlatform = (typeof TYPEFULLY_PLATFORMS)[number];

export type TypefullyPlatformConfig =
  | { enabled: true; posts: Array<{ text: string }> }
  | { enabled: false };

/** Typefully v2 request. Only the confirmed action adds publish_at. */
export type TypefullyCreateDraftPayload = {
  platforms: Partial<Record<TypefullyPlatform, TypefullyPlatformConfig>>;
  draft_title?: string;
  scratchpad_text?: string;
  share: boolean;
  tags?: string[];
  publish_at?: string;
  plan_at?: string;
};

export type TypefullyDraftInput = {
  social_set_id?: number;
  draft_title?: string;
  scratchpad_text?: string;
  share?: boolean;
  tags?: string[];
  /** ISO 8601 or next-free-slot for a confirmed scheduled publication. */
  plan_at?: string;
  platforms: Partial<Record<TypefullyPlatform, string>>;
};

export function isTypefullyConfigured(): boolean {
  return !!env.TYPEFULLY_API_KEY;
}

export function parseTypefullySocialSetId(raw: string | number | undefined): number {
  const n = typeof raw === 'number' ? raw : Number(String(raw || '').trim());
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error('TYPEFULLY_SOCIAL_SET_ID must be a positive integer');
  }
  return n;
}

function splitThread(text: string): string[] {
  const parts = text.split(/\n{4,}/).map(p => p.trim()).filter(Boolean);
  return parts.length ? parts : [text.trim()];
}

export function buildTypefullyDraftPayload(input: TypefullyDraftInput): {
  social_set_id: number;
  path: string;
  payload: TypefullyCreateDraftPayload;
  missing: string[];
} {
  const missing: string[] = [];
  let social_set_id = 0;
  try {
    social_set_id = parseTypefullySocialSetId(input.social_set_id);
  } catch {
    missing.push('TYPEFULLY_SOCIAL_SET_ID (or Typefully Account)');
  }

  const platforms: TypefullyCreateDraftPayload['platforms'] = {};
  let enabled = 0;
  for (const name of TYPEFULLY_PLATFORMS) {
    const text = (input.platforms[name] || '').trim();
    if (text) {
      platforms[name] = { enabled: true, posts: splitThread(text).map(t => ({ text: t })) };
      enabled += 1;
    }
  }
  if (!enabled) missing.push('at least one Typefully platform with text');

  const payload: TypefullyCreateDraftPayload = {
    platforms,
    share: input.share ?? false,
  };
  if (input.draft_title?.trim()) payload.draft_title = input.draft_title.trim();
  if (input.scratchpad_text?.trim()) payload.scratchpad_text = input.scratchpad_text.trim();
  if (input.tags?.length) payload.tags = input.tags;
  if (input.plan_at?.trim()) payload.plan_at = input.plan_at.trim();

  return {
    social_set_id,
    path: `/v2/social-sets/${social_set_id}/drafts`,
    payload,
    missing,
  };
}

export class TypefullyService {
  private headers: Record<string, string>;
  private base: string;

  constructor(private apiKey: string = env.TYPEFULLY_API_KEY, base: string = TYPEFULLY_API_BASE) {
    this.headers = {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    this.base = base.replace(/\/$/, '');
  }

  private async request<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
    if (!this.apiKey.trim()) throw new Error('Missing key: TYPEFULLY_API_KEY');
    const response = await fetch(`${this.base}${path}`, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
      headers: this.headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let parsed: any;
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { raw: text.slice(0, 200) };
    }
    if (!response.ok) {
      const message =
        parsed?.error?.message || parsed?.message || parsed?.error || text.slice(0, 300) || response.statusText;
      throw new Error(`Typefully ${method} ${path} → ${response.status}: ${message}`);
    }
    return parsed as T;
  }

  listSocialSets() {
    return this.request<{ results: { id: number }[]; next?: string; count?: number }>('GET', '/v2/social-sets');
  }

  async createDraft(
    input: TypefullyDraftInput,
    options: PublishModeOptions = {}
  ): Promise<ConnectorResult<TypefullyCreateDraftPayload & { social_set_id: number; path: string }>> {
    let account = input.social_set_id;
    if (account == null && !isDryRun(options)) {
      const sets = await this.listSocialSets();
      if (sets.results?.length !== 1 || sets.next || (sets.count != null && sets.count !== 1)) {
        throw new Error('Select an exact TYPEFULLY_SOCIAL_SET_ID');
      }
      account = sets.results[0].id;
    }
    const built = buildTypefullyDraftPayload({ ...input, social_set_id: account });
    if (built.missing.length) {
      throw new Error(`Incomplete Typefully payload: ${built.missing.join('; ')}`);
    }
    if (!isDryRun(options)) {
      built.payload.publish_at = built.payload.plan_at || 'now';
      delete built.payload.plan_at;
    }

    const payload = {
      ...built.payload,
      social_set_id: built.social_set_id,
      path: built.path,
    };

    if (isDryRun(options)) {
      return { dry_run: true, called_publish: false, payload };
    }

    const { social_set_id: _id, path, ...body } = payload;
    const response = await this.request('POST', path, body);
    return { dry_run: false, called_publish: true, payload, response };
  }
}

export { TypefullyClient } from './typefully.client';
export type { TypefullyPost, TypefullyDraftInput as TypefullyApiDraftInput } from './typefully.client';
