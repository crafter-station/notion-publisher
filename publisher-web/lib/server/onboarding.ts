// Workspace-scoped first-run onboarding state and automatic setup detection.
// Stores non-secret onboarding completion/skip flags and chosen agent in D1.
// Never reads or returns credential values (env var NAMES only).
import { ApiError, context, respond } from './context';
import { readInput } from './drafts';
import { ensureBrands, listBrands } from './brands';
import { loadInstances } from './provider-instances';
import { detectAgentClis, mockScenarioFromRequest } from './agent-cli';
import { isAgentCliId, type AgentCliId } from '../agent-cli-catalog';
import {
  shouldAutoRedirectToOnboarding,
  type OnboardingDetection,
  type OnboardingState,
  type OnboardingStatusPayload,
} from '../onboarding';

type OnboardingRow = {
  workspace_id: string;
  completed_at: string | null;
  skipped_at: string | null;
  chosen_agent: string | null;
  updated_at: string;
};

export async function ensureOnboardingTable(db: D1Database) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS onboarding_state (
        workspace_id text PRIMARY KEY NOT NULL,
        completed_at text,
        skipped_at text,
        chosen_agent text,
        updated_at text NOT NULL
      )`,
    )
    .run();
}

export async function readOnboardingState(
  db: D1Database,
  workspaceId: string,
): Promise<OnboardingState> {
  await ensureOnboardingTable(db);
  const row = await db
    .prepare(
      'SELECT workspace_id, completed_at, skipped_at, chosen_agent, updated_at FROM onboarding_state WHERE workspace_id=?',
    )
    .bind(workspaceId)
    .first<OnboardingRow>();
  const chosenAgent: AgentCliId | null =
    row?.chosen_agent && isAgentCliId(row.chosen_agent)
      ? row.chosen_agent
      : null;
  return {
    completedAt: row?.completed_at ?? null,
    skippedAt: row?.skipped_at ?? null,
    chosenAgent,
  };
}

async function buildStatus(
  db: D1Database,
  workspaceId: string,
  request: Request,
): Promise<OnboardingStatusPayload> {
  await ensureBrands(db, workspaceId);
  const [state, brands, instances, agentDetection] = await Promise.all([
    readOnboardingState(db, workspaceId),
    listBrands(db, workspaceId),
    loadInstances(db, workspaceId),
    detectAgentClis(mockScenarioFromRequest(request)),
  ]);

  const configuredProviders = instances.filter((i) => i.health === 'configured');
  const missingEnvProviders = instances.filter((i) => i.health === 'missing_env');
  const installedAgents = agentDetection.agents.filter((a) => a.installed);
  const loggedInAgents = agentDetection.agents.filter((a) => a.login === 'logged-in');

  const detected: OnboardingDetection = {
    brands: {
      count: brands.length,
      items: brands.map((b) => ({
        id: b.id,
        name: b.name,
        handle: b.handle,
        routeCount: b.routes.length,
      })),
    },
    providers: {
      total: instances.length,
      configured: configuredProviders.length,
      missingEnv: missingEnvProviders.length,
      items: instances.map((i) => ({
        id: i.id,
        provider: i.provider,
        providerLabel: i.providerLabel,
        label: i.label,
        envVarName: i.envVarName,
        health: i.health,
      })),
    },
    agents: {
      runtime: agentDetection.runtime,
      installed: installedAgents.length,
      loggedIn: loggedInAgents.length,
      items: agentDetection.agents,
    },
  };

  const shouldRedirect = shouldAutoRedirectToOnboarding({
    state,
    hasLoggedInAgent: loggedInAgents.length > 0,
    hasConfiguredProvider: configuredProviders.length > 0,
  });

  return { state, detected, shouldRedirect };
}

export async function getOnboardingStatus(request: Request) {
  const ctx = await context(request);
  return respond(await buildStatus(ctx.db, ctx.workspaceId, request));
}

export async function updateOnboardingState(request: Request) {
  const ctx = await context(request, true);
  await ensureOnboardingTable(ctx.db);
  const current = await readOnboardingState(ctx.db, ctx.workspaceId);
  const input = (await readInput(request)) as Record<string, unknown>;

  const action = input.action;
  if (
    action !== undefined &&
    action !== 'complete' &&
    action !== 'skip' &&
    action !== 'reset'
  ) {
    throw new ApiError(
      400,
      'invalid_onboarding_action',
      'action must be complete, skip, or reset.',
    );
  }

  let nextChosen: AgentCliId | null = current.chosenAgent;
  if (Object.hasOwn(input, 'chosenAgent')) {
    if (input.chosenAgent === null || input.chosenAgent === '') {
      nextChosen = null;
    } else if (
      typeof input.chosenAgent === 'string' &&
      isAgentCliId(input.chosenAgent)
    ) {
      nextChosen = input.chosenAgent;
    } else {
      throw new ApiError(
        400,
        'invalid_agent',
        'chosenAgent must be claude, codex, gemini, or null.',
      );
    }
  }

  const now = new Date().toISOString();
  let nextCompleted = current.completedAt;
  let nextSkipped = current.skippedAt;

  if (action === 'complete') {
    nextCompleted = now;
    nextSkipped = null;
  } else if (action === 'skip') {
    nextSkipped = now;
  } else if (action === 'reset') {
    nextCompleted = null;
    nextSkipped = null;
    if (!Object.hasOwn(input, 'chosenAgent')) {
      nextChosen = null;
    }
  }

  await ctx.db
    .prepare(
      `INSERT INTO onboarding_state (workspace_id, completed_at, skipped_at, chosen_agent, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(workspace_id) DO UPDATE SET
         completed_at = excluded.completed_at,
         skipped_at = excluded.skipped_at,
         chosen_agent = excluded.chosen_agent,
         updated_at = excluded.updated_at`,
    )
    .bind(ctx.workspaceId, nextCompleted, nextSkipped, nextChosen, now)
    .run();

  return respond(await buildStatus(ctx.db, ctx.workspaceId, request));
}
