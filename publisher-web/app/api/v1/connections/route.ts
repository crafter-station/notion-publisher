import { ApiError, context, handle, respond } from '../../../../lib/server/context';
import { connectionReaders as readers } from '../../../../lib/server/connection-readers';
import { runWithVault } from '../../../../lib/server/credential-resolver';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  return handle(async () => {
    const ctx = await context(request);
    const provider = new URL(request.url).searchParams.get('provider');
    if (provider !== null && !Object.hasOwn(readers, provider))
      throw new ApiError(400, 'invalid_provider', 'El proveedor no es válido.');
    const selected = provider === null
      ? Object.values(readers)
      : [readers[provider as keyof typeof readers]];
    const items = await runWithVault(ctx.db, ctx.workspaceId, () =>
      Promise.all(selected.map((read) => read())),
    );
    return respond({ items });
  });
}
