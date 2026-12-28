import { handle } from '../../../../lib/server/context';
import {
  clearDemoWorkspace,
  getDemoSeedStatus,
  seedDemoWorkspace,
} from '../../../../lib/server/demo-seed';

export const dynamic = 'force-dynamic';

export const GET = (request: Request) =>
  handle(() => getDemoSeedStatus(request));

export const POST = (request: Request) =>
  handle(() => seedDemoWorkspace(request));

export const DELETE = (request: Request) =>
  handle(() => clearDemoWorkspace(request));
