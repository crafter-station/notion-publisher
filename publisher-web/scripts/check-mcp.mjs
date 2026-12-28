import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
const base=process.env.OPEN_PUBLISHER_TEST_URL || 'http://localhost:3000';
const login=await fetch(base+'/signin-with-chatgpt?return_to=/',{redirect:'manual'});
assert(login.headers.get('set-cookie'),'Start this Site dev server and set OPEN_PUBLISHER_TEST_URL to its local URL.');
const headers={cookie:login.headers.get('set-cookie').split(';')[0],origin:base,'Content-Type':'application/json'};
const response=await fetch(base+'/api/v1/tokens',{method:'POST',headers,body:JSON.stringify({name:'MCP integration test',access:'write'})});
assert.equal(response.status,201);const token=await response.json();
const client=new Client({name:'open-publisher-test',version:'1.0.0'});
try {
 await client.connect(new StdioClientTransport({command:process.execPath,args:['scripts/open-publisher-mcp.mjs'],env:{...process.env,OPEN_PUBLISHER_URL:base,OPEN_PUBLISHER_TOKEN:token.token}}));
 const list=await client.listTools();assert.equal(list.tools.length,34);
 const handoffTool=list.tools.find(t=>t.name==='export_campaign_handoff');assert(handoffTool);assert.equal(handoffTool.annotations.readOnlyHint,true);
 const handoffRes=await client.callTool({name:'export_campaign_handoff',arguments:{format:'markdown'}});assert(!handoffRes.isError);const handoffData=JSON.parse(handoffRes.content[0].text);assert.equal(handoffData.dryRunOnly,true);assert.equal(handoffData.liveGate,'off');assert.equal(handoffData.liveAllowed,false);assert.equal(handoffData.timezone,'America/Lima');assert.equal(typeof handoffData.markdown,'string');assert(handoffData.markdown.includes('DRY-RUN ONLY'));
 const probeTool=list.tools.find(t=>t.name==='probe_connector_health');assert(probeTool);assert.equal(probeTool.annotations.readOnlyHint,true);
 const probeRes=await client.callTool({name:'probe_connector_health',arguments:{}});assert(!probeRes.isError);const probeData=JSON.parse(probeRes.content[0].text);assert.equal(probeData.liveGate,'dry-run');assert.equal(probeData.liveAllowed,false);assert.equal(probeData.externalMutationsPerformed,false);assert.equal(probeData.items.length,27);
 const probePostiz=await client.callTool({name:'probe_connector_health',arguments:{connectorId:'postiz'}});assert(!probePostiz.isError);const probePostizData=JSON.parse(probePostiz.content[0].text);assert.equal(probePostizData.items.length,1);assert.equal(probePostizData.items[0].connectorId,'postiz');assert.equal(probePostizData.items[0].postizDiscovery.method,'GET');
 const safetyTool=list.tools.find(t=>t.name==='get_safety_audit');assert(safetyTool);assert.equal(safetyTool.annotations.readOnlyHint,true);
 const safetyRes=await client.callTool({name:'get_safety_audit',arguments:{}});assert(!safetyRes.isError);const safetyData=JSON.parse(safetyRes.content[0].text);assert.equal(safetyData.dryRunEnforced,true);assert.equal(safetyData.globalLiveGate,'off');assert.equal(safetyData.livePublishAllowed,false);assert.equal(safetyData.connectors.total,27);assert.equal(safetyData.mcp.toolCount,34);
 const snippetsTool=list.tools.find(t=>t.name==='list_content_snippets');assert(snippetsTool);assert.equal(snippetsTool.annotations.readOnlyHint,true);
 const snippetsRes=await client.callTool({name:'list_content_snippets',arguments:{}});assert(!snippetsRes.isError);const snippetsData=JSON.parse(snippetsRes.content[0].text);assert.equal(snippetsData.liveAllowed,false);assert(snippetsData.items.length>=3);
 const bridgeTool=list.tools.find(t=>t.name==='preview_notion_publisher_bridge');assert(bridgeTool);assert.equal(bridgeTool.annotations.readOnlyHint,true);
 const bridgeRes=await client.callTool({name:'preview_notion_publisher_bridge',arguments:{fixtureId:'fixture-launch-thread'}});assert(!bridgeRes.isError);const bridgeData=JSON.parse(bridgeRes.content[0].text);assert.equal(bridgeData.collection,'collection://23bda243-5b46-81f8-9470-000b99ae1182');assert.equal(bridgeData.notionWritten,false);assert.equal(bridgeData.previewOnly,true);assert.deepEqual(bridgeData.invariants,{'X Post':true,'Twitter Post':true,'Postly Plan':true});assert.equal(bridgeData.selected.diff.diff.length,6);
 const analytics=await client.callTool({name:'get_publisher_analytics',arguments:{range:'7d'}});assert(!analytics.isError);const analyticsData=JSON.parse(analytics.content[0].text);assert.equal(analyticsData.liveAllowed,false);assert.equal(analyticsData.coverage.totalConnectors,27);
 const push=list.tools.find(t=>t.name==='publisher_push_notion');assert(push);assert(push.inputSchema.required.includes('remoteEditedAt'));
 const missing=await client.callTool({name:'publisher_push_notion',arguments:{id:'nonexistent-stdio-fixture',revision:1,remoteEditedAt:'2026-09-14T00:00:00.000Z'}});assert.equal(missing.isError,true);assert.equal(JSON.parse(missing.content[0].text).error.code,'notion_link_missing');
 const connections=await client.callTool({name:'publisher_list_connections',arguments:{}});assert(!connections.isError);assert(Array.isArray(JSON.parse(connections.content[0].text).items));
 const create=await client.callTool({name:'publisher_create_draft',arguments:{title:'MCP test fixture',body:'Agent-created content',channelSettings:{reddit_subreddit:'test',reddit_kind:'self'},versions:{X:'Agent channel text'}}});
 assert(!create.isError);const record=JSON.parse(create.content[0].text);
 const get=await client.callTool({name:'publisher_get_draft',arguments:{id:record.id}});assert(!get.isError);assert.equal(JSON.parse(get.content[0].text).body,'Agent-created content');assert.deepEqual(JSON.parse(get.content[0].text).channelSettings,{reddit_subreddit:'test',reddit_kind:'self'});
 const denied=await client.callTool({name:'publisher_update_draft',arguments:{id:record.id,revision:99,title:'Conflict',body:'Do not overwrite',versions:{}}});assert.equal(denied.isError,true);
 console.log('MCP stdio checks passed: tool discovery, authenticated create/read and actionable revision conflict.');
} finally {
 await client.close();
 assert.equal((await fetch(base+'/api/v1/tokens/'+token.id,{method:'DELETE',headers})).status,200);
}
