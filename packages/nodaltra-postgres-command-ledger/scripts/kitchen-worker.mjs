import {createPostgresPool,assertRuntimeRoleSafe,assertMigrationsCurrent} from '../src/postgres-runtime.mjs';
import {runKitchenOutboxWorker} from '../src/kitchen-outbox-worker.mjs';

const databaseUrl=process.env.DATABASE_URL;
const tenantId=process.env.NODALTRA_TENANT_ID;
const locationId=process.env.NODALTRA_LOCATION_ID;
const workerId=process.env.NODALTRA_WORKER_ID||'nodaltra-kitchen-worker';
const pollIntervalMs=Number(process.env.NODALTRA_WORKER_POLL_INTERVAL_MS||1000);

if(!databaseUrl||!tenantId||!locationId){
 process.stderr.write('DATABASE_URL, NODALTRA_TENANT_ID y NODALTRA_LOCATION_ID son obligatorios.\n');
 process.exitCode=1;
}else if(!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(tenantId)||!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(locationId)){
 process.stderr.write('El tenant o la sucursal no tienen un identificador válido.\n');
 process.exitCode=1;
}else{
 const pool=await createPostgresPool({connectionString:databaseUrl});
 const controller=new AbortController();
 let stopping=false;
 const stop=signal=>{
  if(stopping)return;
  stopping=true;
  process.stdout.write('[kitchen-worker] graceful shutdown requested ('+signal+').\n');
  controller.abort();
 };
 process.once('SIGINT',()=>stop('SIGINT'));
 process.once('SIGTERM',()=>stop('SIGTERM'));
 try{
  await assertRuntimeRoleSafe(pool);
  await assertMigrationsCurrent(pool);
  process.stdout.write('[kitchen-worker] started; topic=order.accept; scope='+tenantId+'/'+locationId+'\n');
  const result=await runKitchenOutboxWorker(pool,{
   context:{tenantId,locationId},workerId,pollIntervalMs,limit:10,leaseSeconds:60,
   signal:controller.signal,
   onBatch:batch=>{
    if(batch.claimed)process.stdout.write(JSON.stringify({workerId,claimed:batch.claimed,results:batch.results.map(item=>({eventId:item.eventId,status:item.status})),totals:batch.totals})+'\n');
   },
   onError:error=>process.stderr.write('[kitchen-worker] '+(error.code||'WORKER_ERROR')+'\n')
  });
  process.stdout.write('[kitchen-worker] stopped '+JSON.stringify(result.totals)+'\n');
 }catch(error){
  process.stderr.write('[kitchen-worker] fatal '+(error.code||'WORKER_ERROR')+'\n');
  process.exitCode=1;
 }finally{await pool.end();}
}
