import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';
const source=(await readFile(new URL('../lib/channel-families.ts',import.meta.url),'utf8'))+'\n'+(await readFile(new URL('../lib/channel-order.ts',import.meta.url),'utf8'))+'\n'+(await readFile(new URL('../lib/postiz-integrations.ts',import.meta.url),'utf8'))+'\n'+(await readFile(new URL('../lib/channels.ts',import.meta.url),'utf8')).replace(/^import .*;$/mg,'').replace(/^export \{[^}]+\};$/mg,'');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {channelCatalog}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
assert.equal(channelCatalog.length,66);
assert.equal(new Set(channelCatalog.map(c=>c.id)).size,66);
assert(channelCatalog.every(c=>/^[a-zA-Z0-9_-]{1,80}$/.test(c.id)));
for(const id of ['X','LinkedIn','Instagram','YouTube','Reddit','Bluesky','Mastodon','Hashnode','Medium','Ghost','Substack','ProductHunt','HackerNews','Snapchat'])assert(channelCatalog.some(c=>c.id===id));
assert.deepEqual(channelCatalog.find(c=>c.id==='Snapchat').routes,['Zernio']);
assert.equal(channelCatalog.find(c=>c.name==='YouTube Music').id,'YouTubeMusic');
assert.equal(channelCatalog.find(c=>c.name==='Product Hunt').id,'ProductHunt');
assert.equal(channelCatalog.find(c=>c.name==='Hacker News').id,'HackerNews');
assert.deepEqual(Object.fromEntries(['Social','Events','Products','Music & podcasts','Newsletters','Live'].map(category=>[category,channelCatalog.filter(c=>c.category===category).length])),{'Social':41,'Events':4,'Products':11,'Music & podcasts':8,'Newsletters':2,'Live':0});
for (const id of ['Meetup','Partiful','ApplePodcasts','CrazyGames','Poki','Newgrounds','EpicGames','Snapchat']) {
  assert(channelCatalog.some((c) => c.id === id), id + ' in catalog');
}
const {familyMap,CHANNEL_FAMILIES}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const families=familyMap();
for (const channel of channelCatalog) {
  assert.equal(channel.family, families[channel.id], channel.id + ' family overlay');
  assert(CHANNEL_FAMILIES.includes(channel.family), channel.id + ' known family');
}
console.log('Channel catalog passed: all 66 destinations have unique API-compatible IDs; existing version keys preserved.');

const ids=new Set(channelCatalog.map(c=>c.id));
const {postizIntegrations}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
for(const integration of postizIntegrations){
 assert(ids.has(integration.channelId),`Missing destination for ${integration.id}`);
 assert(channelCatalog.find(c=>c.id===integration.channelId).routes.includes('Postiz'));
}
