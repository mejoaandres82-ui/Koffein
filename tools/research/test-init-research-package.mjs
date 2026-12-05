import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildStarterPacket, writeStarterPacket } from "./init-research-package.mjs";
import { validatePacket } from "./validate-research-packet.mjs";

const product={
  id:"espresso_doble",
  name:"Espresso doble",
  category:"barra",
  description:"Dos onzas de espresso.",
  ingredients:["Espresso"],
  tech:"2 oz de espresso",
  price:49
};
const manifest={query:"espresso doble",result_count:0,errors:[],results:[]};

test("starter packet follows canonical packet contract and keeps final build blocked",()=>{
  const docs=buildStarterPacket(product,manifest,"2026-12-05");
  const packet={};
  for(const name of ["research-report","reference-analysis","geometry-spec","production-instructions","quality-report","approval"]) packet[name]=docs[name+".json"];
  assert.equal(packet["research-report"].status,"draft");
  assert.equal(packet["approval"].status,"pending");
  assert.equal(packet["geometry-spec"].dimensions_mm.height_mm,null);
  assert.equal(packet["production-instructions"].status,"blocked");
  assert.equal(packet["quality-report"].independent_review,false);
});

test("writes all required dossier files and passes canonical structural validation",()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"koffein-research-init-"));
  try {
    const result=writeStarterPacket(root,product,manifest,"2026-12-05");
    assert.equal(result.created.length,7);
    const valid=validatePacket(product.id,{root});
    assert.equal(valid.errors.length,0,JSON.stringify(valid.errors));
    assert.equal(valid.gate_passed,false);
    assert.equal(valid.status,"valid_draft");
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
});

test("initializer never overwrites a human-edited report",()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"koffein-research-preserve-"));
  try {
    writeStarterPacket(root,product,manifest,"2026-12-05");
    const report=path.join(root,"assets/product-intake/research",product.id,"research-report.md");
    fs.writeFileSync(report,"# Human revision\n","utf8");
    const result=writeStarterPacket(root,product,manifest,"2026-12-05");
    assert.ok(result.preserved>=7);
    assert.equal(fs.readFileSync(report,"utf8"),"# Human revision\n");
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
});
