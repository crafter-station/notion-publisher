import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require = createRequire(process.cwd() + '/package.json');
const { build } = require('esbuild');
const built = await build({
  entryPoints:['lib/server/delivery.ts'],bundle:true,platform:'node',format:'esm',write:false,
  plugins:[{name:'fake-bindings',setup(b){
    b.onResolve({filter:/^(cloudflare:workers|next\/headers|next\/navigation)$/},args=>({path:args.path,namespace:'mock'}));
    b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:'export const env=globalThis.fixture,headers=()=>{},redirect=()=>{};'}));
  }}],
});
const env=globalThis.fixture={OPEN_PUBLISHER_PROVIDER_MOCK:'1',BUCKET:{async get(path){
 const [,workspaceId,assetId] = path.split('/');
 return {customMetadata:{workspaceId,assetId,declaredType:assetId==='video'?'video/mp4':'image/png'},size:1,body:Uint8Array.of(1)};
}}};
let network=0;
globalThis.fetch=()=>{network++;throw Error('Unexpected external request');};
const {resolveTarget,deliver}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].contents).toString('base64'));
const target=(channel,provider,event,selected)=>resolveTarget(null,'fixture',null,channel,provider,event,selected);
const event={title:'Demo',description:'Demo',start:'2031-12-31T13:00',end:'2031-12-31T14:00',timezone:'America/Lima',onlineUrl:'https://example.invalid',tickets:[{name:'Free',price:0,quantity:25,currency:'USD'}],eventbriteOrganizationId:'345',meetupGroupUrlname:'test'};
const content={title:'Demo',text:'Hello',mediaIds:[],settings:{reddit_subreddit:'example',lemmy_community:'example'}};
assert.equal((await target('X')).error,'Missing key: TYPEFULLY_API_KEY');
env.OPEN_PUBLISHER_MOCK_KEYS='1';
env.OPEN_PUBLISHER_MOCK_MISSING='POSTLY_WORKSPACE_ID';
assert.equal((await target('Instagram')).error,'Missing key: POSTLY_WORKSPACE_ID');
delete env.OPEN_PUBLISHER_MOCK_MISSING;
env.OPEN_PUBLISHER_MOCK_MULTIPLE='1';
for(const name of ['X','Instagram']) assert.match((await target(name)).error,/Multiple accounts/);
assert.equal((await target('X',undefined,undefined,'2:x')).accountId,'2');
assert.equal((await target('Instagram',undefined,undefined,'test-instagram2')).accountId,'test-instagram2');
env.OPEN_PUBLISHER_MOCK_MULTIPLE='';
for (const [channel,provider,mediaIds=[]] of [['X',undefined,['image']],['Instagram',undefined,['image']],['YouTube',undefined,['video']],['LumaEventPage'],['Eventbrite'],['Meetup'],['LinkedIn'],['Reddit'],['dailydev'],['Restream'],['Lemmy'],['Telegram','native_telegram'],['X','native_x'],['Devto'],['Mastodon','native_mastodon'],['Skool']]) {
 const resolved=await target(channel,provider,event);
 const outcome=await deliver('fixture',resolved,{...content,event,mediaIds});
 assert.equal(outcome.status,'sent',channel+': '+outcome.error);
 assert.ok(outcome.receipt);
}
for(const channel of ['HackerNews','Quora','Partiful','unknown']) assert.equal((await target(channel)).manual,true);
assert.match((await deliver('fixture',await target('Reddit'),{...content,mediaIds:['image']})).error,/unsupported/);
assert.match((await deliver('fixture',await target('Instagram'),content)).error,/requires attached/);
env.OPEN_PUBLISHER_MOCK_FAILURE='ambiguous';
assert.equal((await deliver('fixture',await target('X'),content)).status,'unknown');
env.OPEN_PUBLISHER_MOCK_FAILURE='rejected';
assert.equal((await deliver('fixture',await target('X'),content)).status,'failed');
assert.equal(network,0);
console.log('PASS provider delivery, media, selection, missing keys, failures and zero external fetch calls');
