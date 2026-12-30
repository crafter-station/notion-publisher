import { handle } from '../../../../../lib/server/context';
import {
  deleteEvergreenRule,
  updateEvergreenRule,
} from '../../../../../lib/server/evergreen-windows';

export const dynamic = 'force-dynamic';

export const PATCH = (
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) => handle(async () => updateEvergreenRule(request, (await params).id));

export const DELETE = (
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) => handle(async () => deleteEvergreenRule(request, (await params).id));
