import { handle } from '../../../../../lib/server/context';
import { updateDispatch } from '../../../../../lib/server/dispatch-queue';
export const dynamic = 'force-dynamic';
export const PATCH = (
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) => handle(async () => updateDispatch(request, (await params).id));
