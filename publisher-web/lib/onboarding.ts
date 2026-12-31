import type { AgentCliId, AgentCliStatus } from './agent-cli-catalog';
import type { ProviderInstance } from './provider-instances';

export type OnboardingState = {
  completedAt: string | null;
  skippedAt: string | null;
  chosenAgent: AgentCliId | null;
};

export type OnboardingDetectedBrand = {
  id: string;
  name: string;
  handle: string;
  routeCount: number;
};

export type OnboardingDetectedProvider = {
  id: string;
  provider: string;
  providerLabel: string;
  label: string;
  envVarName: string;
  health: ProviderInstance['health'];
};

export type OnboardingDetection = {
  brands: {
    count: number;
    items: OnboardingDetectedBrand[];
  };
  providers: {
    total: number;
    configured: number;
    missingEnv: number;
    items: OnboardingDetectedProvider[];
  };
  agents: {
    runtime: 'node' | 'mock' | 'unavailable' | 'bridge';
    installed: number;
    loggedIn: number;
    items: AgentCliStatus[];
  };
};

export type OnboardingStatusPayload = {
  state: OnboardingState;
  detected: OnboardingDetection;
  shouldRedirect: boolean;
};

export const ONBOARDING_GUARDED_PATHS = [
  '/',
  '/queue',
  '/calendar',
  '/analytics',
] as const;

export function isOnboardingGuardedPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return (ONBOARDING_GUARDED_PATHS as readonly string[]).includes(pathname);
}

export function shouldAutoRedirectToOnboarding(input: {
  state: OnboardingState;
  hasLoggedInAgent: boolean;
  hasConfiguredProvider: boolean;
}): boolean {
  if (input.state.completedAt || input.state.skippedAt) return false;
  if (input.state.chosenAgent) return false;
  if (input.hasLoggedInAgent) return false;
  if (input.hasConfiguredProvider) return false;
  return true;
}
