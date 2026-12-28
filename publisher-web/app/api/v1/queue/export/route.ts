import { handle } from '../../../../../lib/server/context';
import { exportQueueHandoff } from '../../../../../lib/server/dispatch-queue';

export const dynamic = 'force-dynamic';

export const GET = (request: Request) =>
  handle(async () => exportQueueHandoff(request));
