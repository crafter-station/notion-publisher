import { handle } from '../../../../lib/server/context';
import {
  listRoutingRules,
  saveRoutingRule,
} from '../../../../lib/server/routing-rules';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) =>
  handle(() => listRoutingRules(request));
export const PUT = (request: Request) => handle(() => saveRoutingRule(request));
