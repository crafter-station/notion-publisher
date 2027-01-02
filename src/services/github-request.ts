// Shared GitHub transport. https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api
export class GithubGuardError extends Error {
  constructor(message: string, public readonly retryAt?: number) {
    super(message);
    this.name = 'GithubGuardError';
  }
}

export class GithubHttpError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'GithubHttpError';
  }
}

interface AccountState {
  writeTail: Promise<void>;
  lastWriteAt: number;
  cooldowns: Map<string, number>;
  activeReads: number;
  readQueue: Array<() => void>;
  repoCreates: number[];
  prCreates: number[];
}

interface GithubRequestRuntime {
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  random: () => number;
}

const defaultRuntime: GithubRequestRuntime = {
  now: () => Date.now(),
  sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
  random: () => Math.random(),
};
let runtime = defaultRuntime;
const accounts = new Map<string, AccountState>();

const WRITE_SPACING_MS = 3000;
const MAX_RETRIES = 5;
const MAX_AUTO_WAIT_MS = 120_000;
const MAX_READS = 2;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export function setGithubRequestRuntimeForTests(next?: Partial<GithubRequestRuntime>): void {
  runtime = next ? { ...defaultRuntime, ...next } : defaultRuntime;
  accounts.clear();
}

function stateFor(account: string): AccountState {
  let state = accounts.get(account);
  if (!state) {
    state = {
      writeTail: Promise.resolve(),
      lastWriteAt: 0,
      cooldowns: new Map(),
      activeReads: 0,
      readQueue: [],
      repoCreates: [],
      prCreates: [],
    };
    accounts.set(account, state);
  }
  return state;
}

// In-memory identifier only; the credential itself is not used as a map key.
function credentialKey(token: string): string {
  let a = 2166136261;
  let b = 5381;
  for (let i = 0; i < token.length; i++) {
    a = Math.imul(a ^ token.charCodeAt(i), 16777619);
    b = Math.imul(b, 33) ^ token.charCodeAt(i);
  }
  return token ? `credential:${(a >>> 0).toString(16)}:${(b >>> 0).toString(16)}:${token.length}` : 'anonymous';
}

async function withWriteLock<T>(state: AccountState, fn: () => Promise<T>): Promise<T> {
  const previous = state.writeTail;
  let release!: () => void;
  const current = new Promise<void>(resolve => { release = resolve; });
  state.writeTail = previous.then(() => current);
  await previous;
  try {
    return await fn();
  } finally {
    release();
  }
}

async function withReadSlot<T>(state: AccountState, fn: () => Promise<T>): Promise<T> {
  if (state.activeReads >= MAX_READS) {
    await new Promise<void>(resolve => state.readQueue.push(resolve));
  } else {
    state.activeReads++;
  }
  try {
    return await fn();
  } finally {
    const next = state.readQueue.shift();
    if (next) next();
    else state.activeReads--;
  }
}

function numberHeader(headers: Headers, name: string): number | undefined {
  const value = headers.get(name);
  if (value === null || value.trim() === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function retryAfterMs(headers: Headers): number | undefined {
  const value = headers.get('retry-after');
  if (value === null || value.trim() === '') return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - runtime.now()) : undefined;
}

function resourceFor(url: string): string {
  try {
    const u = new URL(url);
    if (u.hostname === 'uploads.github.com') return 'core';
    if (u.pathname === '/graphql') return 'graphql';
    if (u.pathname.startsWith('/search/')) return 'search';
  } catch {
    // Relative URLs use the core resource.
  }
  return 'core';
}

function activeCooldown(state: AccountState, resource: string): number {
  const now = runtime.now();
  let until = 0;
  for (const [key, value] of state.cooldowns) {
    if (value <= now) state.cooldowns.delete(key);
    else if (key === '*' || key === resource) until = Math.max(until, value);
  }
  return until;
}

function pause(state: AccountState, resource: string, until: number): void {
  state.cooldowns.set(resource, Math.max(state.cooldowns.get(resource) || 0, until));
}

export function githubBackoffMs(attempt: number, random = runtime.random()): number {
  const ceiling = Math.min(60_000, 1000 * 2 ** attempt);
  return Math.round(ceiling * (0.5 + random * 0.5));
}

function limited(until: number): GithubGuardError {
  return new GithubGuardError(
    `GitHub rate limit guard: requests paused until ${new Date(until).toISOString()}`,
    until
  );
}

export interface GithubRequestOptions {
  fetcher?: (url: string, init?: RequestInit) => Promise<Response>;
  /** Return rate-limit failures immediately, while still recording the cooldown. */
  maxRetries?: number;
}

export async function githubFetch(
  url: string,
  init: RequestInit = {},
  options: GithubRequestOptions = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  const auth = headers.get('authorization') || '';
  const token = auth.replace(/^(Bearer|token)\s+/i, '');
  const state = stateFor(credentialKey(token));
  const method = (init.method || 'GET').toUpperCase();
  const write = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  const resource = resourceFor(url);
  const fetcher = options.fetcher || ((u: string, i?: RequestInit) => fetch(u, i));
  const maxRetries = Math.min(MAX_RETRIES, options.maxRetries ?? MAX_RETRIES);
  const path = new URL(url).pathname;

  const run = async (): Promise<Response> => {
    let quotaRecorded = false;
    for (let attempt = 0; ; attempt++) {
      if (init.signal?.aborted) throw new GithubGuardError('GitHub request aborted');
      let cooldown = activeCooldown(state, resource);
      if (cooldown) {
        // Primary limits and long pauses fail fast instead of holding the caller.
        throw limited(cooldown);
      }

      if (write) {
        const spacing = state.lastWriteAt ? state.lastWriteAt + WRITE_SPACING_MS - runtime.now() : 0;
        if (spacing > 0) await runtime.sleep(spacing);
        cooldown = activeCooldown(state, resource);
        if (cooldown) throw limited(cooldown);

        if (!quotaRecorded && method === 'POST') {
          const now = runtime.now();
          if (/^\/(user\/repos|orgs\/[^/]+\/repos)\/?$/.test(path)) {
            state.repoCreates = state.repoCreates.filter(t => now - t < DAY);
            if (state.repoCreates.length >= 3) {
              throw new GithubGuardError('GitHub guard: maximum 3 new repositories per account per 24 hours');
            }
            state.repoCreates.push(now);
          } else if (/^\/repos\/[^/]+\/[^/]+\/pulls\/?$/.test(path)) {
            state.prCreates = state.prCreates.filter(t => now - t < HOUR);
            if (state.prCreates.length >= 3) {
              throw new GithubGuardError('GitHub guard: maximum 3 pull requests per account per hour');
            }
            state.prCreates.push(now);
          }
          quotaRecorded = true;
        }
      }

      let response: Response;
      let body: ArrayBuffer;
      try {
        response = await fetcher(url, init);
        body = await response.arrayBuffer();
      } catch (error) {
        if (write) state.lastWriteAt = runtime.now();
        // A network failure leaves the outcome of a write unknown. Never repeat it blindly.
        if (write || init.signal?.aborted || attempt >= maxRetries) throw error;
        await runtime.sleep(githubBackoffMs(attempt));
        continue;
      }
      if (write) state.lastWriteAt = runtime.now();

      const now = runtime.now();
      const remaining = numberHeader(response.headers, 'x-ratelimit-remaining');
      const limit = numberHeader(response.headers, 'x-ratelimit-limit');
      const reset = numberHeader(response.headers, 'x-ratelimit-reset');
      const responseResource = response.headers.get('x-ratelimit-resource') || resource;
      const after = retryAfterMs(response.headers);
      const low = remaining !== undefined && (
        remaining === 0 || (limit !== undefined && limit > 0 && remaining < limit * 0.1)
      );
      const primaryUntil = reset !== undefined ? Math.max(now, reset * 1000) + 1000 : now + 60_000;

      let rateLimited = false;
      if (response.status === 429) rateLimited = true;
      else if (response.status === 403) {
        const text = new TextDecoder().decode(body);
        rateLimited = after !== undefined || remaining === 0 || /rate limit|abuse detection/i.test(text);
      }

      const nullBody = [101, 204, 205, 304].includes(response.status);
      const result = new Response(nullBody ? null : body, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });

      if (low) pause(state, responseResource, primaryUntil);

      if (rateLimited) {
        const backoff = githubBackoffMs(attempt);
        let delay: number;
        if (after !== undefined) {
          delay = Math.max(after, backoff);
        } else if (remaining === 0) {
          delay = Math.max(0, primaryUntil - now);
        } else {
          // Secondary limit without Retry-After: wait at least one minute, then increase.
          delay = Math.min(MAX_AUTO_WAIT_MS * 4, 60_000 * 2 ** attempt);
        }
        if (low) delay = Math.max(delay, primaryUntil - now);
        const until = now + delay;
        pause(state, remaining === 0 && after === undefined ? responseResource : '*', until);

        // Writes are never retried automatically; check remote state before trying again.
        if (write || low || attempt >= maxRetries || delay > MAX_AUTO_WAIT_MS) return result;

        // The cooldown itself prevents concurrent requests from bypassing this wait.
        await runtime.sleep(delay);
        continue;
      }

      if (response.status >= 500 && !write && attempt < maxRetries && !low) {
        await runtime.sleep(githubBackoffMs(attempt));
        continue;
      }
      return result;
    }
  };

  return write ? withWriteLock(state, run) : withReadSlot(state, run);
}
