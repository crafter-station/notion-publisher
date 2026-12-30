import { handle } from '../../../../lib/server/context';
import {
  createCampaignPreset,
  listCampaignPresets,
} from '../../../../lib/server/campaign-presets';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) =>
  handle(() => listCampaignPresets(request));
export const POST = (request: Request) =>
  handle(() => createCampaignPreset(request));
