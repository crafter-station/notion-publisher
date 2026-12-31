import { ApiError, context, handle, respond } from '../../../../../lib/server/context';
import {
  detectAgentClis,
  mockScenarioFromRequest,
  runAgentCli,
} from '../../../../../lib/server/agent-cli';
import { AGENT_ACCESS, AGENT_FEATURES, isAgentCliId } from '../../../../../lib/agent-cli-catalog';

export const dynamic = 'force-dynamic';

// Local agent CLI detection and test. Never returns credentials or asks for keys.
export const GET = (request: Request) =>
  handle(async () => {
    await context(request);
    const result = await detectAgentClis(mockScenarioFromRequest(request));
    return respond({
      ...result,
      features: AGENT_FEATURES,
      access: AGENT_ACCESS,
      externalCallsMade: 0,
    });
  });

export const POST = (request: Request) =>
  handle(async () => {
    await context(request, true);
    const body = (await request.json().catch(() => ({}))) as { agent?: string; prompt?: string };
    const agent = body.agent;
    if (!agent || !isAgentCliId(agent)) {
      throw new ApiError(400, 'invalid_agent', 'agent must be claude, codex or gemini.');
    }
    const prompt = (body.prompt || 'Reply with the single word: ready').slice(0, 4000);
    const result = await runAgentCli(agent, prompt, mockScenarioFromRequest(request));
    return respond(
      {
        ok: result.ok,
        text: result.text,
        message: result.message,
        agent,
        latencyMs: result.latencyMs,
        model: result.model,
        externalCallsMade: 0,
      },
      result.ok ? 200 : 502,
    );
  });
