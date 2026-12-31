import { ApiError } from './context';
import { detectAgentClis, runAgentCli, type AgentCliId } from './agent-cli';
import { refineActions, type ComposerAiSource } from '../composer-ai';
import { editorCount } from '../editor-text';

export type AiTarget = { channel: string; text?: string; format?: string };

export async function generateWithSubscription(
  system: string,
  user: string,
  mock: () => string,
  preferred: AgentCliId | 'auto' = 'auto',
): Promise<{ text: string; source: ComposerAiSource } | { text: null; source: ComposerAiSource }> {
  const { agents, runtime } = await detectAgentClis();
  const candidates = agents
    .filter((a) => a.installed && a.login !== 'logged-out' && (preferred === 'auto' || a.id === preferred))
    .sort((a, b) => Number(b.login === 'logged-in') - Number(a.login === 'logged-in'));
  const prompt = system + '\nDo not use tools, read files, or take any action outside this response.\n\n' + user;
  const failures: string[] = [];
  for (const agent of candidates) {
    if (runtime === 'mock') {
      return { text: mock(), source: { kind: 'mock', label: agent.label + ' (mock)', agent: agent.id } };
    }
    const result = await runAgentCli(agent.id, prompt);
    if (result.ok && result.text.trim()) {
      return { text: result.text.trim(), source: { kind: 'agent', label: agent.label, agent: agent.id } };
    }
    failures.push(result.message || agent.label + ' returned no text.');
  }
  return {
    text: null,
    source: {
      kind: 'fallback',
      label: 'Deterministic fallback (no AI)',
      note: failures.length ? failures.join(' ') : 'No logged-in local agent CLI was detected.',
    },
  };
}

export function textInput(value: unknown, name: string, max: number, required = false): string {
  if (value === undefined || value === null) {
    if (required) throw new ApiError(400, 'invalid_input', name + ' is required.');
    return '';
  }
  if (typeof value !== 'string') throw new ApiError(400, 'invalid_input', name + ' must be text.');
  if (value.length > max) throw new ApiError(400, 'input_too_long', name + ' is too long.');
  if (required && !value.trim()) throw new ApiError(400, 'invalid_input', name + ' is required.');
  return value;
}

function tidy(text: string) {
  return text.split('\n').map((line) => line.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function limitText(channel: string, text: string, format?: string) {
  const { maxChars } = editorCount(channel, text, format ? [{ channel, format }] : []);
  return maxChars ? ' Keep each post within ' + maxChars + ' characters.' : '';
}

export async function refinePost(input: { text: string; channel: string; format?: string; action: string; prompt?: string; brand?: string; agent?: AgentCliId | 'auto'; condensed?: boolean }) {
  const action = refineActions.find((a) => a.id === input.action);
  const instruction = input.action === 'custom' ? (input.prompt ?? '').trim() : action?.instruction;
  if (!instruction) throw new ApiError(400, 'invalid_action', 'Choose a Refine action or enter a custom prompt.');
  const system = 'You edit social media posts. Return only the revised post, without a preamble or surrounding quotation marks. Preserve the original language, facts, and links unless the instruction asks otherwise.'
  const user = 'Channel: ' + input.channel + '.' + limitText(input.channel, input.text, input.format)
    + (input.brand ? '\nBrand: ' + input.brand : '')
    + '\nInstruction: ' + instruction
    + '\n\nPost:\n' + input.text;
  const result = await generateWithSubscription(system, user, () => {
    if (input.condensed || input.action === 'condense') return input.text.trim().split(/\s+/).slice(0, 8).join(' ');
    return tidy(input.text) + ' [' + (action?.label ?? instruction) + ']';
  }, input.agent ?? 'auto');
  return { text: result.text ?? tidy(input.text), source: result.source };
}
