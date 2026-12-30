import { detectAgentClis, runAgentCli, type AgentCliId } from '../../../../../lib/server/agent-cli';

// Local agent CLI detection and test. Never returns credentials.
export async function GET() {
  const result = await detectAgentClis();
  return Response.json({ ...result, externalCallsMade: 0 });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { agent?: string; prompt?: string };
  const agent = body.agent as AgentCliId;
  if (!['claude', 'codex', 'gemini'].includes(agent)) {
    return Response.json({ error: { message: 'agent must be claude, codex or gemini.' } }, { status: 400 });
  }
  const prompt = (body.prompt || 'Reply with the single word: ready').slice(0, 4000);
  const result = await runAgentCli(agent, prompt);
  return Response.json({ ...result, agent, dryRun: true }, { status: result.ok ? 200 : 502 });
}
