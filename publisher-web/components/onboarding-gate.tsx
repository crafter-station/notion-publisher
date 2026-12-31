'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { isOnboardingGuardedPath } from '../lib/onboarding';
import { refreshOnboardingStatus, useOnboardingStatus } from '../lib/use-onboarding';

/**
 * Automatically routes first-run users to /onboarding when visiting a primary
 * workspace route and no local agent is logged in, no provider is configured,
 * and onboarding has neither been completed nor skipped.
 */
export function OnboardingGate() {
  const pathname = usePathname();
  const router = useRouter();
  const { status, loaded, unauthorized } = useOnboardingStatus();
  const redirectedRef = useRef(false);

  const guarded = isOnboardingGuardedPath(pathname);

  useEffect(() => {
    if (!guarded) {
      redirectedRef.current = false;
      return;
    }
    if (!loaded && !unauthorized) {
      void refreshOnboardingStatus();
    }
  }, [guarded, loaded, unauthorized]);

  useEffect(() => {
    if (!guarded || !loaded || !status) return;
    if (status.shouldRedirect && !redirectedRef.current) {
      redirectedRef.current = true;
      router.replace('/onboarding');
    } else if (!status.shouldRedirect) {
      redirectedRef.current = false;
    }
  }, [guarded, loaded, status, router]);

  return null;
}
