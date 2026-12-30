import { handle } from '../../../../../lib/server/context';
import { deleteCampaignPreset } from '../../../../../lib/server/campaign-presets';

export const dynamic = 'force-dynamic';
export const DELETE = (
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) => handle(async () => deleteCampaignPreset(request, (await params).id));
