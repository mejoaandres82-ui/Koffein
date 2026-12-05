import { readFile, access } from 'node:fs/promises';
import { products } from '../../src/menu-data.js';

const manifest = JSON.parse(await readFile('models/manifest.json', 'utf8'));
const missing = [];

for (const product of products) {
  const record = manifest.assets?.[product.id];
  if (!record || record.status !== 'ready') {
    missing.push(product.id + ':manifest');
    continue;
  }
  for (const path of [
    'models/' + product.id + '.glb',
    'assets/products/' + product.id + '.jpg'
  ]) {
    try { await access(path); } catch { missing.push(path); }
  }
}

if (missing.length) {
  console.error('Missing 3D assets:', missing.join(', '));
  process.exit(1);
}
console.log('Verified ' + products.length + ' unique GLB models and rendered posters.');
