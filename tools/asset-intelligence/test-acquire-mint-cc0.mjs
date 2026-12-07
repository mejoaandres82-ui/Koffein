import test from "node:test";
import assert from "node:assert/strict";
import { inspectGlb, validateModelUrl } from "./acquire-mint-cc0.mjs";

function makeGlb(document) {
  const json = Buffer.from(JSON.stringify(document), "utf8");
  const paddedLength = Math.ceil(json.length / 4) * 4;
  const payload = Buffer.alloc(paddedLength, 0x20);
  json.copy(payload);
  const total = 12 + 8 + payload.length;
  const output = Buffer.alloc(total);
  output.write("glTF", 0, "ascii");
  output.writeUInt32LE(2, 4);
  output.writeUInt32LE(total, 8);
  output.writeUInt32LE(payload.length, 12);
  output.writeUInt32LE(0x4E4F534A, 16);
  payload.copy(output, 20);
  return output;
}
const minimalDocument = {
  asset:{version:"2.0"},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
  meshes:[{primitives:[{attributes:{POSITION:0},material:0}]}],
  accessors:[{componentType:5126,count:3,type:"VEC3"}],
  materials:[{pbrMetallicRoughness:{baseColorFactor:[0.8,0.8,0.8,1]}}],
  textures:[{source:0}],images:[{uri:"data:image/png;base64,AA=="}]
};
test("accepts only the approved HTTPS model CDN and content-addressed paths",()=>{
  assert.equal(validateModelUrl("https://cdn.mint.gg/owned-artifacts/"+"a".repeat(64)),"https://cdn.mint.gg/owned-artifacts/"+"a".repeat(64));
  assert.throws(()=>validateModelUrl("https://example.com/owned-artifacts/"+"a".repeat(64)));
  assert.throws(()=>validateModelUrl("http://cdn.mint.gg/owned-artifacts/"+"a".repeat(64)));
  assert.throws(()=>validateModelUrl("https://cdn.mint.gg/other/"+"a".repeat(64)));
});
test("inspects a well-formed minimal GLB 2.0 document",()=>{
  const report=inspectGlb(makeGlb(minimalDocument));
  assert.equal(report.gltf_version,"2.0");
  assert.equal(report.mesh_count,1);
  assert.equal(report.primitive_count,1);
  assert.equal(report.material_count,1);
  assert.equal(report.triangle_count_from_accessors,1);
});
test("rejects truncated, wrong-version and missing-mesh GLB data",()=>{
  assert.throws(()=>inspectGlb(Buffer.from("glTF")));
  const wrongVersion=makeGlb(minimalDocument); wrongVersion.writeUInt32LE(1,4);
  assert.throws(()=>inspectGlb(wrongVersion),/Only glTF 2.0/);
  const noMesh=makeGlb({asset:{version:"2.0"},meshes:[]});
  assert.throws(()=>inspectGlb(noMesh),/no mesh primitives/);
});
