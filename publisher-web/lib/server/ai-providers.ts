import { providerFetch } from './provider-fetch';
import { env } from 'cloudflare:workers';
import { ApiError } from './context';
import { generateWithSubscription } from './composer-ai';
import type { ComposerAiSource } from '../composer-ai';
import { localDeterministicProvider, type FanOutProposal } from '../fan-out';
import { contentTypeById, type ContentTypeId } from '../content-types';

// AI provider adapter layer for first drafts, iteration and channel expansion.
// Keys are read server-side from the local environment (.dev.vars or process env).
// They are never stored, logged or returned. Without a key, the deterministic
// local adapter answers and the response says so.

export type AiInputs = {
  topic: string;
  angle: string;
  links: string;
  tone: string;
  audience: string;
  cta: string;
};

export type AiMode = 'generate' | 'iterate';

export type AiProviderInfo = {
  id: string;
  label: string;
  envName: string | null;
  configured: boolean;
  kind: 'ai' | 'mock' | 'local';
};

type ProviderKind = 'gateway' | 'openai' | 'anthropic' | 'mock' | 'local' | 'subscription';

const PROVIDERS: { id: ProviderKind; label: string; envName: string | null }[] = [
  { id: 'gateway', label: 'Vercel AI Gateway', envName: 'AI_GATEWAY_API_KEY' },
  { id: 'openai', label: 'OpenAI-compatible', envName: 'OPENAI_API_KEY' },
  { id: 'anthropic', label: 'Anthropic', envName: 'ANTHROPIC_API_KEY' },
  { id: 'mock', label: 'Mock provider (tests)', envName: 'OPEN_PUBLISHER_AI_MOCK' },
];

function readEnv(name: string): string {
  const fromWorker = (env as unknown as Record<string, unknown>)[name];
  if (typeof fromWorker === 'string' && fromWorker.trim()) return fromWorker.trim();
  const fromProcess = typeof process !== 'undefined' ? process.env?.[name] : undefined;
  return typeof fromProcess === 'string' ? fromProcess.trim() : '';
}

// Tests select the mock provider with the x-open-publisher-ai-mock header in local dev only.
let mockRequested = false;
export function setMockRequested(request: Request) {
  mockRequested = import.meta.env.DEV && request.headers.get('x-open-publisher-ai-mock') === '1';
}

function activeKind(): ProviderKind {
  if (mockRequested || readEnv('OPEN_PUBLISHER_AI_MOCK') === '1') return 'mock';
  for (const p of PROVIDERS) {
    if (p.id !== 'mock' && p.envName && readEnv(p.envName)) return p.id;
  }
  return 'local';
}

export function aiProviderStatus(): { active: AiProviderInfo; providers: AiProviderInfo[]; fallbackLabel: string | null } {
  const active = activeKind();
  const providers = PROVIDERS.filter((p) => p.id !== 'mock' || active === 'mock').map((p) => ({
    id: p.id,
    label: p.label,
    envName: p.envName,
    configured: p.envName ? (p.id === 'mock' ? readEnv(p.envName) === '1' : Boolean(readEnv(p.envName))) : false,
    kind: (p.id === 'mock' ? 'mock' : 'ai') as AiProviderInfo['kind'],
  }));
  const found = providers.find((p) => p.id === active);
  return {
    active: found ?? { id: 'local', label: 'Local deterministic adapter', envName: null, configured: true, kind: 'local' },
    providers,
    fallbackLabel: active === 'local' ? 'No AI key found. Using the local deterministic adapter.' : null,
  };
}

function inputsBlock(inputs: AiInputs): string {
  return [
    'Topic: ' + (inputs.topic || '(none)'),
    'Angle: ' + (inputs.angle || '(none)'),
    'Links: ' + (inputs.links || '(none)'),
    'Tone: ' + (inputs.tone || '(none)'),
    'Audience: ' + (inputs.audience || '(none)'),
    'Call to action: ' + (inputs.cta || '(none)'),
  ].join('\n');
}

function draftPrompt(mode: AiMode, inputs: AiInputs, current: string, instruction: string, channel: string): { system: string; user: string } {
  const system =
    'You write social media posts. Return only the post text, no preamble, no surrounding quotes. Keep it concise and specific.';
  const user =
    mode === 'iterate'
      ? 'Refine this post for ' + channel + '.\n\nCurrent post:\n' + current + '\n\nInstruction: ' + (instruction || 'Make it clearer.') + '\n\nInputs:\n' + inputsBlock(inputs)
      : 'Write a first draft post for ' + channel + '.\n\nInputs:\n' + inputsBlock(inputs) + (current.trim() ? '\n\nExisting text to build on:\n' + current : '');
  return { system, user };
}

function localDraft(mode: AiMode, inputs: AiInputs, current: string, instruction: string): string {
  const lines: string[] = [];
  const topic = inputs.topic.trim() || current.trim().split('\n')[0] || 'Untitled topic';
  if (mode === 'iterate' && current.trim()) {
    lines.push(current.trim());
    if (instruction.trim()) lines.push('');
    if (instruction.trim()) lines.push(instruction.trim().replace(/\.$/, '') + ': ' + topic + '.');
  } else {
    lines.push(topic + (inputs.angle.trim() ? ': ' + inputs.angle.trim() : ''));
    if (inputs.audience.trim()) lines.push('');
    if (inputs.audience.trim()) lines.push('For ' + inputs.audience.trim() + '.');
  }
  if (inputs.links.trim()) lines.push('', inputs.links.trim());
  if (inputs.cta.trim()) lines.push('', inputs.cta.trim());
  return lines.join('\n');
}

function mockDraft(mode: AiMode, inputs: AiInputs, current: string, instruction: string): string {
  const base = localDraft(mode, inputs, current, instruction);
  return '[mock ' + mode + '] ' + base;
}

async function callOpenAiCompatible(url: string, key: string, model: string, system: string, user: string): Promise<string> {
  const response = await providerFetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      max_tokens: 700,
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new ApiError(502, 'ai_provider_error', 'The AI provider responded with HTTP ' + response.status + '.');
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new ApiError(502, 'ai_empty_response', 'The AI provider returned no text.');
  return text;
}

async function callAnthropic(key: string, model: string, system: string, user: string): Promise<string> {
  const response = await providerFetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: 700, system, messages: [{ role: 'user', content: user }] }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new ApiError(502, 'ai_provider_error', 'The AI provider responded with HTTP ' + response.status + '.');
  const data = (await response.json()) as { content?: { text?: string }[] };
  const text = data.content?.map((c) => c.text ?? '').join('').trim();
  if (!text) throw new ApiError(502, 'ai_empty_response', 'The AI provider returned no text.');
  return text;
}

async function complete(system: string, user: string): Promise<string> {
  const kind = activeKind();
  if (kind === 'gateway')
    return callOpenAiCompatible(
      'https://ai-gateway.vercel.sh/v1/chat/completions',
      readEnv('AI_GATEWAY_API_KEY'),
      readEnv('AI_GATEWAY_MODEL') || 'openai/gpt-4o-mini',
      system,
      user,
    );
  if (kind === 'openai')
    return callOpenAiCompatible(
      (readEnv('OPENAI_BASE_URL') || 'https://api.openai.com/v1').replace(/\/$/, '') + '/chat/completions',
      readEnv('OPENAI_API_KEY'),
      readEnv('OPENAI_MODEL') || 'gpt-4o-mini',
      system,
      user,
    );
  if (kind === 'anthropic')
    return callAnthropic(readEnv('ANTHROPIC_API_KEY'), readEnv('ANTHROPIC_MODEL') || 'claude-3-5-haiku-latest', system, user);
  throw new Error('complete called without an AI provider');
}

function subscriptionResult(source: ComposerAiSource): { provider: AiProviderInfo; externalCallsMade: number } {
  if (source.kind === 'fallback') {
    return { provider: { id: 'local', label: source.label, envName: null, configured: true, kind: 'local' }, externalCallsMade: 0 };
  }
  return {
    provider: { id: 'subscription', label: source.label, envName: null, configured: true, kind: source.kind === 'mock' ? 'mock' : 'ai' },
    externalCallsMade: source.kind === 'agent' ? 1 : 0,
  };
}

export async function writeDraft(input: {
  mode: AiMode;
  inputs: AiInputs;
  current: string;
  instruction: string;
  channel: string;
}): Promise<{ text: string; provider: AiProviderInfo; externalCallsMade: number }> {
  if (activeKind() === 'mock') return { text: mockDraft(input.mode, input.inputs, input.current, input.instruction), provider: aiProviderStatus().active, externalCallsMade: 0 };
  const local = localDraft(input.mode, input.inputs, input.current, input.instruction);
  const prompt = draftPrompt(input.mode, input.inputs, input.current, input.instruction, input.channel);
  const result = await generateWithSubscription(prompt.system, prompt.user, () => mockDraft(input.mode, input.inputs, input.current, input.instruction));
  return { text: result.text ?? local, ...subscriptionResult(result.source) };
}

export async function expandDraft(input: {
  title: string;
  body: string;
  contentType: ContentTypeId;
}): Promise<{ proposals: FanOutProposal[]; provider: AiProviderInfo; externalCallsMade: number }> {
  const kind = activeKind();
  const status = aiProviderStatus().active;
  const local = await localDeterministicProvider.proposeFanOut(input);
  if (kind === 'mock') {
    return { proposals: local.map((p) => ({ ...p, variant: '[mock expand] ' + p.variant })), provider: status, externalCallsMade: 0 };
  }
  const family = contentTypeById(input.contentType);
  const system = 'You adapt one post into channel-specific variants. Return only JSON: an object whose keys are channel ids and whose values are the variant text.';
  const user =
    'Channels: ' + family.channels.join(', ') + '\n\nTitle: ' + input.title + '\n\nPost:\n' + input.body + '\n\nRespect each channel format and length.';
  const result = await generateWithSubscription(system, user, () => JSON.stringify(Object.fromEntries(local.map((p) => [p.channelId, '[mock expand] ' + p.variant]))));
  let parsed: Record<string, unknown> = {};
  if (result.text) {
    try {
      const start = result.text.indexOf('{');
      const end = result.text.lastIndexOf('}');
      const value: unknown = JSON.parse(result.text.slice(start, end + 1));
      if (value && typeof value === 'object' && !Array.isArray(value)) parsed = value as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  }
  const proposals = local.map((p) => {
    const variant = parsed[p.channelId];
    return typeof variant === 'string' && variant.trim()
      ? { ...p, variant: variant.trim(), reason: 'AI variant. ' + p.reason }
      : p;
  });
  return { proposals, ...subscriptionResult(result.source) };
}

export async function testAiProvider(): Promise<{ ok: boolean; provider: AiProviderInfo; message: string; externalCallsMade: number }> {
  const kind = activeKind();
  const status = aiProviderStatus().active;
  if (kind === 'local') return { ok: true, provider: status, message: 'No AI key found. The local deterministic adapter is active.', externalCallsMade: 0 };
  if (kind === 'mock') return { ok: true, provider: status, message: 'Mock provider is active. No external call.', externalCallsMade: 0 };
  try {
    const text = await complete('Reply with the single word OK.', 'Health check.');
    return { ok: Boolean(text), provider: status, message: status.label + ' responded.', externalCallsMade: 1 };
  } catch (error) {
    const message = error instanceof ApiError ? error.message : 'Could not reach ' + status.label + '.';
    return { ok: false, provider: status, message, externalCallsMade: 1 };
  }
}
