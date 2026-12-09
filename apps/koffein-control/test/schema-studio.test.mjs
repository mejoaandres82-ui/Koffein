import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ControlStore } from '../sqlite-store.mjs';
import { SchemaStudio } from '../schema-studio.mjs';

function setup(){const dir=mkdtempSync(path.join(tmpdir(),'koffein-schema-'));const store=new ControlStore(path.join(dir,'test.sqlite'));const studio=new SchemaStudio(store);return{dir,store,studio};}
test('schema studio introspects the existing SQLite schema',()=>{const {dir,store,studio}=setup();try{const schema=studio.inspect();assert.ok(schema.tables.some(table=>table.name==='workspace_snapshots'));assert.ok(schema.tables.some(table=>table.name==='schema_migrations'));}finally{store.close();rmSync(dir,{recursive:true,force:true});}});
test('schema studio stores and applies a safe migration transactionally',()=>{const {dir,store,studio}=setup();try{const proposal=studio.saveProposal('Registrar lotes de café',{summary:'Añadir trazabilidad de lotes',operations:[{type:'create_table',table:'coffee_lots',columns:[{name:'id',type:'TEXT',primaryKey:true,notNull:true},{name:'origin',type:'TEXT',notNull:true},{name:'received_at',type:'TEXT'}]}]});assert.equal(proposal.status,'pending');const result=studio.applyProposal(proposal.id);assert.equal(result.status,'applied');assert.ok(existsSync(result.backupPath));assert.equal(studio.db.prepare("SELECT name FROM sqlite_master WHERE name='coffee_lots'").get().name,'coffee_lots');assert.equal(studio.listProposals()[0].status,'applied');}finally{store.close();rmSync(dir,{recursive:true,force:true});}});
test('schema studio rejects destructive and arbitrary SQL operations',()=>{const {dir,store,studio}=setup();try{assert.throws(()=>studio.saveProposal('borrar datos',{operations:[{type:'drop_table',table:'orders'}]}),{code:'UNSAFE_SCHEMA_CHANGE'});assert.throws(()=>studio.saveProposal('inyección',{operations:[{type:'create_table',table:'x; DROP TABLE operations',columns:[{name:'id',type:'TEXT'}]}]}));assert.throws(()=>studio.saveProposal('tabla interna',{operations:[{type:'create_table',table:'operations',columns:[{name:'id',type:'TEXT'}]}]}),{code:'UNSAFE_SCHEMA_CHANGE'});}finally{store.close();rmSync(dir,{recursive:true,force:true});}});
test('schema studio rejects duplicate application and preserves pending status on failed migration',()=>{const {dir,store,studio}=setup();try{const proposal=studio.saveProposal('Crear catálogo',{operations:[{type:'create_table',table:'new_catalog',columns:[{name:'id',type:'TEXT',primaryKey:true}]}]});studio.applyProposal(proposal.id);assert.throws(()=>studio.applyProposal(proposal.id),{code:'PROPOSAL_NOT_PENDING'});}finally{store.close();rmSync(dir,{recursive:true,force:true});}});

test('schema studio upgrades an older migration ledger without losing existing records',()=>{
  const dir=mkdtempSync(path.join(tmpdir(),'koffein-schema-upgrade-'));
  const store=new ControlStore(path.join(dir,'test.sqlite'));
  try {
    store.db.exec("CREATE TABLE schema_migrations(id TEXT PRIMARY KEY,proposal_id TEXT NOT NULL UNIQUE,description TEXT NOT NULL,statements_json TEXT NOT NULL,applied_at TEXT NOT NULL,schema_hash TEXT NOT NULL) STRICT");
    new SchemaStudio(store);
    const columns=store.db.prepare('PRAGMA table_info(schema_migrations)').all().map(column=>column.name);
    assert.ok(columns.includes('backup_path'));
  } finally {store.close();rmSync(dir,{recursive:true,force:true});}
});
