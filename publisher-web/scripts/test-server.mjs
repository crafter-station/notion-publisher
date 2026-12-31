import { cpSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';

// Only copy application sources. Wrangler and Vite must never load the developer's
// credentials or share the database containing their drafts and scheduled posts.
export function testServer(root, base) {
  if (Number(new URL(base).port) < 3018) throw Error('Choose a test port >= 3018');
  const cwd = mkdtempSync(resolve(tmpdir(), 'publisher-test-'));
  for (const path of ['app','components','lib','hooks','public','db','drizzle','package.json','wrangler.local.json','vite.config.ts','tsconfig.json','next.config.ts','.openai/hosting.json']) {
    cpSync(resolve(root,path),resolve(cwd,path),{recursive:true});
  }
  symlinkSync(resolve(root,'node_modules'),resolve(cwd,'node_modules'),'dir');
  const env = {
    ...Object.fromEntries(['HOME','PATH','TMPDIR','LANG','CI','PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH','PLAYWRIGHT_BROWSERS_PATH'].flatMap(k=>process.env[k] ? [[k,process.env[k]]] : [])),
    OPEN_PUBLISHER_TEST_DIR:cwd, TEST_BASE_URL:base, OPEN_PUBLISHER_TEST_URL:base, PUBLISHER_TEST_BASE_URL:base,
    OPEN_PUBLISHER_PROVIDER_MOCK:'1', OPEN_PUBLISHER_AI_MOCK:'1',
    OPEN_PUBLISHER_AGENT_CLI_MOCK: process.env.OPEN_PUBLISHER_AGENT_CLI_MOCK || '1',
    OPEN_PUBLISHER_MOCK_KEYS:process.env.OPEN_PUBLISHER_MOCK_KEYS==='0'?'0':'1',
    OPEN_PUBLISHER_SCHEDULER_TOKEN:randomUUID(),
    OPEN_PUBLISHER_MASTER_KEY: process.env.OPEN_PUBLISHER_MASTER_KEY || randomBytes(32).toString('hex'),
    OPEN_PUBLISHER_DATA_DIR: cwd,
    WRANGLER_SEND_METRICS:'false', WRANGLER_WRITE_LOGS:'false',
  };
  execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','migrations','apply','DB','--local','--config','wrangler.local.json'],{cwd,env,stdio:['ignore','pipe','inherit']});
  process.once('exit',()=>{try{rmSync(cwd,{recursive:true,force:true});}catch{}});
  return {cwd,env};
}

export async function verifyIsolation(base,env) {
  const url=new URL(base);
  if(url.hostname!=='127.0.0.1'||url.protocol!=='http:'||Number(url.port)<3018) throw Error('Unsafe test server address.');
  if(env.OPEN_PUBLISHER_PROVIDER_MOCK!=='1'||!env.OPEN_PUBLISHER_SCHEDULER_TOKEN)
    throw Error('Use the isolated test runner.');
  const check=await fetch(base+'/api/v1/publications/tick',{method:'GET',redirect:'error',
    headers:{authorization:'Bearer '+env.OPEN_PUBLISHER_SCHEDULER_TOKEN}});
  if(check.status!==204) throw Error('Test transport not verified.');
}
