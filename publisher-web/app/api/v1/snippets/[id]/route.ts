import { handle } from '../../../../../lib/server/context';
import { deleteContentSnippet } from '../../../../../lib/server/content-snippets';

export const dynamic = 'force-dynamic';
export const DELETE = (
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) => handle(async () => deleteContentSnippet(request, (await params).id));
