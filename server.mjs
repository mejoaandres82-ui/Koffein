import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const publicRoot = root;
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '127.0.0.1';
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.glb':'model/gltf-binary','.png':'image/png','.svg':'image/svg+xml'};

const server = http.createServer(async (request,response) => {
  try {
    const url = new URL(request.url || '/', 'http://localhost');
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/') pathname = '/index.html';
    const resolved = path.resolve(publicRoot, '.' + pathname);
    if (!resolved.startsWith(publicRoot + path.sep) && resolved !== path.join(publicRoot,'index.html')) {
      response.writeHead(403); response.end('Forbidden'); return;
    }
    const data = await readFile(resolved);
    response.writeHead(200, {'Content-Type':types[path.extname(resolved)] || 'application/octet-stream','Cache-Control':'no-store'});
    response.end(data);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 500, {'Content-Type':'text/plain; charset=utf-8'});
    response.end(error.code === 'ENOENT' ? 'Not found' : 'Server error');
  }
});
server.listen(port,host,()=>console.log('Koffein menu disponible en http://'+host+':'+port));
