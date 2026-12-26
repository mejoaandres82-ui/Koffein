import {readFile,stat} from "node:fs/promises";import path from "node:path";import {fileURLToPath} from "node:url";import {gzipSync} from "node:zlib";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),".."),dist=path.join(root,".cloudflare","output","v1","workers","default","assets"),html=await readFile(path.join(dist,"index.html"),"utf8");
function local(u){if(!u||!u.startsWith("/")||u.startsWith("//"))throw new Error("Asset path must be local.");const p=path.resolve(dist,"."+u);if(!p.startsWith(dist+path.sep))throw new Error("Asset escapes dist.");return p;}
const js=[...html.matchAll(/<script\b[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*>/gi)].map(x=>x[1]),css=[...html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi)].map(x=>x[1]);
if(!js.length||!css.length)throw new Error("Initial assets were not found.");
async function size(xs){let total=0;for(const x of xs){const p=local(x);await stat(p);total+=gzipSync(await readFile(p),{level:9}).length;}return total;}
const j=await size(js),c=await size(css);console.log(JSON.stringify({jsGzip:j,cssGzip:c},null,2));if(j>153600||c>30720)throw new Error("Initial asset budget exceeded.");
