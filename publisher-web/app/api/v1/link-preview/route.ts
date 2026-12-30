import { handle } from '../../../../lib/server/context';
import { linkPreview } from '../../../../lib/server/link-preview';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  return handle(() => linkPreview(request));
}
