// Issue #132: Unit + API checks for automatic first-run onboarding state,
// detection, persistence, and brand-assigned source imports.
import assert from 'node:assert/strict';
import {
  isOnboardingGuardedPath,
  shouldAutoRedirectToOnboarding,
} from '../lib/onboarding';
import { base } from './local-test-url.mjs';

// 1) Pure unit tests for redirect decision logic
assert.equal(
  shouldAutoRedirectToOnboarding({
    state: { completedAt: null, skippedAt: null, chosenAgent: null },
    hasLoggedInAgent: false,
    hasConfiguredProvider: false,
  }),
  true,
  'Fresh workspace with no agent and no configured provider must auto-redirect',
);

assert.equal(
  shouldAutoRedirectToOnboarding({
    state: { completedAt: '2026-12-31T00:00:00.000Z', skippedAt: null, chosenAgent: null },
    hasLoggedInAgent: false,
    hasConfiguredProvider: false,
  }),
  false,
  'Completed onboarding must not redirect',
);

assert.equal(
  shouldAutoRedirectToOnboarding({
    state: { completedAt: null, skippedAt: '2026-12-31T00:00:00.000Z', chosenAgent: null },
    hasLoggedInAgent: false,
    hasConfiguredProvider: false,
  }),
  false,
  'Skipped onboarding must not redirect',
);

assert.equal(
  shouldAutoRedirectToOnboarding({
    state: { completedAt: null, skippedAt: null, chosenAgent: 'claude' },
    hasLoggedInAgent: false,
    hasConfiguredProvider: false,
  }),
  false,
  'Chosen agent must suppress auto-redirect',
);

assert.equal(
  shouldAutoRedirectToOnboarding({
    state: { completedAt: null, skippedAt: null, chosenAgent: null },
    hasLoggedInAgent: true,
    hasConfiguredProvider: false,
  }),
  false,
  'Detected logged-in local agent must suppress auto-redirect',
);

assert.equal(
  shouldAutoRedirectToOnboarding({
    state: { completedAt: null, skippedAt: null, chosenAgent: null },
    hasLoggedInAgent: false,
    hasConfiguredProvider: true,
  }),
  false,
  'Configured provider account must suppress auto-redirect',
);

for (const guarded of ['/', '/queue', '/calendar', '/analytics']) {
  assert.equal(isOnboardingGuardedPath(guarded), true, guarded + ' must be guarded');
}
for (const unguarded of ['/onboarding', '/connectors', '/agents', '/sources', '/settings', '/channels']) {
  assert.equal(isOnboardingGuardedPath(unguarded), false, unguarded + ' must not be guarded');
}

// 2) Live API checks against isolated local dev server (mock transport only)
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
const cookie = login.headers.get('set-cookie')?.split(';')[0];
assert(cookie, 'sign-in sets session cookie');

async function call(method, path, body, extraHeaders = {}) {
  const res = await fetch(base + '/api/v1/' + path, {
    method,
    headers: {
      cookie,
      origin: base,
      'content-type': 'application/json',
      ...extraHeaders,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, data: await res.json() };
}

// Reset state to clean fresh workspace first
const resetRes = await call('PATCH', 'onboarding', { action: 'reset' }, {
  'x-open-publisher-agent-cli-mock': 'none',
});
assert.equal(resetRes.status, 200);
assert.equal(resetRes.data.state.completedAt, null);
assert.equal(resetRes.data.state.skippedAt, null);
assert.equal(resetRes.data.state.chosenAgent, null);

// With no logged-in agent and no configured providers, shouldRedirect depends on configured providers
const configuredCount = resetRes.data.detected.providers.configured;
assert.equal(
  resetRes.data.shouldRedirect,
  configuredCount === 0,
  'shouldRedirect reflects absence of logged-in agent and configured providers',
);
assert(resetRes.data.detected.brands.count >= 3, 'detects seeded workspace brands');
const brandNames = resetRes.data.detected.brands.items.map((b) => b.name);
assert(brandNames.includes('TheVeller') && brandNames.includes('DistilledBrew') && brandNames.includes('Crafter Station'));

// Never exposes env values
const rawPayload = JSON.stringify(resetRes.data);
assert(!rawPayload.includes('sk-') && !rawPayload.includes('secret_'), 'onboarding payload never leaks secret values');

// With logged-in agent mock ('one'), shouldRedirect is false
const withAgent = await call('GET', 'onboarding', undefined, {
  'x-open-publisher-agent-cli-mock': 'one',
});
assert.equal(withAgent.status, 200);
assert.equal(withAgent.data.detected.agents.loggedIn, 1);
assert.equal(withAgent.data.shouldRedirect, false);

// Persist skip
const skipped = await call('PATCH', 'onboarding', { action: 'skip' }, {
  'x-open-publisher-agent-cli-mock': 'none',
});
assert.equal(skipped.status, 200);
assert(Boolean(skipped.data.state.skippedAt), 'skippedAt persisted');
assert.equal(skipped.data.shouldRedirect, false, 'skip suppresses redirect');

// Re-read persists skip
const afterSkip = await call('GET', 'onboarding', undefined, {
  'x-open-publisher-agent-cli-mock': 'none',
});
assert(Boolean(afterSkip.data.state.skippedAt));
assert.equal(afterSkip.data.shouldRedirect, false);

// Persist chosenAgent + complete
const completed = await call(
  'PATCH',
  'onboarding',
  { action: 'complete', chosenAgent: 'codex' },
  { 'x-open-publisher-agent-cli-mock': 'none' },
);
assert.equal(completed.status, 200);
assert(Boolean(completed.data.state.completedAt), 'completedAt persisted');
assert.equal(completed.data.state.skippedAt, null, 'complete clears skippedAt');
assert.equal(completed.data.state.chosenAgent, 'codex', 'chosenAgent persisted');
assert.equal(completed.data.shouldRedirect, false);

// Validation errors
const badAction = await call('PATCH', 'onboarding', { action: 'invalid' });
assert.equal(badAction.status, 400);
const badAgent = await call('PATCH', 'onboarding', { chosenAgent: 'unknown-agent' });
assert.equal(badAgent.status, 400);

// Brand assignment on Notion fixture import (Sources -> Composer flow)
const brands = (await call('GET', 'brands')).data.brands;
const distilled = brands.find((b) => b.name === 'DistilledBrew');
assert(distilled, 'DistilledBrew brand exists');
const bridge = await call('GET', 'notion/bridge');
assert.equal(bridge.status, 200);
const fixtureId = bridge.data.selected?.id || bridge.data.items?.[0]?.id;
assert(fixtureId, 'local Notion bridge fixture exists');
const imported = await call('POST', 'notion/import', {
  fixtureId,
  brandId: distilled.id,
});
assert.equal(imported.status, 201);
assert.equal(imported.data.brandId, distilled.id);
const draftBrand = await call('GET', 'drafts/' + imported.data.id + '/brand');
assert.equal(draftBrand.status, 200);
assert.equal(draftBrand.data.brandId, distilled.id, 'imported fixture draft is assigned to active brand');

// Clean up reset
await call('PATCH', 'onboarding', { action: 'reset' });

console.log(
  'Onboarding and brand source import checks passed: redirect rules, D1 persistence (skip/complete/reset/chosenAgent), detection summary, and Notion fixture brand assignment.',
);
