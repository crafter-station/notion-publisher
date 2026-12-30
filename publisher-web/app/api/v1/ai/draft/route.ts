import { context, handle, respond, ApiError } from '../../../../../lib/server/context';
import { readInput } from '../../../../../lib/server/drafts';
import { writeDraft, type AiInputs, type AiMode, setMockRequested } from '../../../../../lib/server/ai-providers';

export const dynamic = 'force-dynamic';

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

function readInputs(raw: unknown): AiInputs {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    topic: str(o.topic, 300),
    angle: str(o.angle, 300),
    links: str(o.links, 1000),
    tone: str(o.tone, 120),
    audience: str(o.audience, 200),
    cta: str(o.cta, 200),
  };
}

// Writes a first draft or iterates on a post. Returns text only; nothing is published.
export const POST = (request: Request) =>
  handle(async () => {
    await context(request);
    setMockRequested(request);
    const input = (await readInput(request)) as Record<string, unknown>;
    const mode = (input.mode === 'iterate' ? 'iterate' : 'generate') as AiMode;
    const inputs = readInputs(input.inputs);
    const current = str(input.current, 10000);
    const instruction = str(input.instruction, 500);
    const channel = str(input.channel, 60) || 'X';
    if (mode === 'generate' && !inputs.topic.trim() && !current.trim())
      throw new ApiError(400, 'missing_topic', 'Add a topic or some text first.');
    if (mode === 'iterate' && !current.trim())
      throw new ApiError(400, 'missing_post', 'Write or generate a post before iterating.');
    const result = await writeDraft({ mode, inputs, current, instruction, channel });
    return respond({ ...result, mode, dryRunOnly: true, liveAllowed: false });
  });
