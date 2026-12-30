import { handle } from '../../../../../lib/server/context';
import { previewEvergreenSchedule } from '../../../../../lib/server/evergreen-windows';

export const dynamic = 'force-dynamic';

export const POST = (request: Request) =>
  handle(() => previewEvergreenSchedule(request));
