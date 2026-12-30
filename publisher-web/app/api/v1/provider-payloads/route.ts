import { handle, respond, ApiError } from '../../../../lib/server/context';
import { context } from '../../../../lib/server/context';
import { readInput } from '../../../../lib/server/drafts';
import { buildSocialProviderPayload, socialProviderDocs, type SocialProviderId } from '../../../../lib/social-provider-adapters';
export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handle(async () => { await context(request); return respond({ providers: socialProviderDocs, dryRunOnly: true, liveAllowed: false }); });
export const POST = (request: Request) => handle(async () => {
  await context(request);
  const input = (await readInput(request)) as { provider?: string; text?: string; channels?: unknown; envVarName?: string; scheduledAt?: string | null };
  if (!input.provider || !(input.provider in socialProviderDocs)) throw new ApiError(400, 'unknown_provider', 'Choose upload_post, zernio or buffer.');
  const channels = Array.isArray(input.channels) ? input.channels.filter((c): c is string => typeof c === 'string') : [];
  return respond(buildSocialProviderPayload(input.provider as SocialProviderId, { text: typeof input.text === 'string' ? input.text : '', channels, envVarName: input.envVarName, scheduledAt: input.scheduledAt ?? null }));
});
