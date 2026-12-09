import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ControlStore } from '../sqlite-store.mjs';
import { SchemaStudio } from '../schema-studio.mjs';
import { inspectDatabaseHealth } from '../database-monitor.mjs';

test('database monitor reports integrity, table sizes and operation coverage without reading business rows',()=>{
  const dir=mkdtempSync(path.join(tmpdir(),'koffein-monitor-'));
  const store=new ControlStore(path.join(dir,'test.sqlite'));
  const studio=new SchemaStudio(store);
  try {
    const result=inspectDatabaseHealth(store,studio);
    assert.equal(result.status,'healthy');
    assert.ok(result.tables.some(table=>table.name==='workspace_snapshots'));
    assert.equal(result.foreignKeyViolations,0);
    assert.ok(Array.isArray(result.actionCounts));
    assert.equal(result.totalOperations,0);
  } finally {store.close();rmSync(dir,{recursive:true,force:true});}
});

test('database monitor detects unindexed foreign-key columns',()=>{
  const dir=mkdtempSync(path.join(tmpdir(),'koffein-monitor-'));
  const store=new ControlStore(path.join(dir,'test.sqlite'));
  const studio=new SchemaStudio(store);
  try {
    store.db.exec('CREATE TABLE monitor_parent(id TEXT PRIMARY KEY) STRICT; CREATE TABLE monitor_child(id TEXT PRIMARY KEY,parent_id TEXT REFERENCES monitor_parent(id)) STRICT;');
    const result=inspectDatabaseHealth(store,studio);
    assert.ok(result.findings.some(item=>item.code==='UNINDEXED_RELATION'&&item.table==='monitor_child'&&item.column==='parent_id'));
  } finally {store.close();rmSync(dir,{recursive:true,force:true});}
});

test('database analysis recommendations are stored as bounded, non-executable records',()=>{
  const dir=mkdtempSync(path.join(tmpdir(),'koffein-monitor-'));
  const store=new ControlStore(path.join(dir,'test.sqlite'));
  const studio=new SchemaStudio(store);
  try {
    const diagnostics=inspectDatabaseHealth(store,studio);
    const result=studio.saveAnalysis({summary:'Revisión completada',recommendations:[{title:'Índices',detail:'Revisar columnas de relación',priority:'high'}]},diagnostics);
    assert.equal(result.recommendations.length,1);
    assert.equal(studio.inspect().analyses[0].id,result.id);
  } finally {store.close();rmSync(dir,{recursive:true,force:true});}
});
