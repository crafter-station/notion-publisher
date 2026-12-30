import { handle } from '../../../../lib/server/context';
import {
  createEvergreenRule,
  listEvergreenRules,
} from '../../../../lib/server/evergreen-windows';

export const dynamic = 'force-dynamic';

export const GET = (request: Request) =>
  handle(() => listEvergreenRules(request));

export const POST = (request: Request) =>
  handle(() => createEvergreenRule(request));
