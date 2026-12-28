import { handle } from '../../../../lib/server/context';
import {
  listApprovals,
  createApproval,
} from '../../../../lib/server/a3-approvals';
export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handle(() => listApprovals(request));
export const POST = (request: Request) => handle(() => createApproval(request));
