import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const cache = new Map();
async function load(url) {
  if (cache.has(url.href)) return cache.get(url.href);
  const source = await readFile(url, 'utf8');
  let js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  for (const match of js.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
    const dep = await load(new URL(match[1] + '.ts', url));
    js = js.replace(match[0], 'from ' + JSON.stringify(dep));
  }
  const data = 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
  cache.set(url.href, data);
  return data;
}

const root = new URL('../lib/', import.meta.url);
const { channel } = await import(await load(new URL('channel-labels.ts', root)));
const { envVarHumanLabel } = await import(await load(new URL('env-labels.ts', root)));
const {
  isConnectedAccount,
  quotaLine,
  readinessLabel,
  unlocksLine,
} = await import(await load(new URL('connect-status.ts', root)));

assert.equal(channel('GoogleBusinessProfile'), 'Google Business Profile');
assert.equal(envVarHumanLabel('COMPOSIO_REDDIT_CONNECTED_ACCOUNT_ID'), 'Composio Reddit connected account');
assert.equal(envVarHumanLabel('COMPOSIO_API_KEY'), 'API key');
assert.equal(unlocksLine(0), 'Unlocks no channels yet');
assert.equal(unlocksLine(3), 'Unlocks 3 channels');
assert.equal(quotaLine({ channelLimit: null, postLimit: null, period: 'plan' }, 3), 'No published quota');
assert.equal(quotaLine({ channelLimit: 5, postLimit: null, period: 'plan' }, 0), 'No unlocked channels yet');
assert.equal(readinessLabel(2, true), '2 missing vars');
assert.equal(readinessLabel(0, true), 'Configured');
assert.equal(
  isConnectedAccount({
    status: 'connected',
    credentialHints: [{ envVarName: 'ONCE_API_KEY', source: 'missing' }],
  }),
  false,
  'A missing key is never Connected',
);

console.log('PASS connect-status: one source of truth for labels, quota, and missing keys.');
