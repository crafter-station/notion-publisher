import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const base = process.env.OPEN_PUBLISHER_TEST_URL || 'http://localhost:3000';
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
const headers = { cookie: login.headers.get('set-cookie').split(';')[0], origin: base, 'Content-Type': 'application/json' };
assert.equal((await fetch(base + '/api/v1/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Connection: 'close' }, body: '{}' })).status, 401);
// Isolate deliberately rejected requests: the local dev transport can leave
// their request body on a reused HTTP/1 connection and return an empty 400 later.
const tokens=[];
try {
 for (const access of ['read', 'write']) {
  const issued=await fetch(base+'/api/v1/tokens',{method:'POST',headers,body:JSON.stringify({name:'HTTP MCP fixture',access})});assert.equal(issued.status,201);const token=await issued.json();tokens.push(token);
  const client=new Client({name:'open-publisher-http-test',version:'1.0.0'});
  try {
   await client.connect(new StreamableHTTPClientTransport(new URL(base+'/api/v1/mcp'),{requestInit:{headers:{Authorization:'Bearer '+token.token}}}));
   const tools=await client.listTools();assert.equal(tools.tools.length,42);
   const [listTeam, inviteTeam, removeTeam] = tools.tools.slice(38, 41);
   assert.deepEqual(listTeam.inputSchema.properties, {});
   assert.deepEqual(inviteTeam.inputSchema.properties.role.enum, ['editor', 'approver']);
   for (const tool of [inviteTeam, removeTeam]) {
    assert.equal(tool.inputSchema.properties.email.format, 'email');
    assert.equal(tool.inputSchema.properties.email.maxLength, 254);
   }
   for(const name of ['list_connectors','list_routing_rules','list_campaign_presets','list_content_snippets','list_queue','list_approvals','list_media_assets']) {
    const response=await client.callTool({name,arguments:{}});assert(!response.isError);assert(Array.isArray(response.structuredContent.items));
   }
   for(const name of ['list_approvals','preflight_draft','probe_connector_health','list_routing_rules','list_campaign_presets','list_content_snippets','get_publisher_analytics','get_safety_audit','export_campaign_handoff','preview_notion_publisher_bridge','list_evergreen_and_windows','simulate_evergreen_schedule','list_media_assets','list_team_members']) assert.equal(tools.tools.find(t=>t.name===name).annotations.readOnlyHint,true);
   assert.equal(tools.tools.find(t=>t.name==='invite_team_member').annotations.readOnlyHint,false);
   assert.equal(tools.tools.find(t=>t.name==='invite_team_member').annotations.destructiveHint,false);
   assert.equal(tools.tools.find(t=>t.name==='remove_team_member').annotations.readOnlyHint,false);
   assert.equal(tools.tools.find(t=>t.name==='remove_team_member').annotations.destructiveHint,true);
   const handoffRes=await client.callTool({name:'export_campaign_handoff',arguments:{format:'markdown'}});assert(!handoffRes.isError);assert.equal(handoffRes.structuredContent.dryRunOnly,undefined);assert.equal(handoffRes.structuredContent.liveGate,undefined);assert.equal(handoffRes.structuredContent.liveAllowed,undefined);assert.equal(handoffRes.structuredContent.timezone,'America/Lima');assert(handoffRes.structuredContent.markdown.includes('Campaign Preview Handoff Checklist'));
   const probeRes=await client.callTool({name:'probe_connector_health',arguments:{}});assert(!probeRes.isError);assert.equal(probeRes.structuredContent.liveGate,undefined);assert.equal(probeRes.structuredContent.liveAllowed,undefined);assert.equal(probeRes.structuredContent.externalMutationsPerformed,false);assert.equal(probeRes.structuredContent.items.length, 31);
   const probeOne=await client.callTool({name:'probe_connector_health',arguments:{connectorId:'postiz'}});assert(!probeOne.isError);assert.equal(probeOne.structuredContent.items.length,1);assert.equal(probeOne.structuredContent.items[0].connectorId,'postiz');
   const safetyRes=await client.callTool({name:'get_safety_audit',arguments:{}});assert(!safetyRes.isError);assert.equal(safetyRes.structuredContent.dryRunEnforced,undefined);assert.equal(safetyRes.structuredContent.globalLiveGate,undefined);assert.equal(safetyRes.structuredContent.livePublishAllowed,undefined);assert.equal(safetyRes.structuredContent.connectors.total, 31);assert.equal(safetyRes.structuredContent.mcp.toolCount,42);
   const bridgeRes=await client.callTool({name:'preview_notion_publisher_bridge',arguments:{fixtureId:'fixture-release-digest'}});assert(!bridgeRes.isError);assert.equal(bridgeRes.structuredContent.collection,'collection://23bda243-5b46-81f8-9470-000b99ae1182');assert.equal(bridgeRes.structuredContent.notionWritten,false);assert.equal(bridgeRes.structuredContent.previewOnly,true);assert.equal(bridgeRes.structuredContent.protectedInvariants.xPostSeparateFromTwitterPost,true);assert.equal(bridgeRes.structuredContent.selected.id,'fixture-release-digest');assert.equal(bridgeRes.structuredContent.selected.diff.diff.length,6);
   const analyticsRes=await client.callTool({name:'get_publisher_analytics',arguments:{range:'7d'}});assert(!analyticsRes.isError);assert.equal(analyticsRes.structuredContent.liveAllowed,undefined);assert.equal(analyticsRes.structuredContent.range,'7d');assert.equal(analyticsRes.structuredContent.dailySeries.length,7);assert.equal(analyticsRes.structuredContent.coverage.totalConnectors, 31);
   const refused=await fetch(base+'/api/v1/approvals',{method:'POST',headers:{Authorization:'Bearer '+token.token,'Content-Type':'application/json',Connection:'close'},body:JSON.stringify({draftId:crypto.randomUUID(),channelId:'X',campaignLabel:'Test',status:'approved_once'})});
   assert.equal(refused.status,403);
   const preflight=await client.callTool({name:'preflight_draft',arguments:{id:crypto.randomUUID(),channels:['X']}});
   assert.equal(JSON.parse(preflight.content[0].text).error.code,'draft_not_found');
   const removed = await client.callTool({name:'delete_unused_media_asset',arguments:{id:crypto.randomUUID()}});
   assert.equal(removed.isError,true);
   assert.equal(JSON.parse(removed.content[0].text).error.code,access==='read'?'token_read_only':'media_not_found');
   const deniedRun=await client.callTool({name:'orchestrate_draft',arguments:{id:crypto.randomUUID(),channels:['X']}});
   assert.equal(JSON.parse(deniedRun.content[0].text).error.code,access==='read'?'token_read_only':'draft_not_found');
   const catalog=await client.callTool({name:'publisher_list_channels',arguments:{}});assert(!catalog.isError);assert.equal(JSON.parse(catalog.content[0].text).items.length,58);
   const pushTool=tools.tools.find(t=>t.name==='publisher_push_notion');assert(pushTool);assert.equal(pushTool.annotations.readOnlyHint,false);assert.equal(pushTool.annotations.openWorldHint,true);assert(pushTool.inputSchema.required.includes('remoteEditedAt'));
   const missing=await client.callTool({name:'publisher_push_notion',arguments:{id:'nonexistent-mcp-fixture',revision:1,remoteEditedAt:'2026-09-14T00:00:00.000Z'}});assert.equal(missing.isError,true);assert.equal(JSON.parse(missing.content[0].text).error.code,access==='read'?'token_read_only':'notion_link_missing');
   const recoveryTool=tools.tools.find(t=>t.name==='publisher_reconcile_notion');assert(recoveryTool);assert.equal(recoveryTool.annotations.readOnlyHint,false);
   const recovery=await client.callTool({name:'publisher_reconcile_notion',arguments:{id:'nonexistent-mcp-fixture',attemptId:'00000000-0000-4000-8000-000000000000',remoteEditedAt:'2026-09-14T00:00:00.000Z',action:'confirm'}});assert.equal(recovery.isError,true);assert.equal(JSON.parse(recovery.content[0].text).error.code,access==='read'?'token_read_only':'notion_attempt_missing');
   const sets=await client.callTool({name:'publisher_list_sets',arguments:{}});assert(!sets.isError);
   const setInput={id:crypto.randomUUID(),name:'Private MCP set fixture',accounts:[{provider:'typefully',accountId:'123:x'}]};
   const newSet=await client.callTool({name:'publisher_create_set',arguments:setInput});
   if(access==='read'){assert(newSet.isError);assert.equal(JSON.parse(newSet.content[0].text).error.code,'token_read_only');}
   else {assert(!newSet.isError);const replay=await client.callTool({name:'publisher_create_set',arguments:setInput});assert(!replay.isError);assert.equal(JSON.parse(replay.content[0].text).revision,1);const readSet=await client.callTool({name:'publisher_get_set',arguments:{id:setInput.id}});assert(!readSet.isError);const verified=await client.callTool({name:'publisher_verify_set',arguments:{id:setInput.id}});assert(!verified.isError);assert.equal(JSON.parse(verified.content[0].text).publicationAuthorized,false);const change=await client.callTool({name:'publisher_update_set',arguments:{...setInput,revision:1,name:'Updated MCP set fixture'}});assert(!change.isError);assert.equal(JSON.parse(change.content[0].text).revision,2);}
   const session=await client.callTool({name:'publisher_session',arguments:{}});assert(!session.isError);
   const created=await client.callTool({name:'publisher_create_draft',arguments:{title:'HTTP MCP test fixture',body:'Protocol test',publicationSet:{id:setInput.id,revision:2},channelSettings:{reddit_subreddit:'test',reddit_kind:'self'},versions:{X:'HTTP draft'}}});
   if(access==='read'){assert.equal(created.isError,true);assert.equal(JSON.parse(created.content[0].text).error.code,'token_read_only');}
   else {
    assert(!created.isError);const draft=JSON.parse(created.content[0].text);
    const fetched=await client.callTool({name:'publisher_get_draft',arguments:{id:draft.id}});assert(!fetched.isError);assert.equal(JSON.parse(fetched.content[0].text).body,'Protocol test');assert.equal(JSON.parse(fetched.content[0].text).publicationSet.id,setInput.id);assert.equal(JSON.parse(fetched.content[0].text).publicationSet.revision,2);assert.deepEqual(JSON.parse(fetched.content[0].text).channelSettings,{reddit_subreddit:'test',reddit_kind:'self'});
    const preview=await client.callTool({name:'orchestrate_draft',arguments:{id:draft.id,channels:['X']}});
    assert(!preview.isError);assert.equal(preview.structuredContent.run.mode,'dry_run');
    const stale=await client.callTool({name:'publisher_update_draft',arguments:{id:draft.id,revision:900,title:'Stale',body:'Stale',versions:{}}});assert.equal(stale.isError,true);assert.equal(JSON.parse(stale.content[0].text).error.code,'revision_conflict');
   }
  } finally { await client.close(); }
 }
 const cross=await fetch(base+'/api/v1/mcp',{method:'POST',headers:{Authorization:'Bearer '+tokens[1].token,Origin:'https://untrusted.example','Content-Type':'application/json',Connection:'close'},body:'{}'});assert.equal(cross.status,403);
 console.log('HTTP MCP passed: initialization, forty-two tools, read/write scopes, authenticated persistence, revision conflict and Origin rejection.');
} finally {for(const t of tokens){const cleanup=await fetch(base+'/api/v1/tokens/'+t.id,{method:'DELETE',headers:{cookie:headers.cookie,origin:base}});const receipt=await cleanup.text();assert.equal(cleanup.status,200,receipt.slice(0,300));}}
