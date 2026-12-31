import { context, handle, respond, ApiError } from '../../../../../lib/server/context';
import { readInput } from '../../../../../lib/server/drafts';
import { adaptCascade, suggestChannels } from '../../../../../lib/server/composer-cascade';
import { chatAboutDraft } from '../../../../../lib/server/composer-chat';
import { refinePost, textInput } from '../../../../../lib/server/composer-ai';
import { detectAgentClis, type AgentCliId } from '../../../../../lib/server/agent-cli';

export const dynamic = 'force-dynamic';

export const GET = (request: Request) =>
  handle(async () => {
    await context(request);
    const { agents, runtime } = await detectAgentClis();
    return respond({
      runtime,
      agents: agents.map(({ id, label, installed, login }) => ({ id, label, installed, login })),
    });
  });

export const POST = (request: Request) =>
  handle(async () => {
    const ctx = await context(request, true);
    if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
    const raw = await readInput(request);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ApiError(400, 'invalid_input', 'Expected an object.');
    const input = raw as Record<string, unknown>;
    const agent = input.agent ?? 'auto';
    if (typeof agent !== 'string' || !['auto', 'claude', 'codex', 'gemini'].includes(agent)) {
      throw new ApiError(400, 'invalid_agent', 'Choose an available agent.');
    }
    const action = input.action as Record<string, unknown> | undefined;
    if (!action || typeof action !== 'object' || Array.isArray(action)) throw new ApiError(400, 'invalid_action', 'Choose an AI action.');
    if (action.kind === 'cascade' || action.kind === 'suggest_channels') {
      const result = action.kind === 'cascade'
        ? await adaptCascade(action, agent as AgentCliId | 'auto')
        : await suggestChannels(action, agent as AgentCliId | 'auto');
      return respond({ ...result, agent: result.source.agent ?? null, mock: result.source.kind === 'mock' });
    }
    if (action.kind === 'chat') {
      const result = await chatAboutDraft(action, agent as AgentCliId | 'auto');
      return respond({ ...result, agent: result.source.agent ?? null, mock: result.source.kind === 'mock' });
    }
    if (action.kind !== 'refine') throw new ApiError(400, 'invalid_action', 'This AI action is not supported.');
    const instruction = textInput(action.instruction, 'Instruction', 2000, true);
    const result = await refinePost({
      text: textInput(action.current, 'Post', 20000, true),
      channel: textInput(action.channelId, 'Channel', 60) || 'X',
      format: textInput(action.format, 'Format', 60) || undefined,
      action: 'custom',
      prompt: instruction,
      brand: textInput(action.brand, 'Brand', 120),
      agent: agent as AgentCliId | 'auto',
      condensed: action.preset === 'condense',
    });
    return respond({ ...result, agent: result.source.agent ?? null, mock: result.source.kind === 'mock' });
  });
