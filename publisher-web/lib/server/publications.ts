import { env } from 'cloudflare:workers';
import { z } from 'zod';
import { eventErrors, normalizeEvent } from '../event-fanout';
import { channelCopy } from '../postiz-versions';
import { channelCatalog } from '../channels';
import { ApiError, context, database, hashToken, respond } from './context';
import { readInput, serializeDraft } from './drafts';
import { deliver, resolveTarget, type DeliveryContent, type DeliveryTarget } from './delivery';
import { routeTargets } from './orchestrator';
import { runWithVault } from './credential-resolver';

const bindings = env as unknown as Record<string, string>;
const transport = bindings.OPEN_PUBLISHER_PROVIDER_MOCK === '1' ? 'test' : 'provider';
const command = z.union([
  z.strictObject({action:z.enum(['cancel','retry']),id:z.string(),confirmed:z.literal(true)}),
  z.strictObject({
    action:z.enum(['prepare','confirm']),
    draftId:z.uuid().optional(),revision:z.number().int().positive().optional(),
    event:z.record(z.string(),z.unknown()).optional(),
    targets:z.array(z.strictObject({channel:z.string().min(1).max(80),provider:z.string().max(80).optional()})).min(1).max(64),
    scheduledAt:z.iso.datetime({offset:true}).nullable().optional(),
    confirmation:z.string().optional(),
  }),
]);
type Snapshot = {
  draftId:string|null;
  revision:number|null;
  scheduledAt:string|null;
  provider?:string;
  selected?:string;
  target:DeliveryTarget;
  content:DeliveryContent;
};
type Row = {id:string; workspace_id:string; snapshot:string; status:string; error:string|null; receipt:string|null; attempt:number};

async function ensure(db:D1Database) {
  // No migration or read path from dispatch_runs. Only confirmation inserts here.
  await db.prepare(`CREATE TABLE IF NOT EXISTS publications (
    id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, transport TEXT NOT NULL,
    draft_id TEXT, confirmed_by TEXT NOT NULL, snapshot TEXT NOT NULL, due TEXT,
    status TEXT NOT NULL, attempt INTEGER NOT NULL DEFAULT 0, receipt TEXT, error TEXT,
    updated TEXT NOT NULL
  )`).run();
  await db.prepare('CREATE INDEX IF NOT EXISTS publications_due ON publications(transport,status,due)').run();
}

function item(row:Row) {
  const {target,content,scheduledAt}:Snapshot=JSON.parse(row.snapshot);
  const {channel,provider,account,brand}=target;
  return {id:row.id,draftId:(JSON.parse(row.snapshot) as Snapshot).draftId,brandId:target.brandId,title:content.title,channel,provider,account,brand,scheduledAt,
    status:row.status,error:row.error??undefined,receipt:row.receipt??undefined};
}

async function load(db:D1Database,workspace:string,id:string) {
  const row=await db.prepare('SELECT * FROM publications WHERE workspace_id=? AND transport=? AND id=?')
    .bind(workspace,transport,id).first<Row>();
  if(!row) throw new ApiError(404,'not_found','Publication not found.');
  return row;
}

async function send(db:D1Database,row:Row) {
  const {id,workspace_id:workspace,attempt}=row;
  const now=new Date().toISOString();
  // A crash after claiming must never requeue a potentially completed write.
  const claim=await db.prepare(`UPDATE publications SET status='sending',attempt=attempt+1,updated=?,error=NULL
    WHERE id=? AND status=? AND attempt=? AND transport=? AND (due IS NULL OR due<=?)`)
    .bind(now,id,row.status,attempt,transport,now).run();
  if(!claim.meta.changes) return;
  const snapshot:Snapshot=JSON.parse(row.snapshot);
  const {target,draftId,provider,content,selected}=snapshot;
  let result:Awaited<ReturnType<typeof deliver>>;
  try {
    const current=await runWithVault(db,workspace,()=>resolveTarget(db,workspace,draftId,target.channel,provider,content.event,selected));
    if(JSON.stringify(current)!==JSON.stringify(target)) {
      result={status:'failed',error:'Account or brand route changed. Review and confirm again.'};
    } else {
      result=await runWithVault(db,workspace,()=>deliver(workspace,target,content));
    }
  } catch {
    result={status:'unknown',error:'Delivery could not be verified. Check the provider before posting again.'};
  }
  await db.prepare("UPDATE publications SET status=?,receipt=?,error=?,updated=? WHERE id=? AND status='sending'")
    .bind(result.status,result.receipt??null,result.error??null,new Date().toISOString(),id).run();
}

export async function tick(request:Request) {
  const token=bindings.OPEN_PUBLISHER_SCHEDULER_TOKEN;
  if(!token || request.headers.get('authorization')!=='Bearer '+token)
    throw new ApiError(403,'forbidden','Scheduler authorization required.');
  const db=database();
  await ensure(db);
  const due=await db.prepare("SELECT * FROM publications WHERE transport=? AND status='scheduled' AND due<=? ORDER BY due LIMIT 10")
    .bind(transport,new Date().toISOString()).all<Row>();
  for(const row of due.results) await send(db,row);
  return respond({checked:due.results.length});
}

export async function publications(request:Request) {
  const write=request.method==='POST';
  const {db,workspaceId:workspace,role,userId}=await context(request,write);
  if(write && role==='approver') throw new ApiError(403,'editor_required','Editing access required.');
  await ensure(db);
  if(!write){
    const draft=new URL(request.url).searchParams.get('draftId');
    const rows=await db.prepare('SELECT * FROM publications WHERE workspace_id=? AND transport=? AND (? IS NULL OR draft_id=?) ORDER BY updated DESC LIMIT 200')
      .bind(workspace,transport,draft,draft).all<Row>();
    return respond({items:rows.results.map(item)});
  }
  const parsed=command.safeParse(await readInput(request));
  if(!parsed.success) throw new ApiError(400,'invalid_command','Invalid publication request.');
  const input=parsed.data;
  if('id' in input){
    const row=await load(db,workspace,input.id);
    if(input.action==='cancel' && row.status==='scheduled'){
      const canceled=await db.prepare("UPDATE publications SET status='canceled',updated=? WHERE id=? AND status='scheduled'")
        .bind(new Date().toISOString(),row.id).run();
      if(!canceled.meta.changes) throw new ApiError(409,'claimed','Delivery already started.');
    } else if(input.action==='retry' && row.status==='failed'){
      await send(db,row);
    } else throw new ApiError(409,'invalid_transition','This action is unavailable for the current delivery status.');
    return respond({items:[item(await load(db,workspace,row.id))]});
  }
  if(Boolean(input.event)===Boolean(input.draftId) || new Set(input.targets.map(t=>t.channel)).size!==input.targets.length)
    throw new ApiError(400,'invalid_selection','Choose one source and unique channels.');
  const scheduledAt=input.scheduledAt ? new Date(input.scheduledAt).toISOString() : null;
  if(scheduledAt && Date.parse(scheduledAt)<=Date.now()) throw new ApiError(400,'invalid_schedule','Choose a future time.');
  const draftId=input.draftId??null;
  const event=input.event ? normalizeEvent(input.event) : undefined;
  const errors=event ? eventErrors(event) : [];
  if(errors.length) throw new ApiError(400,'invalid_event',errors.join(' '));
  const record=draftId ? await db.prepare('SELECT * FROM drafts WHERE workspace_id=? AND id=?').bind(workspace,draftId).first<Record<string,unknown>>() : null;
  if(draftId && (!record || record.revision!==input.revision)) throw new ApiError(409,'draft_changed','Refresh the saved draft before publishing.');
  const draft=record ? serializeDraft(record) : null;
  const rows:Row[]=[];
  for(const {channel,provider} of input.targets){
    if(event ? !['LumaEventPage','Eventbrite','Meetup','Partiful'].includes(channel) : !['Restream','dailydev'].includes(channel) && !channelCatalog.some(c=>c.id===channel))
      throw new ApiError(400,'invalid_channel','Unknown publication channel.');
    let selected:string|undefined;
    let requested=provider;
    if(draft?.publicationSet){
      const matches=routeTargets({channels:[channel]},draft,draft.publicationSet).filter(t=>!provider || provider===t.connectorId);
      if(matches.length!==1) throw new ApiError(409,'ambiguous_set','Select exactly one matching account.');
      selected=matches[0].account?.accountId;
      requested=matches[0].connectorId;
    }
    const target=await resolveTarget(db,workspace,draftId,channel,requested,event,selected);
    const remoteSchedule=target.provider==='buffer'||target.provider==='metricool';
    const content:DeliveryContent=draft ? {
      title:draft.title,text:channelCopy(draft.versions,draft.body,channel,target.provider==='postiz'),
      mediaIds:draft.mediaIds,settings:draft.channelSettings,
      ...(remoteSchedule && scheduledAt ? {scheduledAt} : {}),
    } : {title:event!.title,text:event!.description,mediaIds:[],event,...(remoteSchedule && scheduledAt ? {scheduledAt} : {})};
    const snapshot=JSON.stringify({draftId,revision:input.revision??null,scheduledAt,provider:requested,selected,target,content} satisfies Snapshot);
    const id=await hashToken(JSON.stringify([workspace,transport,snapshot]));
    rows.push({id,workspace_id:workspace,snapshot,status:target.manual?'manual':target.error?'failed':'ready',error:target.error??null,receipt:null,attempt:0});
  }
  const confirmation=await hashToken(JSON.stringify([userId,rows.map(r=>r.id)]));
  if(input.action==='prepare') return respond({confirmation,items:rows.map(item)});
  if(input.confirmation!==confirmation) throw new ApiError(409,'confirmation_changed','Content or targets changed. Review and confirm again.');
  const now=new Date().toISOString();
  await db.batch(rows.map(row=>{
    const provider=(JSON.parse(row.snapshot) as Snapshot).target.provider;
    const remote=provider==='buffer'||provider==='metricool';
    const queued=row.status==='ready' && scheduledAt && !remote;
    return db.prepare(`INSERT OR IGNORE INTO publications
    (id,workspace_id,transport,draft_id,confirmed_by,snapshot,due,status,error,updated) VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .bind(row.id,workspace,transport,draftId,userId,row.snapshot,remote?null:scheduledAt,queued?'scheduled':row.status,row.error,now);
  }));
  const items=[];
  for(const row of rows){
    const saved=await load(db,workspace,row.id);
    if(saved.status==='ready') await send(db,saved);
    items.push(item(await load(db,workspace,row.id)));
  }
  return respond({items});
}
