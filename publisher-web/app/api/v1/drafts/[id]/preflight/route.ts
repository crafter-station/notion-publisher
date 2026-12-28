import { handle } from '../../../../../../lib/server/context';
import { createDispatch } from '../../../../../../lib/server/dispatch-queue';
export const dynamic = 'force-dynamic';
export const POST = (
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) => handle(async () => createDispatch(request, (await params).id, true));
