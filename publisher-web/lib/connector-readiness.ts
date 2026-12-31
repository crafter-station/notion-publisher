/** Readiness checks inspect environment variable names only. */
export type DryRunReadiness = 'ready' | 'missing-config' | 'not-applicable';

export type DryRunReadinessInput = {
  capabilityMode: string;
  missingEnvVars: readonly string[];
};

export function resolveDryRunReadiness({
  capabilityMode,
  missingEnvVars,
}: DryRunReadinessInput): DryRunReadiness {
  if (capabilityMode === 'stub_only' || capabilityMode === 'manual') return 'not-applicable';
  if (capabilityMode === 'discover_only') {
    return 'ready';
  }
  return missingEnvVars.length === 0 ? 'ready' : 'missing-config';
}

export type NotionReadiness = {
  dryRunReadiness: 'ready' | 'missing-config';
  requiredEnvVars: string[];
  missingEnvVars: string[];
  mode: 'live-read-configured' | 'fixture-fallback';
  writeback: 'blocked';
};

export const NOTION_REQUIRED_ENV_VARS = [
  'NOTION_TOKEN',
  'NOTION_DATABASE_ID',
] as const;

function present(bindings: Record<string, unknown>, key: string): boolean {
  const value = bindings[key];
  return typeof value === 'string' && value.trim().length > 0;
}

export function resolveNotionReadiness(
  bindings: Record<string, unknown>,
): NotionReadiness {
  const missingEnvVars = NOTION_REQUIRED_ENV_VARS.filter(
    (key) => !present(bindings, key),
  );
  const configured = missingEnvVars.length === 0;
  return {
    dryRunReadiness: configured ? 'ready' : 'missing-config',
    requiredEnvVars: [...NOTION_REQUIRED_ENV_VARS],
    missingEnvVars,
    mode: configured ? 'live-read-configured' : 'fixture-fallback',
    writeback: 'blocked',
  };
}
