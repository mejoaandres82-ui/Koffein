import {createPostgresPool,runMigrations} from '../src/postgres-runtime.mjs';

if(!process.env.DATABASE_URL){
 process.stderr.write('DATABASE_URL es obligatorio. No se ejecutaron migraciones.\n');
 process.exitCode=1;
}else if(!process.env.NODALTRA_APP_DB_ROLE){
 process.stderr.write('NODALTRA_APP_DB_ROLE es obligatorio para conceder permisos al rol runtime.\\n');
 process.exitCode=1;
}else{
 const pool=await createPostgresPool({connectionString:process.env.NODALTRA_MIGRATION_DATABASE_URL||process.env.DATABASE_URL});
 try{
  const result=await runMigrations(pool,{appRole:process.env.NODALTRA_APP_DB_ROLE});
  process.stdout.write(JSON.stringify({ok:true,applied:result.applied,versions:result.versions},null,2)+'\n');
 }catch(error){
  process.stderr.write(JSON.stringify({ok:false,code:error.code||'MIGRATION_FAILED',message:error.message})+'\n');
  process.exitCode=1;
 }finally{await pool.end();}
}
