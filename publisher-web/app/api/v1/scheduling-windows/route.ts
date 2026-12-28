import { handle } from '../../../../lib/server/context';
import {
  listSchedulingWindows,
  upsertSchedulingWindow,
} from '../../../../lib/server/evergreen-windows';

export const dynamic = 'force-dynamic';

export const GET = (request: Request) =>
  handle(() => listSchedulingWindows(request));

export const PUT = (request: Request) =>
  handle(() => upsertSchedulingWindow(request));
