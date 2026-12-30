import { context, handle, respond } from '../../../../../lib/server/context';
import { aiProviderStatus, testAiProvider } from '../../../../../lib/server/ai-providers';

export const dynamic = 'force-dynamic';

// Reports which AI provider is active. Never returns key values.
export const GET = (request: Request) =>
  handle(async () => {
    await context(request);
    return respond({ ...aiProviderStatus(), dryRunOnly: true });
  });

// Health test. Calls the active provider once when a key is configured.
export const POST = (request: Request) =>
  handle(async () => {
    await context(request);
    return respond({ ...(await testAiProvider()), dryRunOnly: true });
  });
