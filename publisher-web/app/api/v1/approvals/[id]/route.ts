import { handle } from '../../../../../lib/server/context';
import { updateApproval } from '../../../../../lib/server/a3-approvals';
export const dynamic = 'force-dynamic';
export const PATCH = (
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) => handle(async () => updateApproval(request, (await params).id));
