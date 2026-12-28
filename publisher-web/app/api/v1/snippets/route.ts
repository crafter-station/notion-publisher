import { handle } from '../../../../lib/server/context';
import {
  createContentSnippet,
  listContentSnippets,
} from '../../../../lib/server/content-snippets';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) =>
  handle(() => listContentSnippets(request));
export const POST = (request: Request) =>
  handle(() => createContentSnippet(request));
