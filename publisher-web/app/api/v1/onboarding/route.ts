import { handle } from '../../../../lib/server/context';
import {
  getOnboardingStatus,
  updateOnboardingState,
} from '../../../../lib/server/onboarding';

export const dynamic = 'force-dynamic';

export const GET = (request: Request) =>
  handle(() => getOnboardingStatus(request));

export const PATCH = (request: Request) =>
  handle(() => updateOnboardingState(request));

export const POST = (request: Request) =>
  handle(() => updateOnboardingState(request));
