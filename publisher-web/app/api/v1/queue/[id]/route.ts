import { handle } from '../../../../../lib/server/context';
import { inspectDispatch,updateDispatch } from '../../../../../lib/server/dispatch-queue';
export const dynamic = 'force-dynamic';
export const PATCH = (
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) => handle(async () => updateDispatch(request, (await params).id));

export const GET = (
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) => handle(async () => inspectDispatch(request, (await params).id));
