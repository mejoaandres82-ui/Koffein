import { createHash, randomUUID } from 'node:crypto';
const hash = value => createHash('sha256').update(value).digest('hex');
const canonicalize = value => {
 if (Array.isArray(value)) return value.map(canonicalize);
 if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key,canonicalize(value[key])]));
 return value;
};
const encode = value => JSON.stringify(canonicalize(value));

export class CommandLedgerError extends Error {
 constructor(code,message,status=400){super(message);this.name='CommandLedgerError';this.code=code;this.status=status;}
}

/** Atomic command receipt + aggregate version + event + outbox transaction. */
export async function acceptCommand(pool,{context,envelope,applyDomainCommand,authorizeCommand=null,now=()=>new Date()}){
 if(!pool?.connect||typeof applyDomainCommand!=='function')throw new TypeError('Se requiere pool PostgreSQL y handler de dominio.');
 for(const key of ['tenantId','locationId','userId'])if(typeof context?.[key]!=='string'||!context[key].trim())throw new CommandLedgerError('AUTH_CONTEXT_REQUIRED','Contexto autenticado incompleto.',401);
 if(!envelope||typeof envelope.requestId!=='string'||typeof envelope.deviceId!=='string'||typeof envelope.aggregateType!=='string'||typeof envelope.aggregateId!=='string'||!Number.isSafeInteger(envelope.expectedVersion)||envelope.expectedVersion<0||typeof envelope.commandType!=='string'||!envelope.payload||typeof envelope.payload!=='object')throw new CommandLedgerError('INVALID_COMMAND','Sobre de comando inválido.');
 const tx=await pool.connect();let open=false;
 try{
  await tx.query('BEGIN');open=true;
  await tx.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.location_id',$2,true),set_config('app.actor_id',$3,true),set_config('app.user_id',$3,true)",[context.tenantId,context.locationId,context.userId]);
  if(authorizeCommand!==null){if(typeof authorizeCommand!=='function')throw new TypeError('authorizeCommand debe ser una función.');await authorizeCommand(tx,context,envelope);}
  const device=await tx.query("SELECT device_id FROM nodaltra_devices WHERE tenant_id=$1 AND device_id=$2 AND location_id=$3 AND status='active' FOR SHARE",[context.tenantId,envelope.deviceId,context.locationId]);
  if(!device.rowCount)throw new CommandLedgerError('DEVICE_NOT_REGISTERED','Dispositivo no registrado o revocado.',403);
  const requestHash=hash(encode(envelope));
  const reserved=await tx.query("INSERT INTO nodaltra_command_receipts(tenant_id,device_id,request_id,location_id,aggregate_type,aggregate_id,request_hash,status) VALUES($1,$2,$3,$4,$5,$6,$7,'processing') ON CONFLICT(tenant_id,device_id,request_id) DO NOTHING RETURNING request_id",[context.tenantId,envelope.deviceId,envelope.requestId,context.locationId,envelope.aggregateType,envelope.aggregateId,requestHash]);
  if(!reserved.rowCount){
   const prior=await tx.query('SELECT request_hash,status,result FROM nodaltra_command_receipts WHERE tenant_id=$1 AND device_id=$2 AND request_id=$3 FOR UPDATE',[context.tenantId,envelope.deviceId,envelope.requestId]);
   const row=prior.rows[0];
   if(!row||row.request_hash!==requestHash)throw new CommandLedgerError('IDEMPOTENCY_KEY_REUSED','requestId reutilizado con contenido distinto.',409);
   if(row.status==='processing')throw new CommandLedgerError('COMMAND_IN_PROGRESS','Comando en proceso; reintenta con el mismo requestId.',409);
   await tx.query('COMMIT');open=false;return {...row.result,replayed:true};
  }
  const key=[context.tenantId,context.locationId,envelope.aggregateType,envelope.aggregateId];
  await tx.query('INSERT INTO nodaltra_aggregate_versions(tenant_id,location_id,aggregate_type,aggregate_id,version) VALUES($1,$2,$3,$4,0) ON CONFLICT DO NOTHING',key);
  const locked=await tx.query('SELECT version FROM nodaltra_aggregate_versions WHERE tenant_id=$1 AND location_id=$2 AND aggregate_type=$3 AND aggregate_id=$4 FOR UPDATE',key);
  const current=Number(locked.rows[0].version);
  if(current!==envelope.expectedVersion){
   const result={schemaVersion:1,requestId:envelope.requestId,outcome:'conflict',currentVersion:current,retryable:true};
   await tx.query("UPDATE nodaltra_command_receipts SET status='conflict',result=$4::jsonb,completed_at=$5 WHERE tenant_id=$1 AND device_id=$2 AND request_id=$3",[context.tenantId,envelope.deviceId,envelope.requestId,encode(result),now()]);
   await tx.query('COMMIT');open=false;return {...result,replayed:false};
  }
  const next=current+1;
  const applied=await applyDomainCommand(tx,{context,envelope,currentVersion:current,nextVersion:next});
  const eventId=randomUUID(),occurredAt=now();
  const event={eventId,tenantId:context.tenantId,locationId:context.locationId,aggregateType:envelope.aggregateType,aggregateId:envelope.aggregateId,aggregateVersion:next,eventType:envelope.commandType,actorId:context.userId,requestId:envelope.requestId,payload:applied?.eventPayload??envelope.payload};
  await tx.query('UPDATE nodaltra_aggregate_versions SET version=$5,updated_at=$6 WHERE tenant_id=$1 AND location_id=$2 AND aggregate_type=$3 AND aggregate_id=$4',[...key,next,occurredAt]);
  await tx.query('INSERT INTO nodaltra_domain_events(event_id,tenant_id,location_id,aggregate_type,aggregate_id,aggregate_version,event_type,actor_id,request_id,payload,occurred_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)',[eventId,context.tenantId,context.locationId,envelope.aggregateType,envelope.aggregateId,next,envelope.commandType,context.userId,envelope.requestId,encode(event.payload),occurredAt]);
  await tx.query('INSERT INTO nodaltra_outbox(event_id,tenant_id,location_id,topic,payload) VALUES($1,$2,$3,$4,$5::jsonb)',[eventId,context.tenantId,context.locationId,envelope.commandType,encode(event)]);
  const result={schemaVersion:1,requestId:envelope.requestId,outcome:'accepted',aggregate:{type:envelope.aggregateType,id:envelope.aggregateId,version:next},eventId,data:applied?.result??null};
  await tx.query("UPDATE nodaltra_command_receipts SET status='accepted',result=$4::jsonb,completed_at=$5 WHERE tenant_id=$1 AND device_id=$2 AND request_id=$3",[context.tenantId,envelope.deviceId,envelope.requestId,encode(result),occurredAt]);
  await tx.query('COMMIT');open=false;return {...result,replayed:false};
 }catch(error){if(open){try{await tx.query('ROLLBACK');}catch{}}throw error;}
 finally{await tx.release();}
}
